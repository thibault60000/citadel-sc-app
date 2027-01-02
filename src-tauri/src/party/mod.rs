//! What Game.log tells about the session: group, invites, contracts, injuries, gear and notable events.
mod reader;
mod tail;
#[cfg(test)]
mod tests;

pub use reader::blueprint_in;

use crate::game;
use crate::gear::{HelmetWhere, Worn};
use crate::phones::Hub;
use crate::session::Journal;
use crate::telemetry::Telemetry;
use crate::wounds::Wound;
use citadel_telemetry::supervisor::{now_ms, Phase};
use serde::Serialize;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tail::Tail;
use tauri::{AppHandle, Emitter, Manager};

const POLL: Duration = Duration::from_secs(2);

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Invite {
    pub from: String,
    pub at: u64,
}

/// Another player whose ship the player boarded.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Seen {
    pub name: String,
    pub ship: String,
    pub at: u64,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct HeldContract {
    pub id: String,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub objective: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub objectives: Vec<String>,
    pub accepted_at: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub status: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LogEvent {
    pub at: u64,
    pub kind: String,
    /// The detail only (a contract title, a player's name). The label comes from `kind`.
    pub text: String,
}

/// Where the player is in the game itself.
#[derive(Debug, Clone, Copy, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Stage {
    /// The game is closed, or its log too old to tell.
    #[default]
    Off,
    Menu,
    Loading,
    Playing,
}

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Party {
    pub stage: Stage,
    pub playing: bool,
    pub grouped: bool,
    pub since: Option<u64>,
    /// Other members close enough for the game to show their marker.
    pub near: usize,
    pub invite: Option<Invite>,
    pub invited_by: Option<String>,
    /// Others in the crew channel of the ship, latest first.
    pub crew: Vec<String>,
    /// Whether the area is under surveillance. Unknown until the game says so.
    pub monitored: Option<bool>,
    pub private: bool,
    /// Latest first.
    pub seen: Vec<Seen>,
    /// Worst first.
    pub wounds: Vec<Wound>,
    pub gear: Vec<Worn>,
    pub helmet_where: HelmetWhere,
    pub handle: Option<String>,
    pub shard: Option<String>,
    /// Last call with air traffic control.
    pub atc_at: Option<u64>,
    pub nav_target: Option<String>,
    pub contracts: Vec<HeldContract>,
    /// Latest first.
    pub events: Vec<LogEvent>,
}

#[derive(Default)]
pub struct Watch {
    party: Mutex<Party>,
    died_at: AtomicU64,
}

impl Watch {
    pub fn now(&self) -> Party {
        self.party.lock().unwrap().clone()
    }

    /// The player died, or came back in a new body.
    pub fn died(&self) {
        self.died_at.store(now_ms(), Ordering::Relaxed);
    }
}

pub fn start(app: &AppHandle, hub: Arc<Hub>) {
    let app = app.clone();
    std::thread::spawn(move || {
        let mut tail = Tail::default();
        let mut learned = String::new();
        loop {
            let watch = app.state::<Watch>();
            let telemetry = app.state::<Telemetry>();
            let party = match telemetry.channel_dir() {
                Some(dir) if tail.read(&game::ci(Path::new(&dir), "Game.log")).is_ok() => {
                    let journal = app.state::<Journal>();
                    let r = &mut tail.reader;
                    let playing = r.party.playing.then_some(r.last_at);
                    journal.log(&dir, std::mem::take(&mut r.facts), r.first_at, playing);
                    if learned != dir {
                        learned.clone_from(&dir);
                        let app = app.clone();
                        std::thread::spawn(move || app.state::<Journal>().learn(Path::new(&dir)));
                    }
                    // The log can stay quiet for a long time in a running game, so its silence
                    // does not count while telemetry frames are coming in.
                    let streaming = matches!(
                        telemetry.handle.report().phase,
                        Phase::Streaming | Phase::Connected
                    );
                    let now = if streaming {
                        tail.reader.last_at
                    } else {
                        now_ms()
                    };
                    tail.reader.now(now, watch.died_at.load(Ordering::Relaxed))
                }
                _ => Party::default(),
            };
            let previous = std::mem::replace(&mut *watch.party.lock().unwrap(), party.clone());
            if previous != party {
                let _ = app.emit("party", &party);
                hub.publish("party", &party);
            }
            if let Some(state) = app.state::<Journal>().tick() {
                let _ = app.emit("session", &state);
                hub.publish("session", &state);
            }
            std::thread::sleep(POLL);
        }
    });
}
