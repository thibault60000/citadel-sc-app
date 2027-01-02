//! The game's local telemetry: forwards frames to the windows and phones, and sends actions back.
use crate::game;
use crate::party::Watch;
use crate::phones::Hub;
use crate::session::Journal;
use citadel_telemetry::client::grpc_code;
use citadel_telemetry::diagnosis::{diagnose, local_address, LogDiagnosis};
use citadel_telemetry::policy::{self, Request};
use citadel_telemetry::supervisor::{now_ms, start, Config, Handle, Report, Sink};
use citadel_telemetry::{normalize_passphrase, GameAction, Schema, SchemaInfo, TriggerOutcome};
use serde::Serialize;
use serde_json::Value;
use std::collections::{HashSet, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

const LOG_SIZE: usize = 60;
const SCHEMA_FILE: &str = "sc_telemetry.desc";
const BUILD_FILE: &str = "build.txt";
const CALL_TIMEOUT: Duration = Duration::from_secs(2);
const MAX_HOLD_MS: u32 = 5000;
const ADDRESS_REFRESH: Duration = Duration::from_secs(15);
/// Kept out of settings.json, which is readable by every window.
const PASSPHRASE_FILE: &str = "telemetry-passphrase.txt";

struct EventSink {
    app: AppHandle,
    hub: Arc<Hub>,
}

impl Sink for EventSink {
    fn report(&self, r: &Report) {
        let _ = self.app.emit("telemetry-status", r);
        self.hub.publish("telemetry-status", r);
    }

    fn frames(&self, batch: Vec<Value>) {
        if batch.iter().any(is_death_or_respawn) {
            if let Some(w) = self.app.try_state::<Watch>() {
                w.died();
            }
        }
        if let Some(j) = self.app.try_state::<Journal>() {
            j.frames(&batch);
        }
        self.hub.publish("telemetry-frames", &batch);
        let _ = self.app.emit("telemetry-frames", batch);
    }
}

/// Frames come with the time they were received: `{ at, frame }`.
fn is_death_or_respawn(stamped: &Value) -> bool {
    stamped["frame"]["events"]["events"]
        .as_array()
        .is_some_and(|list| {
            list.iter().any(|e| {
                matches!(
                    e["type"].as_str(),
                    Some("GAME_EVENT_TYPE_ACTOR_DEAD" | "GAME_EVENT_TYPE_ACTOR_RESPAWN")
                )
            })
        })
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Catalog {
    pub actions: Vec<GameAction>,
    pub at: u64,
    pub build: String,
    /// Listed by the game but refused when sent, such as axis actions.
    pub refused: Vec<String>,
}

/// All the windows know of the passphrase: enough to compare it with the one in the game's options.
#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PassphraseInfo {
    pub set: bool,
    pub preview: Option<String>,
    pub length: usize,
}

fn preview(p: &str) -> String {
    let chars: Vec<char> = p.chars().collect();
    if chars.len() <= 6 {
        return "•".repeat(chars.len());
    }
    let head: String = chars[..2].iter().collect();
    let tail: String = chars[chars.len() - 2..].iter().collect();
    format!("{head}••••{tail}")
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogEntry {
    pub at: u64,
    pub name: String,
    /// Label of the window that asked, or the phone's name.
    pub source: String,
    pub ok: bool,
    pub status: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Diagnosis {
    pub cfg: Option<game::TelemetryCfg>,
    pub version: Option<String>,
    pub log: LogDiagnosis,
    pub schema: SchemaInfo,
    pub report: Report,
}

pub struct Telemetry {
    pub handle: Handle,
    /// Folder of the game channel in use, empty until the player has one.
    channel: Mutex<String>,
    catalog: Mutex<Catalog>,
    log: Mutex<VecDeque<LogEntry>>,
    last: Mutex<Option<Instant>>,
    sensitive: AtomicBool,
    dir: PathBuf,
    passphrase_file: Option<PathBuf>,
    passphrase: Mutex<Option<String>>,
    /// Address of a game running on another PC.
    remote: Mutex<Option<String>>,
}

fn data_dir(app: &AppHandle) -> PathBuf {
    app.path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir())
        .join("telemetry")
}

/// The schema the player imported after a game patch, or the bundled one.
fn load_schema(dir: &Path) -> Schema {
    let file = dir.join(SCHEMA_FILE);
    std::fs::read(&file)
        .ok()
        .and_then(|b| Schema::from_bytes(&b, &file.to_string_lossy(), &build_label(dir)).ok())
        .unwrap_or_else(Schema::bundled)
}

fn build_label(dir: &Path) -> String {
    std::fs::read_to_string(dir.join(BUILD_FILE))
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|_| "?".into())
}

/// The game writes its address to Game.log when it starts, so the list is refreshed regularly.
async fn refresh_addresses(app: AppHandle, handle: Handle) {
    loop {
        let (channel, remote) = app
            .try_state::<Telemetry>()
            .map(|t| {
                (
                    t.channel.lock().unwrap().clone(),
                    t.remote.lock().unwrap().clone(),
                )
            })
            .unwrap_or_default();
        let list =
            tauri::async_runtime::spawn_blocking(move || addresses(&channel, remote.as_deref()))
                .await
                .unwrap_or_default();
        handle.set_addresses(list);
        tokio::time::sleep(ADDRESS_REFRESH).await;
    }
}

impl Telemetry {
    pub fn start(app: &AppHandle, hub: Arc<Hub>) -> Self {
        let dir = data_dir(app);
        // Off until the main window has read the settings.
        let (handle, run) = start(
            Config::default(),
            load_schema(&dir),
            false,
            Arc::new(EventSink {
                app: app.clone(),
                hub,
            }),
        );
        tauri::async_runtime::spawn(run);
        tauri::async_runtime::spawn(refresh_addresses(app.clone(), handle.clone()));
        let passphrase_file = app
            .path()
            .app_config_dir()
            .ok()
            .map(|d| d.join(PASSPHRASE_FILE));
        let passphrase = passphrase_file
            .as_ref()
            .and_then(|f| std::fs::read_to_string(f).ok())
            .and_then(|s| normalize_passphrase(&s).ok());
        handle.set_passphrase(passphrase.clone());
        Telemetry {
            handle,
            channel: Mutex::default(),
            catalog: Mutex::default(),
            log: Mutex::default(),
            last: Mutex::default(),
            sensitive: AtomicBool::new(false),
            dir,
            passphrase_file,
            passphrase: Mutex::new(passphrase),
            remote: Mutex::default(),
        }
    }

    pub fn channel_dir(&self) -> Option<String> {
        Some(self.channel.lock().unwrap().clone()).filter(|d| !d.is_empty())
    }

    pub fn passphrase_info(&self) -> PassphraseInfo {
        match self.passphrase.lock().unwrap().as_deref() {
            Some(p) => PassphraseInfo {
                set: true,
                preview: Some(preview(p)),
                length: p.chars().count(),
            },
            None => PassphraseInfo::default(),
        }
    }

    /// Stores and applies the passphrase. `None` forgets it.
    pub fn set_passphrase(&self, raw: Option<String>) -> Result<PassphraseInfo, String> {
        let value = match raw {
            Some(r) => Some(normalize_passphrase(&r).map_err(|e| {
                serde_json::to_value(e)
                    .ok()
                    .and_then(|v| v.as_str().map(String::from))
                    .unwrap_or_default()
            })?),
            None => None,
        };
        if let Some(file) = &self.passphrase_file {
            match &value {
                Some(p) => crate::store::write_whole(file, p)?,
                None => {
                    let _ = std::fs::remove_file(file);
                }
            }
        }
        *self.passphrase.lock().unwrap() = value.clone();
        self.handle.set_passphrase(value);
        Ok(self.passphrase_info())
    }

    pub fn configure(
        &self,
        enabled: bool,
        sensitive: bool,
        channel: String,
        remote: Option<String>,
    ) {
        let remote = remote
            .map(|r| r.trim().to_string())
            .filter(|r| valid_remote(r));
        let changed =
            *self.channel.lock().unwrap() != channel || *self.remote.lock().unwrap() != remote;
        if changed {
            *self.channel.lock().unwrap() = channel.clone();
            *self.remote.lock().unwrap() = remote.clone();
            self.handle
                .set_addresses(addresses(&channel, remote.as_deref()));
        }
        self.handle.set_enabled(enabled);
        self.sensitive.store(sensitive, Ordering::Relaxed);
    }

    pub async fn actions(&self, refresh: bool) -> Result<Catalog, String> {
        let cached = self.catalog.lock().unwrap().clone();
        if !refresh && !cached.actions.is_empty() {
            return Ok(cached);
        }
        let client = self.handle.client().ok_or("NOT_CONNECTED")?;
        let actions = client
            .list_actions(CALL_TIMEOUT)
            .await
            .map_err(|s| grpc_code(&s))?;
        let refused = if cached.build == client.schema.info.build {
            cached.refused
        } else {
            vec![]
        };
        let cat = Catalog {
            actions,
            at: now_ms(),
            build: client.schema.info.build.clone(),
            refused,
        };
        *self.catalog.lock().unwrap() = cat.clone();
        Ok(cat)
    }

    pub async fn trigger(
        &self,
        name: &str,
        hold_ms: Option<u32>,
        confirmed: bool,
        source: &str,
    ) -> TriggerOutcome {
        let out = self.send(name, hold_ms, confirmed).await;
        if out.status == "TRIGGER_GAME_ACTION_STATUS_FILTERED" {
            let mut cat = self.catalog.lock().unwrap();
            if !cat.refused.iter().any(|n| n == name) {
                cat.refused.push(name.to_string());
            }
        }
        let mut log = self.log.lock().unwrap();
        log.push_front(LogEntry {
            at: now_ms(),
            name: name.to_string(),
            source: source.to_string(),
            ok: out.ok,
            status: out.status.clone(),
            message: out.message.clone(),
        });
        log.truncate(LOG_SIZE);
        out
    }

    async fn send(&self, name: &str, hold_ms: Option<u32>, confirmed: bool) -> TriggerOutcome {
        let refuse = |status: &str| TriggerOutcome {
            ok: false,
            status: status.into(),
            message: String::new(),
        };
        let Some(client) = self.handle.client() else {
            return refuse("NOT_CONNECTED");
        };
        if self.catalog.lock().unwrap().actions.is_empty() {
            let _ = self.actions(true).await;
        }
        let names: Vec<String> = self
            .catalog
            .lock()
            .unwrap()
            .actions
            .iter()
            .map(|a| a.name.clone())
            .collect();
        let since_last_ms = self
            .last
            .lock()
            .unwrap()
            .map(|t| t.elapsed().as_millis() as u64);
        let req = Request {
            name,
            catalog: &names,
            sensitive_allowed: self.sensitive.load(Ordering::Relaxed),
            confirmed,
            since_last_ms,
        };
        if let Err(r) = policy::check(&req) {
            return refuse(r.code());
        }
        let holdable = self
            .catalog
            .lock()
            .unwrap()
            .actions
            .iter()
            .any(|a| a.name == name && a.holdable);
        *self.last.lock().unwrap() = Some(Instant::now());
        client
            .trigger(
                name,
                hold_ms.filter(|_| holdable).map(|h| h.min(MAX_HOLD_MS)),
                CALL_TIMEOUT,
            )
            .await
    }

    pub fn log(&self) -> Vec<LogEntry> {
        self.log.lock().unwrap().iter().cloned().collect()
    }

    pub fn diagnose(&self, channel: &str) -> Diagnosis {
        let dir = (!channel.is_empty()).then_some(Path::new(channel));
        let log = dir.and_then(|d| std::fs::read(game::ci(d, "Game.log")).ok());
        Diagnosis {
            cfg: dir.and_then(game::telemetry_cfg),
            version: dir.and_then(game::log_version),
            log: log
                .map(|b| diagnose(&String::from_utf8_lossy(&b)))
                .unwrap_or_default(),
            schema: self.handle.schema().info.clone(),
            report: self.handle.report(),
        }
    }

    /// Imports a schema extracted from the game after a patch. `None` goes back to the bundled one.
    pub fn use_schema(
        &self,
        path: Option<String>,
        build: Option<String>,
    ) -> Result<SchemaInfo, String> {
        let file = self.dir.join(SCHEMA_FILE);
        let schema = match path {
            Some(p) => {
                let bytes = std::fs::read(&p).map_err(|e| e.to_string())?;
                let label = build.unwrap_or_else(|| {
                    Path::new(&p)
                        .file_stem()
                        .map(|s| s.to_string_lossy().into_owned())
                        .unwrap_or_default()
                });
                let schema = Schema::from_bytes(&bytes, &file.to_string_lossy(), &label)
                    .map_err(|e| e.to_string())?;
                std::fs::create_dir_all(&self.dir).map_err(|e| e.to_string())?;
                std::fs::write(&file, &bytes).map_err(|e| e.to_string())?;
                std::fs::write(self.dir.join(BUILD_FILE), &label).map_err(|e| e.to_string())?;
                schema
            }
            None => {
                let _ = std::fs::remove_file(&file);
                let _ = std::fs::remove_file(self.dir.join(BUILD_FILE));
                Schema::bundled()
            }
        };
        let info = schema.info.clone();
        *self.catalog.lock().unwrap() = Catalog::default();
        self.handle.set_schema(schema);
        Ok(info)
    }

    pub fn record(&self, on: bool) -> Result<Option<String>, String> {
        if !on {
            return Ok(self.handle.record_stop());
        }
        let name = format!("capture-{}.jsonl", now_ms());
        self.handle
            .record_start(self.dir.join("captures").join(name))
            .map(Some)
    }
}

/// Only accepts `host:port`.
fn valid_remote(r: &str) -> bool {
    let Some((host, port)) = r.rsplit_once(':') else {
        return false;
    };
    !host.is_empty()
        && host.len() <= 253
        && host
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-')
        && port.parse::<u16>().is_ok_and(|p| p > 0)
}

/// Where the game's service may listen, most likely first.
fn addresses(channel: &str, remote: Option<&str>) -> Vec<String> {
    let mut out: Vec<String> = remote.map(String::from).into_iter().collect();
    if !channel.is_empty() {
        let dir = PathBuf::from(channel);
        if let Some(a) = log_address(&dir) {
            out.push(a);
        }
        if let Some(p) = game::cfg_port(&dir) {
            out.push(format!("127.0.0.1:{p}"));
        }
    }
    out.push(citadel_telemetry::DEFAULT_ADDR.to_string());
    let mut seen = HashSet::new();
    out.retain(|a| seen.insert(a.clone()));
    out
}

/// The address the game logs at start: `Local services server is running on 127.0.0.1:2942`.
fn log_address(dir: &Path) -> Option<String> {
    let log = diagnose(&game::log_head(dir, 4 * 1024 * 1024)?);
    // Always loopback, even when the game listens on 0.0.0.0: a file never makes the app contact another machine.
    log.listening.as_deref().and_then(local_address)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn sees_a_death_in_a_stamped_frame() {
        let frame =
            |kind| json!({ "at": 1, "frame": { "events": { "events": [{ "type": kind }] } } });
        assert!(is_death_or_respawn(&frame("GAME_EVENT_TYPE_ACTOR_DEAD")));
        assert!(!is_death_or_respawn(&frame(
            "GAME_EVENT_TYPE_QUANTUM_ARRIVED"
        )));
    }
}
