//! The play session: money, contracts, fights and cargo, built from the telemetry and Game.log.
//!
//! Everything stays in one file on this computer. The game does not announce the reward of a contract: it comes from the
//! balance moving at the same moment.
use crate::party::blueprint_in;
use crate::store;
use citadel_telemetry::supervisor::now_ms;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

const FILE: &str = "sessions.json";
/// A longer pause starts a new session, unless the game was never closed.
const GAP_MS: u64 = 30 * 60 * 1000;
/// A reward and its contract reach the app at most this far apart.
const SAME_MOMENT_MS: u64 = 30 * 1000;
/// Counters can refuse an order. The log only has the request, so the balance has this long to follow it.
const TRADE_MS: u64 = 60 * 1000;
const SAME_DEATH_MS: u64 = 10 * 1000;
const SAVE_MS: u64 = 10 * 1000;
/// How often windows are told that the session simply goes on.
const BEAT_MS: u64 = 30 * 1000;
const MAX_SESSIONS: usize = 200;
const MAX_ENTRIES: usize = 120;
const MAX_POINTS: usize = 240;

/// Something Game.log reported.
#[derive(Debug, Clone, PartialEq)]
pub struct Fact {
    pub at: u64,
    pub what: What,
}

#[derive(Debug, Clone, PartialEq)]
pub enum What {
    Contract {
        title: String,
        outcome: &'static str,
    },
    Kill {
        class: String,
    },
    /// One of the player's own vehicles was destroyed.
    Lost {
        class: String,
    },
    Jump,
    Blueprint(String),
    Trade(Trade),
}

#[derive(Debug, Clone, PartialEq)]
pub struct Trade {
    pub buy: bool,
    pub amount: i64,
    pub scu: u32,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Entry {
    pub at: u64,
    pub kind: String,
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub amount: Option<i64>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Session {
    pub started: u64,
    pub ended: u64,
    /// LIVE, PTU… Each has its own money.
    pub channel: String,
    pub start_balance: Option<i64>,
    pub balance: Option<i64>,
    pub earned: i64,
    pub spent: i64,
    pub contracts: u32,
    pub failed: u32,
    pub kills: u32,
    pub lost: u32,
    pub deaths: u32,
    pub jumps: u32,
    pub blueprints: u32,
    /// The balance over time.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub points: Vec<(u64, i64)>,
    /// Latest first.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub entries: Vec<Entry>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Book {
    /// Oldest first.
    sessions: Vec<Session>,
    /// Blueprints the player is known to own, as the game names them.
    owned: BTreeSet<String>,
    /// Log lines up to here are already counted.
    log_at: u64,
    /// Older logs already searched for blueprints.
    read: BTreeSet<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct State {
    pub current: Option<Session>,
    /// Latest first, without their details.
    pub past: Vec<Session>,
    pub owned: BTreeSet<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "do", rename_all = "camelCase")]
pub enum Edit {
    Own { name: String, on: bool },
    Forget,
}

#[derive(Default)]
struct Recorder {
    book: Book,
    channel: String,
    /// Trades waiting for the balance to confirm them.
    pending: Vec<(u64, Trade)>,
    balance_at: u64,
    died_at: u64,
    changed: bool,
    unsaved: bool,
    told_at: u64,
    saved_at: u64,
}

fn number(v: &Value) -> Option<i64> {
    v.as_i64()
        .or_else(|| v.as_f64().map(|n| n as i64))
        .or_else(|| v.as_str()?.parse().ok())
}

fn close_to(a: i64, b: i64) -> bool {
    (a - b).abs() <= (b.abs() / 50).max(1)
}

impl Recorder {
    /// The session `at` belongs to. `game` is when the running game started, known from its log only.
    fn session(&mut self, at: u64, game: Option<u64>) -> Option<&mut Session> {
        let sessions = &mut self.book.sessions;
        let fresh = match sessions.last() {
            None => true,
            Some(s) => {
                s.channel != self.channel
                    || (at > s.ended + GAP_MS && game.is_none_or(|g| g > s.ended))
            }
        };
        if fresh {
            if let Some(old) = sessions.last_mut() {
                old.points.clear();
                old.entries.clear();
            }
            sessions.push(Session {
                started: at,
                ended: at,
                channel: self.channel.clone(),
                ..Session::default()
            });
            let extra = sessions.len().saturating_sub(MAX_SESSIONS);
            sessions.drain(..extra);
            self.changed = true;
        }
        let s = sessions.last_mut()?;
        if at < s.started {
            // The app was opened in the middle of a game: its log tells the beginning.
            if game.is_none_or(|g| g > s.ended) {
                return None;
            }
            s.started = at;
        }
        s.ended = s.ended.max(at);
        Some(s)
    }

    fn frame(&mut self, frame: &Value, at: u64) {
        // An empty balance is left out of the frame or sent as zero while loading: neither is a loss.
        if let Some(b) = number(&frame["actor"]["state"]["uec_balance"]).filter(|b| *b > 0) {
            self.balance(b, at);
        }
        let dead = frame["events"]["events"].as_array().is_some_and(|list| {
            list.iter()
                .any(|e| e["type"].as_str() == Some("GAME_EVENT_TYPE_ACTOR_DEAD"))
        });
        if dead && at.saturating_sub(self.died_at) > SAME_DEATH_MS {
            self.died_at = at;
            if let Some(s) = self.session(at, None) {
                s.deaths += 1;
            }
            self.note(at, None, "death", String::new(), None);
        }
    }

    fn balance(&mut self, balance: i64, at: u64) {
        self.balance_at = at;
        let Some(s) = self.session(at, None) else {
            return;
        };
        let Some(before) = s.balance else {
            s.start_balance = Some(balance);
            s.balance = Some(balance);
            s.points.push((at, balance));
            self.changed = true;
            return;
        };
        let moved = balance - before;
        if moved == 0 {
            return;
        }
        s.balance = Some(balance);
        if moved > 0 {
            s.earned += moved;
        } else {
            s.spent -= moved;
        }
        s.points.push((at, balance));
        if s.points.len() > MAX_POINTS {
            // Keeps the first and last points, and one in two of the others.
            let last = s.points.len() - 1;
            let mut i = 0;
            s.points.retain(|_| {
                i += 1;
                i == 1 || i - 1 == last || i % 2 == 1
            });
        }
        self.changed = true;
        self.explain(moved, at);
    }

    /// Gives a movement of money its cause when it is known, or notes it alone.
    fn explain(&mut self, moved: i64, at: u64) {
        let trade = self.pending.iter().position(|(t, x)| {
            at.abs_diff(*t) <= TRADE_MS && close_to(moved, if x.buy { -x.amount } else { x.amount })
        });
        if let Some(i) = trade {
            let (t, trade) = self.pending.remove(i);
            self.traded(t, trade, Some(moved));
            return;
        }
        let Some(s) = self.book.sessions.last_mut() else {
            return;
        };
        if moved > 0 {
            let contract = s.entries.iter_mut().find(|e| {
                e.kind == "contract" && e.amount.is_none() && at.abs_diff(e.at) <= SAME_MOMENT_MS
            });
            if let Some(e) = contract {
                e.amount = Some(moved);
                return;
            }
        }
        self.note(at, None, "money", String::new(), Some(moved));
    }

    fn note(&mut self, at: u64, game: Option<u64>, kind: &str, text: String, amount: Option<i64>) {
        let Some(s) = self.session(at, game) else {
            return;
        };
        let entry = Entry {
            at,
            kind: kind.to_string(),
            text,
            amount,
        };
        let i = s
            .entries
            .iter()
            .position(|e| e.at <= at)
            .unwrap_or(s.entries.len());
        s.entries.insert(i, entry);
        s.entries.truncate(MAX_ENTRIES);
        self.changed = true;
    }

    /// Takes back a movement noted alone just before its cause came in from the log.
    fn claim(&mut self, at: u64, within: u64, fits: impl Fn(i64) -> bool) -> Option<i64> {
        let s = self.book.sessions.last_mut()?;
        let i = s.entries.iter().position(|e| {
            e.kind == "money" && at.abs_diff(e.at) <= within && e.amount.is_some_and(&fits)
        })?;
        s.entries.remove(i).amount
    }

    fn log(&mut self, facts: Vec<Fact>, game: u64) {
        let seen = self.book.log_at;
        for f in facts {
            if f.at <= seen {
                continue;
            }
            self.book.log_at = self.book.log_at.max(f.at);
            self.fact(f, game);
        }
    }

    fn fact(&mut self, f: Fact, game: u64) {
        let at = f.at;
        let old = self.session(at, Some(game)).is_none();
        if let What::Blueprint(name) = &f.what {
            self.book.owned.insert(name.clone());
            self.changed = true;
        }
        if old {
            return;
        }
        let Some(s) = self.book.sessions.last_mut() else {
            return;
        };
        let game = Some(game);
        match f.what {
            What::Contract { title, outcome } => {
                let done = outcome == "complete";
                match outcome {
                    "complete" => s.contracts += 1,
                    "failed" => s.failed += 1,
                    _ => {}
                }
                let paid = done
                    .then(|| self.claim(at, SAME_MOMENT_MS, |n| n > 0))
                    .flatten();
                let kind = if done { "contract" } else { outcome };
                self.note(at, game, kind, title, paid);
            }
            What::Kill { class } => {
                s.kills += 1;
                self.note(at, game, "kill", class, None);
            }
            What::Lost { class } => {
                s.lost += 1;
                self.note(at, game, "lost", class, None);
            }
            What::Jump => {
                s.jumps += 1;
                self.changed = true;
            }
            What::Blueprint(name) => {
                s.blueprints += 1;
                self.note(at, game, "blueprint", name, None);
            }
            What::Trade(trade) => {
                let want = if trade.buy {
                    -trade.amount
                } else {
                    trade.amount
                };
                match self.claim(at, TRADE_MS, |n| close_to(n, want)) {
                    Some(moved) => self.traded(at, trade, Some(moved)),
                    None => self.pending.push((at, trade)),
                }
            }
        }
    }

    fn traded(&mut self, at: u64, trade: Trade, moved: Option<i64>) {
        let kind = if trade.buy { "buy" } else { "sell" };
        self.note(at, None, kind, format!("{} SCU", trade.scu), moved);
    }

    fn edit(&mut self, edit: Edit) {
        match edit {
            Edit::Own { name, on } => {
                let name: String = name.trim().chars().take(120).collect();
                if on && !name.is_empty() {
                    self.book.owned.insert(name);
                } else {
                    self.book.owned.remove(&name);
                }
            }
            Edit::Forget => {
                self.book.sessions.clear();
                self.pending.clear();
            }
        }
        self.changed = true;
    }

    /// Settles the trades the balance did not follow.
    fn tick(&mut self, now: u64) {
        let due: Vec<_> = {
            let (due, wait) = std::mem::take(&mut self.pending)
                .into_iter()
                .partition(|(at, _)| now.saturating_sub(*at) > TRADE_MS);
            self.pending = wait;
            due
        };
        for (at, trade) in due {
            // With the balance in sight, an order that did not move it was refused.
            if self.balance_at < at {
                self.traded(at, trade, None);
            }
        }
    }

    fn state(&self) -> State {
        let mut list = self.book.sessions.iter().rev();
        State {
            current: list.next().cloned(),
            past: list
                .map(|s| Session {
                    points: vec![],
                    entries: vec![],
                    ..s.clone()
                })
                .collect(),
            owned: self.book.owned.clone(),
        }
    }
}

pub struct Journal {
    inner: Mutex<Recorder>,
    file: Option<PathBuf>,
}

impl Journal {
    pub fn load(app: &AppHandle) -> Journal {
        let file = app.path().app_data_dir().ok().map(|d| d.join(FILE));
        let book = file
            .as_ref()
            .and_then(|f| std::fs::read_to_string(f).ok())
            .and_then(|t| serde_json::from_str(&t).ok())
            .unwrap_or_default();
        Journal {
            inner: Mutex::new(Recorder {
                book,
                ..Recorder::default()
            }),
            file,
        }
    }

    pub fn frames(&self, batch: &[Value]) {
        let mut r = self.inner.lock().unwrap();
        for stamped in batch {
            let at = stamped["at"].as_u64().unwrap_or_else(now_ms);
            r.frame(&stamped["frame"], at);
        }
    }

    /// What the log said since the last call. `last_at` is set while the player is in the game world.
    pub fn log(&self, dir: &str, facts: Vec<Fact>, game: u64, last_at: Option<u64>) {
        let channel = Path::new(dir)
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        let mut r = self.inner.lock().unwrap();
        r.channel = channel;
        r.log(facts, game);
        if let Some(at) = last_at {
            r.session(at, Some(game));
        }
    }

    pub fn now(&self) -> State {
        self.inner.lock().unwrap().state()
    }

    pub fn edit(&self, edit: Edit) -> State {
        let mut r = self.inner.lock().unwrap();
        r.edit(edit);
        r.state()
    }

    /// Saves when needed, and returns the state if the windows should hear about it.
    pub fn tick(&self) -> Option<State> {
        let now = now_ms();
        let mut r = self.inner.lock().unwrap();
        r.tick(now);
        let goes_on = r
            .book
            .sessions
            .last()
            .is_some_and(|s| s.ended > r.told_at && now.saturating_sub(r.told_at) > BEAT_MS);
        let tell = r.changed || goes_on;
        r.unsaved |= tell;
        r.changed = false;
        let text = (r.unsaved && now.saturating_sub(r.saved_at) > SAVE_MS)
            .then(|| serde_json::to_string(&r.book).ok())
            .flatten();
        if text.is_some() {
            r.unsaved = false;
            r.saved_at = now;
        }
        let state = tell.then(|| {
            r.told_at = now;
            r.state()
        });
        drop(r);
        if let (Some(file), Some(text)) = (&self.file, text) {
            if let Err(e) = store::write_whole(file, &text) {
                eprintln!("citadel: sessions not saved: {e}");
            }
        }
        state
    }

    /// Searches the logs of earlier games for the blueprints received before the app was there.
    pub fn learn(&self, dir: &Path) {
        let Ok(files) = std::fs::read_dir(dir.join("logbackups")) else {
            return;
        };
        for f in files.flatten() {
            let name = f.file_name().to_string_lossy().into_owned();
            if !name.ends_with(".log") || self.inner.lock().unwrap().book.read.contains(&name) {
                continue;
            }
            let Ok(bytes) = std::fs::read(f.path()) else {
                continue;
            };
            let found: Vec<String> = bytes
                .split(|b| *b == b'\n')
                .filter_map(|l| blueprint_in(&String::from_utf8_lossy(l)))
                .collect();
            let mut r = self.inner.lock().unwrap();
            r.book.owned.extend(found);
            r.book.read.insert(name);
            r.changed = true;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const T: u64 = 1_800_000_000_000;
    const MIN: u64 = 60_000;

    fn money(r: &mut Recorder, at: u64, n: i64) {
        r.frame(
            &json!({ "actor": { "state": { "uec_balance": n.to_string() } } }),
            at,
        );
    }
    fn contract(at: u64) -> Fact {
        Fact {
            at,
            what: What::Contract {
                title: "Haul".into(),
                outcome: "complete",
            },
        }
    }
    fn trade(at: u64, buy: bool, amount: i64, scu: u32) -> Fact {
        Fact {
            at,
            what: What::Trade(Trade { buy, amount, scu }),
        }
    }
    fn last(r: &Recorder) -> &Session {
        r.book.sessions.last().unwrap()
    }

    #[test]
    fn a_reward_goes_with_its_contract_whichever_comes_first() {
        let mut r = Recorder::default();
        money(&mut r, T, 1000);
        money(&mut r, T + 1000, 6000);
        r.log(vec![contract(T + 2000)], T - MIN);
        r.log(vec![contract(T + 5 * MIN)], T - MIN);
        money(&mut r, T + 5 * MIN + 1500, 9000);
        money(&mut r, T + 7 * MIN, 8500);
        let s = last(&r);
        assert_eq!((s.contracts, s.earned, s.spent), (2, 8000, 500));
        let list: Vec<_> = s
            .entries
            .iter()
            .map(|e| (e.kind.as_str(), e.amount))
            .collect();
        assert_eq!(
            list,
            [
                ("money", Some(-500)),
                ("contract", Some(3000)),
                ("contract", Some(5000))
            ]
        );
    }

    #[test]
    fn a_missing_balance_is_not_a_loss() {
        let mut r = Recorder::default();
        money(&mut r, T, 1000);
        money(&mut r, T + 10, 0);
        r.frame(&json!({ "actor": { "state": {} } }), T + 20);
        money(&mut r, T + 30, 1000);
        assert_eq!((last(&r).earned, last(&r).spent), (0, 0));
    }

    #[test]
    fn only_a_trade_the_balance_followed_is_noted() {
        let mut r = Recorder::default();
        money(&mut r, T, 100_000);
        r.log(vec![trade(T + 1000, true, 40_000, 32)], T);
        r.log(vec![trade(T + 2000, true, 7000, 8)], T);
        money(&mut r, T + 3000, 60_000);
        r.tick(T + 3 * MIN);
        let first = last(&r).entries.iter().map(|e| (e.kind.as_str(), e.amount));
        assert_eq!(first.collect::<Vec<_>>(), [("buy", Some(-40_000))]);
        r.log(vec![trade(T + 4 * MIN, false, 30_000, 24)], T);
        money(&mut r, T + 4 * MIN + 500, 90_000);
        assert_eq!(last(&r).entries[0].kind, "sell");
        assert!(r.pending.is_empty());
    }

    #[test]
    fn without_telemetry_the_log_is_trusted() {
        let mut r = Recorder::default();
        r.log(vec![trade(T, true, 40_000, 32)], T);
        r.tick(T + 2 * MIN);
        assert_eq!(last(&r).entries.len(), 1);
        assert_eq!(last(&r).entries[0].amount, None);
    }

    #[test]
    fn a_long_pause_or_another_channel_starts_a_session() {
        let mut r = Recorder::default();
        money(&mut r, T, 1000);
        money(&mut r, T + 20 * MIN, 1500);
        assert_eq!(r.book.sessions.len(), 1);
        money(&mut r, T + 120 * MIN, 9000);
        assert_eq!(r.book.sessions.len(), 2);
        assert_eq!((last(&r).earned, last(&r).start_balance), (0, Some(9000)));
        r.channel = "PTU".into();
        money(&mut r, T + 121 * MIN, 20_000_000);
        assert_eq!((r.book.sessions.len(), last(&r).earned), (3, 0));
    }

    #[test]
    fn the_log_tells_what_happened_before_the_app_opened_and_is_counted_once() {
        let mut r = Recorder::default();
        money(&mut r, T, 1000);
        let log = vec![contract(T - 90 * MIN), contract(T - 10 * MIN)];
        r.log(log.clone(), T - 100 * MIN);
        r.log(log, T - 100 * MIN);
        assert_eq!(r.book.sessions.len(), 1);
        assert_eq!((last(&r).contracts, last(&r).started), (2, T - 90 * MIN));
        // An older game's log adds nothing to this session.
        let mut r = Recorder::default();
        money(&mut r, T, 1000);
        r.fact(contract(T - 300 * MIN), T + 1);
        assert_eq!(last(&r).contracts, 0);
    }

    #[test]
    fn a_long_session_keeps_its_ends() {
        let mut r = Recorder::default();
        for i in 0..1000 {
            money(&mut r, T + i * 1000, 1000 + i as i64);
        }
        let p = &last(&r).points;
        assert!(p.len() <= MAX_POINTS);
        assert_eq!((p[0].1, p[p.len() - 1].1), (1000, 1999));
    }
}
