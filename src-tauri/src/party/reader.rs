use super::{HeldContract, Invite, LogEvent, Party, Seen, Stage};
use crate::game_text::{after, between, number_after, split_line, strip_tags};
use crate::gear::Gear;
use crate::session::{Fact, Trade, What};
use crate::wounds::Wounds;
use std::collections::{HashMap, HashSet};

const MAX_SEEN: usize = 8;
const MAX_CONTRACTS: usize = 24;
const MAX_EVENTS: usize = 40;
const MAX_CREW: usize = 12;
/// Identical events closer than this are one event logged twice.
const SAME_EVENT_MS: u64 = 2000;
pub(super) const INVITE_MS: u64 = 3 * 60 * 1000;
/// A log silent for this long means the game crashed without writing its quit line.
pub(super) const SILENT_MS: u64 = 10 * 60 * 1000;
/// Nothing is written while the player stays in the main menu.
const MENU_SILENT_MS: u64 = 30 * 60 * 1000;
/// A loading screen that lasts longer closed without a line the app knows.
const LOADING_MS: u64 = 5 * 60 * 1000;
/// After a server change the group markers come back within a minute or two.
pub(super) const REJOIN_MS: u64 = 3 * 60 * 1000;

const NOTIFICATION: &str = "<SHUDEvent_OnNotification> Added notification \"";

#[derive(Default)]
pub(super) struct Reader {
    pub(super) party: Party,
    /// Entity id of the player.
    my_id: Option<String>,
    my_name: Option<String>,
    /// Entity ids of the group members whose marker is shown.
    markers: HashSet<String>,
    joined_at: u64,
    /// First line of a notification that spans two.
    pending_notice: Option<String>,
    /// Last player named by a two-line notification: the inviter when the invite's language is unknown.
    last_named: Option<Invite>,
    pub(super) last_at: u64,
    pub(super) wounds: Wounds,
    gear: Gear,
    /// When this game was launched: the first line of its log.
    pub(super) first_at: u64,
    /// What the session journal has not read yet.
    pub(super) facts: Vec<Fact>,
    /// The game reports the end of a contract or a vehicle several times. Contracts by id, with their title.
    ended: HashMap<String, String>,
    destroyed: HashSet<String>,
}

/// The blueprint a log line announces.
pub fn blueprint_in(line: &str) -> Option<String> {
    let body = after(line, NOTIFICATION)?.split("\" [").next()?;
    let name = notice_detail(body.strip_prefix("Received Blueprint:")?);
    (!name.is_empty()).then_some(name)
}

/// A figure such as `86400.000000` or `64`.
fn figure(s: &str, open: &str) -> Option<f64> {
    between(s, open, ']')?
        .split_whitespace()
        .next()?
        .parse()
        .ok()
}

/// An order sent to a commodity counter. Nothing says whether it was accepted.
fn trade(s: &str, buy: bool) -> Option<Trade> {
    let amount = figure(s, if buy { "price[" } else { "amount[" })?;
    let quantity = figure(s, " quantity[")?;
    let centi = between(s, " quantity[", ']')?.contains("cSCU");
    let boxed: f64 = s
        .split("boxSize[")
        .skip(1)
        .filter_map(|part| {
            let size: f64 = part.split(']').next()?.parse().ok()?;
            Some(size * figure(part, "unitAmount[")?)
        })
        .sum();
    let scu = if centi { quantity / 100.0 } else { quantity };
    Some(Trade {
        buy,
        amount: amount.round() as i64,
        // Sales sometimes give a number of boxes as the quantity.
        scu: if boxed > 0.0 { boxed } else { scu }.round() as u32,
    })
}

fn is_handle(s: &str) -> bool {
    (2..=60).contains(&s.len())
        && s.chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

/// Ship and owner from a channel name such as `'RSI Galaxy : Someone'`.
fn ship_channel(s: &str) -> Option<(String, String)> {
    let start = s.find('\'')? + 1;
    let end = s.rfind('\'')?;
    let (ship, name) = s.get(start..end)?.rsplit_once(" : ")?;
    (is_handle(name) && !ship.is_empty()).then(|| (ship.to_string(), name.to_string()))
}

fn mission_id(line: &str) -> Option<String> {
    between(line, "MissionId: [", ']')
        .or_else(|| between(line, "MissionId[", ']'))
        .filter(|id| !id.is_empty() && *id != "0" && !id.starts_with("00000000-0000"))
        .map(str::to_string)
}

fn notice_detail(raw: &str) -> String {
    strip_tags(raw.trim().trim_end_matches(':').trim())
}

impl Reader {
    pub(super) fn line(&mut self, line: &str) {
        let Some((at, s)) = split_line(line) else {
            return;
        };
        self.last_at = at;
        if self.first_at == 0 {
            self.first_at = at;
        }

        if let Some(name) = between(s, "Handle[", ']').or_else(|| between(s, "nickname=\"", '"')) {
            self.set_handle(name);
        }
        if let Some(first) = self.pending_notice.take() {
            self.second_notice_line(first.trim(), s, at);
        }

        if let Some(text) = after(s, NOTIFICATION) {
            self.notification(text, s, at);
        } else if s.contains("<Accept invitation>") {
            self.set_id(number_after(s, "Client"));
            self.party.invited_by = self
                .last_named
                .take()
                .filter(|x| at.saturating_sub(x.at) < SILENT_MS)
                .map(|x| x.from);
            self.party.invite = None;
        } else if s.contains("<SubscribeToPlayerSocial>") {
            self.set_id(number_after(s, "player"));
        } else if s.contains("<AccountLoginCharacterStatus_Character>") {
            self.set_id(number_after(s, "geid"));
            if let Some(name) = after(s, " name ").and_then(|x| x.split_whitespace().next()) {
                self.set_handle(name);
            }
        } else if s.contains("<CPartyMarkerComponent") {
            if let Some(id) = number_after(s, "TrackedEntityId:") {
                // Going back to the menu removes every marker, but not the group.
                if self.party.stage == Stage::Menu {
                    return;
                }
                let out = s.contains("Streaming out");
                if out {
                    self.markers.remove(&id);
                } else {
                    self.markers.insert(id);
                }
                self.update_group(out, at);
            }
        } else if s.contains("<Join PU>") {
            self.party.playing = true;
            self.party.stage = Stage::Loading;
            self.party.monitored = None;
            self.party.private = false;
            self.party.near = 0;
            self.markers.clear();
            self.joined_at = at;
            self.set_shard(between(s, "shard[", ']'));
        } else if s.starts_with("Requesting game mode Frontend_Main") {
            self.party.playing = false;
            self.party.stage = Stage::Menu;
            self.party.near = 0;
            self.party.crew.clear();
            self.markers.clear();
        } else if s.starts_with("Loading screen for ") && !s.contains(" Frontend_Main ") {
            self.party.stage = Stage::Playing;
        } else if s.contains("<EndMission>") {
            let outcome = match between(s, "CompletionType[", ']') {
                Some("Complete") => "complete",
                Some("Abandon") => "withdrawn",
                _ => "failed",
            };
            self.contract_ended(outcome, String::new(), mission_id(s), at);
        } else if s.contains("<Vehicle Destroyed>") {
            self.vehicle_destroyed(s, at);
        } else if s.contains("<Quantum Drive Arrived - Arrived at Final Destination>") {
            self.facts.push(Fact {
                at,
                what: What::Jump,
            });
        } else if s.contains("::SendCommodityBuyRequest>") {
            self.traded(s, true, at);
        } else if s.contains("::SendCommoditySellRequest>") {
            self.traded(s, false, at);
        } else if let Some(rest) = after(s, "New Shard Id: ") {
            self.set_shard(rest.split_whitespace().next());
        } else if s.contains("communication partner AImodule_ATC_") {
            self.party.atc_at = Some(at);
            self.push_event(at, "atc", String::new());
        } else if s.contains("<Player Selected Quantum Target") {
            let target = after(s, "selected point ")
                .and_then(|r| r.split(" as their destination").next())
                .map(str::trim)
                .filter(|t| !t.is_empty());
            if let Some(target) = target {
                self.party.nav_target = Some(target.to_string());
            }
        } else if s.contains("<SystemQuit>") {
            *self = Reader {
                last_at: at,
                first_at: self.first_at,
                facts: std::mem::take(&mut self.facts),
                ..Reader::default()
            };
        } else {
            self.wounds.line(s, self.my_name.as_deref());
            self.gear.line(s, self.my_name.as_deref());
        }
    }

    /// The state at `now`. `dead_at` is the player's last death, which only the telemetry reports.
    pub(super) fn now(&self, now: u64, dead_at: u64) -> Party {
        let silent = match self.party.stage {
            Stage::Menu => MENU_SILENT_MS,
            _ => SILENT_MS,
        };
        if now.saturating_sub(self.last_at) > silent {
            return Party::default();
        }
        let mut party = self.party.clone();
        party.wounds = self.wounds.now(dead_at);
        party.gear = self.gear.now();
        party.helmet_where = self.gear.helmet_where();
        party.invite = party
            .invite
            .filter(|i| now.saturating_sub(i.at) < INVITE_MS);
        if party.stage == Stage::Loading && now.saturating_sub(self.joined_at) > LOADING_MS {
            party.stage = Stage::Playing;
        }
        // Markers only exist in the game world.
        if party.grouped
            && party.playing
            && self.markers.is_empty()
            && now.saturating_sub(self.joined_at) > REJOIN_MS
        {
            party.grouped = false;
            party.since = None;
            party.invited_by = None;
        }
        party
    }

    fn set_id(&mut self, id: Option<String>) {
        if id.is_some() {
            self.my_id = id;
        }
    }

    fn set_handle(&mut self, name: &str) {
        if is_handle(name) {
            self.my_name = Some(name.to_string());
            self.party.handle = Some(name.to_string());
        }
    }

    fn set_shard(&mut self, shard: Option<&str>) {
        if let Some(shard) = shard.filter(|s| !s.is_empty()) {
            self.party.shard = Some(shard.to_string());
        }
    }

    fn push_event(&mut self, at: u64, kind: &str, text: String) {
        let repeated = self.party.events.first().is_some_and(|e| {
            e.kind == kind && e.text == text && at.saturating_sub(e.at) < SAME_EVENT_MS
        });
        if repeated {
            return;
        }
        let kind = kind.to_string();
        self.party.events.insert(0, LogEvent { at, kind, text });
        self.party.events.truncate(MAX_EVENTS);
    }

    fn vehicle_destroyed(&mut self, s: &str, at: u64) {
        let (Some(name), Some(class)) =
            (between(s, "Vehicle '", '\''), between(s, "class '", '\''))
        else {
            return;
        };
        let owner = between(s, "owner player [", ']').unwrap_or_default();
        let mine = self.my_id.as_deref() == Some(owner);
        let by_me = self
            .my_name
            .as_deref()
            .is_some_and(|me| between(s, "killer '", '\'') == Some(me));
        let fought = between(s, "reason [", ']') == Some("Combat");
        if !(mine || by_me && fought) || !self.destroyed.insert(name.to_string()) {
            return;
        }
        let class = class.to_string();
        self.push_event(at, if mine { "lost" } else { "kill" }, class.clone());
        let what = if mine {
            What::Lost { class }
        } else {
            What::Kill { class }
        };
        self.facts.push(Fact { at, what });
    }

    fn traded(&mut self, s: &str, buy: bool, at: u64) {
        if let Some(t) = trade(s, buy) {
            self.facts.push(Fact {
                at,
                what: What::Trade(t),
            });
        }
    }

    fn set_grouped(&mut self, on: bool, at: u64) {
        if on != self.party.grouped {
            self.party.grouped = on;
            self.party.since = on.then_some(at);
            if !on {
                self.party.invited_by = None;
            }
        }
    }

    /// Second line of `New Member Joined` and `Member Left`, about the crew channel of a ship.
    fn crew_notice(&mut self, first: &str, line: &str) {
        let Some(name) = line.split_whitespace().next().filter(|n| is_handle(n)) else {
            return;
        };
        if self.my_name.as_deref() == Some(name) {
            return;
        }
        self.party.crew.retain(|x| x != name);
        if first.starts_with("New Member") {
            self.party.crew.insert(0, name.to_string());
            self.party.crew.truncate(MAX_CREW);
        }
    }

    fn second_notice_line(&mut self, name: &str, line: &str, at: u64) {
        if name.starts_with("New Member Joined") || name.starts_with("Member Left") {
            return self.crew_notice(name, line);
        }
        if (name == "You have joined" || name == "You have created") && line.starts_with("party:") {
            return self.set_grouped(true, at);
        }
        if !is_handle(name) {
            return;
        }
        let named = Invite {
            from: name.to_string(),
            at,
        };
        let words = line.to_lowercase();
        if ["invit", "einladung"].iter().any(|w| words.contains(w)) {
            self.party.invite = Some(named.clone());
            self.push_event(at, "invite", name.to_string());
        }
        self.last_named = Some(named);
    }

    fn notification(&mut self, text: &str, line: &str, at: u64) {
        self.wounds.notice(text, at);
        self.contract_notice(text, line, at);
        self.zone_notice(text);
        if text.starts_with("Party Disbanded") || text.starts_with("You have left the party") {
            self.set_grouped(false, at);
        }
        if let Some((ship, name)) = ship_channel(text) {
            if self.my_name.as_ref() != Some(&name) {
                self.push_event(at, "board", format!("{ship} ({name})"));
                self.party.seen.retain(|x| x.name != name);
                self.party.seen.insert(0, Seen { name, ship, at });
                self.party.seen.truncate(MAX_SEEN);
            }
        } else if !text.contains("\" [") {
            self.pending_notice = Some(text.to_string());
        }
    }

    fn zone_notice(&mut self, text: &str) {
        if text.starts_with("Entered Monitored Space") {
            self.party.monitored = Some(true);
        } else if text.starts_with("Exited Monitored Space") {
            self.party.monitored = Some(false);
        } else if text.starts_with("Entering Private Property") {
            self.party.private = true;
        } else if text.starts_with("Leaving Private Property") {
            self.party.private = false;
        }
    }

    fn contract_notice(&mut self, text: &str, line: &str, at: u64) {
        let body = text.split("\" [").next().unwrap_or(text);
        if let Some(rest) = body.strip_prefix("Contract Accepted:") {
            self.contract_accepted(notice_detail(rest), mission_id(line), at);
        } else if let Some(rest) = body.strip_prefix("New Objective:") {
            self.new_objective(notice_detail(rest), mission_id(line), at);
        } else if let Some(rest) = body.strip_prefix("Contract Complete:") {
            self.contract_ended("complete", notice_detail(rest), mission_id(line), at);
        } else if let Some(rest) = body.strip_prefix("Contract Failed:") {
            self.contract_ended("failed", notice_detail(rest), mission_id(line), at);
        } else if let Some(rest) = body.strip_prefix("Contract Withdrawn:") {
            self.contract_ended("withdrawn", notice_detail(rest), mission_id(line), at);
        } else if let Some(name) = blueprint_in(line) {
            self.facts.push(Fact {
                at,
                what: What::Blueprint(name.clone()),
            });
            self.push_event(at, "blueprint", name);
        }
    }

    fn contract_accepted(&mut self, title: String, mission: Option<String>, at: u64) {
        if title.is_empty() {
            return;
        }
        let id = mission.unwrap_or_else(|| format!("t:{}", title.to_lowercase()));
        self.ended.remove(&id);
        let contracts = &mut self.party.contracts;
        let known = contracts
            .iter_mut()
            .find(|c| c.id == id || c.title.eq_ignore_ascii_case(&title));
        if let Some(contract) = known {
            contract.status = None;
            contract.accepted_at = at;
        } else {
            contracts.insert(
                0,
                HeldContract {
                    id,
                    title: title.clone(),
                    objective: None,
                    objectives: Vec::new(),
                    accepted_at: at,
                    status: None,
                },
            );
            contracts.truncate(MAX_CONTRACTS);
        }
        self.push_event(at, "contract", title);
    }

    fn new_objective(&mut self, objective: String, mission: Option<String>, at: u64) {
        if objective.is_empty() {
            return;
        }
        let contracts = &mut self.party.contracts;
        // Without a known mission id, the objective goes to the latest contract.
        let index = mission
            .and_then(|id| contracts.iter().position(|c| c.id == id))
            .unwrap_or(0);
        if let Some(contract) = contracts.get_mut(index) {
            contract.objective = Some(objective.clone());
            if !contract.objectives.contains(&objective) {
                contract.objectives.push(objective.clone());
            }
        }
        self.push_event(at, "objective", objective);
    }

    fn contract_ended(
        &mut self,
        outcome: &'static str,
        title: String,
        mission: Option<String>,
        at: u64,
    ) {
        let held = self
            .party
            .contracts
            .iter()
            .find(|c| Some(&c.id) == mission.as_ref());
        let title = match held {
            Some(c) if title.is_empty() => c.title.clone(),
            _ => title,
        };
        if let Some(id) = &mission {
            let known = self.ended.get(id);
            if known.is_some_and(|t| title.is_empty() || *t == title) {
                return;
            }
            self.ended.insert(id.clone(), title.clone());
        }
        self.facts.push(Fact {
            at,
            what: What::Contract {
                title: title.clone(),
                outcome,
            },
        });
        self.party.contracts.retain(|c| {
            mission.as_deref() != Some(c.id.as_str()) && !c.title.eq_ignore_ascii_case(&title)
        });
        self.push_event(at, outcome, title);
    }

    fn update_group(&mut self, out: bool, at: u64) {
        // The player has a marker too while grouped. Without a known id, any marker will do.
        let own_marker = self.my_id.as_ref().map(|id| self.markers.contains(id));
        let grouped = own_marker.unwrap_or(!self.markers.is_empty());
        self.party.near = if grouped {
            self.markers.len() - usize::from(own_marker == Some(true))
        } else {
            0
        };
        // The player's own marker can come in after the others.
        if grouped || out {
            self.set_grouped(grouped, at);
        }
    }
}
