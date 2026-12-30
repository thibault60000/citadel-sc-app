//! Keeps the connection to the game alive.
//!
//! A closed game, a missing service, an outdated schema or a refused passphrase are normal states, retried every few
//! seconds with a plain TCP check first. Frames are delivered in batches so the windows wake up less often, and none is
//! dropped because an event only appears in one frame.
use crate::client::{grpc_code, is_auth_refusal, probe, Client};
use crate::schema::{Schema, SchemaInfo};
use serde::Serialize;
use serde_json::{json, Value};
use std::future::Future;
use std::io::Write;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::sync::{watch, Notify};
use tonic::Code;

const PROBE_TIMEOUT: Duration = Duration::from_millis(600);
const RECONNECT_DELAY: Duration = Duration::from_secs(1);
/// Batches between two reports while streaming: about a second.
const REPORT_EVERY: u32 = 10;

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum Phase {
    Disabled,
    Checking,
    /// Nothing listens: the game is closed, telemetry is off, or the build does not start the service.
    Unavailable,
    Connecting,
    /// The stream is open but no frame came yet, as before the character spawns.
    Connected,
    Streaming,
    Reconnecting,
    IncompatibleSchema,
    /// The game wants its passphrase. The detail is `missing` or `rejected`.
    Locked,
    Error,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    pub phase: Phase,
    pub detail: Option<String>,
    pub address: String,
    pub schema: SchemaInfo,
    /// Frames received since the stream opened.
    pub frames: u64,
    pub unknown_fields: u64,
    pub decode_errors: u64,
    pub last_frame_at: Option<u64>,
    /// When the phase began, in Unix milliseconds.
    pub since: u64,
    /// File the frames are being recorded to.
    pub recording: Option<String>,
    /// Whether a passphrase is set. The passphrase itself must stay out: paired devices get this report too.
    pub passphrase: bool,
}

pub trait Sink: Send + Sync + 'static {
    fn report(&self, report: &Report);
    fn frames(&self, batch: Vec<Value>);
}

#[derive(Debug, Clone)]
pub struct Config {
    pub addr: String,
    pub batch: Duration,
    pub retry_min: Duration,
    pub retry_max: Duration,
    /// Unreadable frames in a row before the schema is declared incompatible.
    pub max_decode_errors: u64,
}

impl Default for Config {
    fn default() -> Self {
        Config {
            addr: crate::client::DEFAULT_ADDR.into(),
            batch: Duration::from_millis(100),
            retry_min: Duration::from_secs(2),
            retry_max: Duration::from_secs(10),
            max_decode_errors: 20,
        }
    }
}

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

struct Recorder {
    path: PathBuf,
    out: std::io::BufWriter<std::fs::File>,
}

struct Shared {
    config: Config,
    enabled: watch::Sender<bool>,
    /// Ends a pause between two tries.
    wake: Notify,
    /// Ends an open stream, to start again with a new schema or passphrase.
    restart: Notify,
    schema: Mutex<Arc<Schema>>,
    passphrase: Mutex<Option<String>>,
    /// Tried in order. `config.addr` is used when empty.
    addresses: Mutex<Vec<String>>,
    client: Mutex<Option<Client>>,
    report: Mutex<Report>,
    recorder: Mutex<Option<Recorder>>,
    sink: Arc<dyn Sink>,
}

#[derive(Clone)]
pub struct Handle(Arc<Shared>);

impl Handle {
    pub fn set_enabled(&self, on: bool) {
        self.0.enabled.send_replace(on);
    }

    pub fn set_schema(&self, schema: Schema) {
        *self.0.schema.lock().unwrap() = Arc::new(schema);
        self.0.restart.notify_one();
        self.0.wake.notify_one();
    }

    pub fn set_passphrase(&self, passphrase: Option<String>) {
        let mut cur = self.0.passphrase.lock().unwrap();
        if *cur == passphrase {
            return;
        }
        *cur = passphrase;
        let set = cur.is_some();
        drop(cur);
        self.update(|r| r.passphrase = set);
        self.0.restart.notify_one();
        self.0.wake.notify_one();
    }

    /// Addresses to try in order. An empty list means the default one.
    pub fn set_addresses(&self, list: Vec<String>) {
        let mut cur = self.0.addresses.lock().unwrap();
        if *cur != list {
            *cur = list;
            drop(cur);
            self.0.wake.notify_one();
        }
    }

    fn addresses(&self) -> Vec<String> {
        let list = self.0.addresses.lock().unwrap().clone();
        if list.is_empty() {
            vec![self.0.config.addr.clone()]
        } else {
            list
        }
    }

    pub fn schema(&self) -> Arc<Schema> {
        self.0.schema.lock().unwrap().clone()
    }

    /// Checks again now.
    pub fn retry(&self) {
        self.0.wake.notify_one();
    }

    /// The client of the open stream, or `None` when there is none.
    pub fn client(&self) -> Option<Client> {
        self.0.client.lock().unwrap().clone()
    }

    pub fn report(&self) -> Report {
        self.0.report.lock().unwrap().clone()
    }

    /// Records every frame to a JSON Lines file whose first line describes the schema.
    pub fn record_start(&self, path: PathBuf) -> Result<String, String> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        let file = std::fs::File::create(&path).map_err(|e| e.to_string())?;
        let mut out = std::io::BufWriter::new(file);
        let head = json!({ "kind": "citadelle-telemetry-capture", "started": now_ms(), "schema": self.schema().info });
        writeln!(out, "{head}").map_err(|e| e.to_string())?;
        let shown = path.to_string_lossy().into_owned();
        *self.0.recorder.lock().unwrap() = Some(Recorder { path, out });
        self.update(|r| r.recording = Some(shown.clone()));
        Ok(shown)
    }

    pub fn record_stop(&self) -> Option<String> {
        let rec = self.0.recorder.lock().unwrap().take()?;
        let Recorder { path, mut out } = rec;
        let _ = out.flush();
        self.update(|r| r.recording = None);
        Some(path.to_string_lossy().into_owned())
    }

    fn update(&self, f: impl FnOnce(&mut Report)) {
        let r = {
            let mut r = self.0.report.lock().unwrap();
            f(&mut r);
            r.clone()
        };
        self.0.sink.report(&r);
    }

    fn phase(&self, phase: Phase, detail: Option<String>) {
        let schema = self.schema().info.clone();
        self.update(|r| {
            if r.phase != phase {
                r.since = now_ms();
            }
            r.phase = phase;
            r.detail = detail;
            r.schema = schema;
        });
    }

    fn record(&self, frames: &[Value]) {
        let mut rec = self.0.recorder.lock().unwrap();
        if let Some(r) = rec.as_mut() {
            for f in frames {
                let _ = writeln!(r.out, "{f}");
            }
        }
    }

    /// Pauses, but ends early on `retry` or a change of settings.
    async fn wait(&self, d: Duration, enabled: &mut watch::Receiver<bool>) {
        tokio::select! {
            _ = tokio::time::sleep(d) => {}
            _ = enabled.changed() => {}
            _ = self.0.wake.notified() => {}
        }
    }
}

/// Returns the handle and the future that keeps the connection, to be spawned by the caller.
pub fn start(
    config: Config,
    schema: Schema,
    enabled: bool,
    sink: Arc<dyn Sink>,
) -> (Handle, impl Future<Output = ()> + Send + 'static) {
    let (tx, _) = watch::channel(enabled);
    let report = Report {
        phase: if enabled {
            Phase::Checking
        } else {
            Phase::Disabled
        },
        detail: None,
        address: config.addr.clone(),
        schema: schema.info.clone(),
        frames: 0,
        unknown_fields: 0,
        decode_errors: 0,
        last_frame_at: None,
        since: now_ms(),
        recording: None,
        passphrase: false,
    };
    let handle = Handle(Arc::new(Shared {
        config,
        enabled: tx,
        wake: Notify::new(),
        restart: Notify::new(),
        schema: Mutex::new(Arc::new(schema)),
        passphrase: Mutex::new(None),
        addresses: Mutex::new(vec![]),
        client: Mutex::new(None),
        report: Mutex::new(report),
        recorder: Mutex::new(None),
        sink,
    }));
    let h = handle.clone();
    (handle, async move { run(h).await })
}

async fn run(h: Handle) {
    let cfg = h.0.config.clone();
    let mut enabled = h.0.enabled.subscribe();
    let mut retry = cfg.retry_min;
    loop {
        if !*enabled.borrow_and_update() {
            h.phase(Phase::Disabled, None);
            let _ = enabled.changed().await;
            retry = cfg.retry_min;
            continue;
        }
        h.phase(Phase::Checking, None);
        let list = h.addresses();
        let Some(addr) = first_listening(&list).await else {
            h.phase(
                Phase::Unavailable,
                Some(format!("nothing listens on {}", list.join(", "))),
            );
            h.wait(retry, &mut enabled).await;
            retry = (retry * 2).min(cfg.retry_max);
            continue;
        };
        h.update(|r| r.address = addr.clone());
        h.phase(Phase::Connecting, None);
        let pass = h.0.passphrase.lock().unwrap().clone();
        let client = match Client::new(&addr, h.schema(), pass.as_deref()) {
            Ok(c) => c,
            Err(e) => {
                h.phase(Phase::Error, Some(e));
                h.wait(cfg.retry_max, &mut enabled).await;
                continue;
            }
        };
        let mut stream = match client.stream().await {
            Ok(s) => s,
            Err(s) if is_auth_refusal(&s) => {
                h.phase(Phase::Locked, Some(locked_detail(pass.is_some())));
                h.wait(cfg.retry_max, &mut enabled).await;
                continue;
            }
            Err(s) => {
                // The port answers but does not offer this service: an older or newer game.
                let phase = if s.code() == Code::Unimplemented {
                    Phase::IncompatibleSchema
                } else {
                    Phase::Error
                };
                h.phase(phase, Some(format!("{}: {}", grpc_code(&s), s.message())));
                h.wait(cfg.retry_max, &mut enabled).await;
                continue;
            }
        };
        retry = cfg.retry_min;
        *h.0.client.lock().unwrap() = Some(client.clone());
        h.update(|r| {
            r.frames = 0;
            r.unknown_fields = 0;
            r.decode_errors = 0;
        });
        h.phase(Phase::Connected, None);
        let end = pump(&h, &client, &mut stream, &mut enabled).await;
        *h.0.client.lock().unwrap() = None;
        match end {
            End::Stopped => continue,
            End::Locked => {
                h.phase(Phase::Locked, Some(locked_detail(pass.is_some())));
                h.wait(cfg.retry_max, &mut enabled).await;
            }
            End::Incompatible(d) => {
                h.phase(Phase::IncompatibleSchema, Some(d));
                h.wait(cfg.retry_max, &mut enabled).await;
            }
            End::Closed(d) => {
                h.phase(Phase::Reconnecting, d);
                h.wait(RECONNECT_DELAY, &mut enabled).await;
            }
        }
    }
}

async fn first_listening(addresses: &[String]) -> Option<String> {
    for addr in addresses {
        if probe(addr, PROBE_TIMEOUT).await {
            return Some(addr.clone());
        }
    }
    None
}

/// Why a stream ended.
enum End {
    /// Switched off, or asked to restart.
    Stopped,
    Incompatible(String),
    /// The passphrase was replaced in the game while the stream was open.
    Locked,
    Closed(Option<String>),
}

fn locked_detail(sent: bool) -> String {
    if sent { "rejected" } else { "missing" }.into()
}

async fn pump(
    h: &Handle,
    client: &Client,
    stream: &mut tonic::Streaming<Vec<u8>>,
    enabled: &mut watch::Receiver<bool>,
) -> End {
    let cfg = &h.0.config;
    let mut batch: Vec<Value> = Vec::new();
    let mut tick = tokio::time::interval(cfg.batch);
    tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    let mut bad_in_a_row = 0u64;
    let mut ticks = 0u32;
    let flush = |batch: &mut Vec<Value>| {
        if !batch.is_empty() {
            let out = std::mem::take(batch);
            h.record(&out);
            h.0.sink.frames(out);
        }
    };
    let end = loop {
        tokio::select! {
            msg = stream.message() => match msg {
                Ok(Some(bytes)) => match client.schema.decode("TelemetryStreamResponse", &bytes) {
                    Ok((frame, unknown)) => {
                        bad_in_a_row = 0;
                        let at = now_ms();
                        let first = {
                            let mut r = h.0.report.lock().unwrap();
                            r.frames += 1;
                            r.unknown_fields += unknown as u64;
                            r.last_frame_at = Some(at);
                            r.frames == 1
                        };
                        batch.push(json!({ "at": at, "frame": frame }));
                        if first {
                            h.phase(Phase::Streaming, None);
                        }
                    }
                    Err(e) => {
                        bad_in_a_row += 1;
                        h.0.report.lock().unwrap().decode_errors += 1;
                        if bad_in_a_row >= cfg.max_decode_errors {
                            break End::Incompatible(format!("frames unreadable with this schema: {e}"));
                        }
                    }
                },
                Ok(None) => break End::Closed(Some("stream ended".into())),
                Err(s) if is_auth_refusal(&s) => break End::Locked,
                Err(s) => break End::Closed(Some(format!("{}: {}", grpc_code(&s), s.message()))),
            },
            _ = tick.tick() => {
                flush(&mut batch);
                ticks += 1;
                let r = h.report();
                if r.phase == Phase::Streaming && ticks.is_multiple_of(REPORT_EVERY) {
                    h.0.sink.report(&r);
                }
            }
            _ = enabled.changed() => {
                if !*enabled.borrow() {
                    break End::Stopped;
                }
            }
            _ = h.0.restart.notified() => break End::Stopped,
        }
    };
    flush(&mut batch);
    end
}
