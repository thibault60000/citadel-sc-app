use super::{HeldContract, Invite, LogEvent, Party, Seen};
use crate::game_text::{after, between, number_after, split_line, strip_tags};
use crate::gear::Gear;
use crate::wounds::Wounds;
use std::collections::HashSet;

const MAX_SEEN: usize = 8;
const MAX_CONTRACTS: usize = 24;
const MAX_EVENTS: usize = 40;
/// Identical events closer than this are one event logged twice.
const SAME_EVENT_MS: u64 = 2000;
pub(super) const INVITE_MS: u64 = 3 * 60 * 1000;
/// A log silent for this long means the game crashed without writing its quit line.
pub(super) const SILENT_MS: u64 = 10 * 60 * 1000;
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
                if s.contains("Streaming out") {
                    self.markers.remove(&id);
                } else {
                    self.markers.insert(id);
                }
                self.update_group(at);
            }
        } else if s.contains("<Join PU>") {
            self.party.playing = true;
            self.party.near = 0;
            self.markers.clear();
            self.joined_at = at;
            self.set_shard(between(s, "shard[", ']'));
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
                ..Reader::default()
            };
        } else {
            self.wounds.line(s, self.my_name.as_deref());
            self.gear.line(s, self.my_name.as_deref());
        }
    }

    /// The state at `now`. `dead_at` is the player's last death, which only the telemetry reports.
    pub(super) fn now(&self, now: u64, dead_at: u64) -> Party {
        if now.saturating_sub(self.last_at) > SILENT_MS {
            return Party::default();
        }
        let mut party = self.party.clone();
        party.wounds = self.wounds.now(dead_at);
        party.gear = self.gear.now();
        party.helmet_where = self.gear.helmet_where();
        party.invite = party
            .invite
            .filter(|i| now.saturating_sub(i.at) < INVITE_MS);
        if party.grouped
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

    fn second_notice_line(&mut self, name: &str, line: &str, at: u64) {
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
        } else if let Some(rest) = body.strip_prefix("Received Blueprint:") {
            let name = notice_detail(rest);
            if !name.is_empty() {
                self.push_event(at, "blueprint", name);
            }
        }
    }

    fn contract_accepted(&mut self, title: String, mission: Option<String>, at: u64) {
        if title.is_empty() {
            return;
        }
        let id = mission.unwrap_or_else(|| format!("t:{}", title.to_lowercase()));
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

    fn contract_ended(&mut self, outcome: &str, title: String, mission: Option<String>, at: u64) {
        self.party.contracts.retain(|c| {
            mission.as_deref() != Some(c.id.as_str()) && !c.title.eq_ignore_ascii_case(&title)
        });
        self.push_event(at, outcome, title);
    }

    fn update_group(&mut self, at: u64) {
        // The player has a marker too while grouped. Without a known id, any marker will do.
        let own_marker = self.my_id.as_ref().map(|id| self.markers.contains(id));
        let grouped = own_marker.unwrap_or(!self.markers.is_empty());
        self.party.near = if grouped {
            self.markers.len() - usize::from(own_marker == Some(true))
        } else {
            0
        };
        if grouped != self.party.grouped {
            self.party.grouped = grouped;
            self.party.since = grouped.then_some(at);
            if !grouped {
                self.party.invited_by = None;
            }
        }
    }
}
