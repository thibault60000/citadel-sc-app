//! The cockpit on a phone, a tablet or another PC of the local network.
//!
//! The game only answers this computer, so the app serves its own pages, with telemetry frames as Server-Sent
//! Events. Nothing listens until a device is paired. A device pairs with a one-time code, then holds its own key,
//! which the player can revoke.
mod network;
mod pairing;
mod server;

use crate::store;
use citadel_telemetry::supervisor::now_ms;
use pairing::{same_secret, Pairing, CODE_MS};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tokio::net::TcpListener;
use tokio::sync::{broadcast, oneshot};

const DEFAULT_PORT: u16 = 2946;
const FILE: &str = "phones.json";
const MAX_DEVICES: usize = 8;
const OBS_NAME: &str = "OBS";

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Device {
    id: String,
    name: String,
    key: String,
    #[serde(default)]
    seen: u64,
    #[serde(default)]
    layout: Value,
    /// Space available in portrait and in landscape.
    #[serde(default)]
    tall: Option<Room>,
    #[serde(default)]
    wide: Option<Room>,
    /// Browser sources of a streaming program: they only read.
    #[serde(default)]
    obs: bool,
}

/// In CSS pixels.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Room {
    w: u32,
    h: u32,
}

#[derive(Debug, Clone, Serialize)]
pub struct Pages {
    id: String,
    layout: Value,
    tall: Option<Room>,
    wide: Option<Room>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
struct Cfg {
    enabled: bool,
    port: u16,
    /// Whether devices may send actions to the ship.
    commands: bool,
    devices: Vec<Device>,
}

impl Default for Cfg {
    fn default() -> Self {
        Cfg {
            enabled: false,
            port: DEFAULT_PORT,
            commands: false,
            devices: vec![],
        }
    }
}

#[derive(Debug, Clone, Serialize)]
struct DeviceInfo {
    id: String,
    name: String,
    seen: u64,
    connected: bool,
    obs: bool,
}

#[derive(Debug, Clone, Serialize)]
struct Address {
    ip: String,
    /// SVG of the pairing link, while a code is waiting.
    qr: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Status {
    enabled: bool,
    running: bool,
    port: u16,
    commands: bool,
    devices: Vec<DeviceInfo>,
    addresses: Vec<Address>,
    code: Option<String>,
    until: Option<u64>,
    error: Option<String>,
}

/// Broadcasts events (name and JSON) to the connected devices.
pub struct Hub(broadcast::Sender<(&'static str, String)>);

impl Hub {
    pub fn new() -> Arc<Hub> {
        Arc::new(Hub(broadcast::channel(256).0))
    }

    pub fn publish<T: Serialize>(&self, name: &'static str, value: &T) {
        if self.0.receiver_count() > 0 {
            if let Ok(text) = serde_json::to_string(value) {
                let _ = self.0.send((name, text));
            }
        }
    }
}

pub struct Phones {
    hub: Arc<Hub>,
    cfg: Mutex<Cfg>,
    pairing: Mutex<Option<Pairing>>,
    stop: Mutex<Option<oneshot::Sender<()>>>,
    /// Open streams per device id.
    live: Mutex<HashMap<String, usize>>,
    error: Mutex<Option<String>>,
    file: Option<PathBuf>,
    /// Serializes changes, so two clicks never bind the port twice.
    turn: tokio::sync::Mutex<()>,
}

fn clean_name(raw: &str) -> String {
    let s: String = raw.chars().filter(|c| !c.is_control()).take(40).collect();
    match s.trim() {
        "" => "?".into(),
        s => s.into(),
    }
}

fn qr_svg(text: &str) -> Option<String> {
    use qrcode::render::svg::Color;
    let code = qrcode::QrCode::new(text.as_bytes()).ok()?;
    Some(
        code.render::<Color>()
            .min_dimensions(240, 240)
            .dark_color(Color("#060a0f"))
            .light_color(Color("#ffffff"))
            .build(),
    )
}

impl Phones {
    pub fn load(app: &AppHandle, hub: Arc<Hub>) -> Phones {
        let file = app.path().app_config_dir().ok().map(|d| d.join(FILE));
        let mut cfg = file
            .as_ref()
            .and_then(|f| std::fs::read_to_string(f).ok())
            .and_then(|t| serde_json::from_str::<Cfg>(&t).ok())
            .unwrap_or_default();
        cfg.devices
            .retain(|d| !d.id.is_empty() && d.key.len() >= 32);
        cfg.enabled &= !cfg.devices.is_empty();
        Phones {
            hub,
            cfg: Mutex::new(cfg),
            pairing: Mutex::default(),
            stop: Mutex::default(),
            live: Mutex::default(),
            error: Mutex::default(),
            file,
            turn: tokio::sync::Mutex::default(),
        }
    }

    fn enabled(&self) -> bool {
        self.cfg.lock().unwrap().enabled
    }

    fn running(&self) -> bool {
        self.stop.lock().unwrap().is_some()
    }

    fn save(&self) {
        let text = serde_json::to_string_pretty(&*self.cfg.lock().unwrap());
        if let (Some(f), Ok(t)) = (&self.file, text) {
            if let Err(e) = store::write_whole(f, &t) {
                eprintln!("citadel: phones not saved: {e}");
            }
        }
    }

    pub fn status(&self) -> Status {
        let cfg = self.cfg.lock().unwrap().clone();
        let live = self.live.lock().unwrap().clone();
        let running = self.running();
        let pairing = self.pairing.lock().unwrap().clone();
        let pairing = pairing.filter(|p| running && now_ms() <= p.until);
        let addresses = network::lan_ips()
            .into_iter()
            .map(|ip| Address {
                // The browser never sends what follows the #, so the code stays out of the request.
                qr: pairing
                    .as_ref()
                    .and_then(|p| qr_svg(&format!("http://{ip}:{}/#p={}", cfg.port, p.code))),
                ip,
            })
            .collect();
        Status {
            enabled: cfg.enabled,
            running,
            port: cfg.port,
            commands: cfg.commands,
            devices: cfg
                .devices
                .into_iter()
                .map(|d| DeviceInfo {
                    connected: live.get(&d.id).is_some_and(|n| *n > 0),
                    id: d.id,
                    name: d.name,
                    seen: d.seen,
                    obs: d.obs,
                })
                .collect(),
            addresses,
            until: pairing.as_ref().map(|p| p.until),
            code: pairing.map(|p| p.code),
            error: self.error.lock().unwrap().clone(),
        }
    }

    /// Makes the devices read their settings again. Revoked ones disconnect.
    pub fn poke(&self) {
        self.hub.publish("hello", &true);
    }

    fn changed(&self, app: &AppHandle) -> Status {
        let s = self.status();
        let _ = app.emit_to("main", "phones", &s);
        self.poke();
        s
    }

    /// Starts the server again at launch if the player left it on.
    pub async fn resume(app: &AppHandle) {
        let me = app.state::<Phones>();
        let _turn = me.turn.lock().await;
        if me.enabled() && !me.running() {
            me.start(app).await;
            me.changed(app);
        }
    }

    pub async fn set(app: &AppHandle, enabled: bool, port: u16, commands: bool) -> Status {
        let me = app.state::<Phones>();
        let _turn = me.turn.lock().await;
        let moved = {
            let mut cfg = me.cfg.lock().unwrap();
            let port = port.max(1024);
            let moved = cfg.port != port;
            cfg.enabled = enabled && !cfg.devices.is_empty();
            cfg.port = port;
            cfg.commands = commands;
            moved
        };
        me.save();
        if moved || !me.enabled() {
            *me.pairing.lock().unwrap() = None;
            me.halt();
        }
        if me.enabled() && !me.running() {
            me.start(app).await;
        }
        me.changed(app)
    }

    /// Creates a code for one more device, and starts the server if it was off.
    pub async fn pair(app: &AppHandle) -> Result<Status, String> {
        let me = app.state::<Phones>();
        let _turn = me.turn.lock().await;
        if me
            .cfg
            .lock()
            .unwrap()
            .devices
            .iter()
            .filter(|d| !d.obs)
            .count()
            >= MAX_DEVICES
        {
            return Err("FULL".into());
        }
        let until = now_ms() + CODE_MS;
        *me.pairing.lock().unwrap() = Some(Pairing::new(until)?);
        if !me.running() {
            me.start(app).await;
        }
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_millis(CODE_MS + 500)).await;
            let me = app.state::<Phones>();
            let mine = me
                .pairing
                .lock()
                .unwrap()
                .as_ref()
                .is_some_and(|p| p.until == until);
            if mine {
                Self::pair_stop(&app).await;
            }
        });
        Ok(me.status())
    }

    /// The address of the browser sources, `http://127.0.0.1:<port>/#k=<key>`. Starts the server if it was off.
    pub async fn obs_link(app: &AppHandle) -> Result<String, String> {
        let me = app.state::<Phones>();
        let _turn = me.turn.lock().await;
        let known = {
            let cfg = me.cfg.lock().unwrap();
            cfg.devices
                .iter()
                .find(|d| d.obs)
                .map(|d| format!("{}.{}", d.id, d.key))
        };
        let key = match known {
            Some(key) => key,
            None => {
                let (id, key) = (pairing::random::<6>()?, pairing::random::<24>()?);
                let d = Device {
                    id: pairing::hex(&id),
                    name: OBS_NAME.into(),
                    key: pairing::hex(&key),
                    seen: 0,
                    layout: Value::Null,
                    tall: None,
                    wide: None,
                    obs: true,
                };
                let key = format!("{}.{}", d.id, d.key);
                me.cfg.lock().unwrap().devices.push(d);
                key
            }
        };
        let port = {
            let mut cfg = me.cfg.lock().unwrap();
            cfg.enabled = true;
            cfg.port
        };
        me.save();
        if !me.running() {
            me.start(app).await;
        }
        let error = me.changed(app).error;
        match error {
            Some(e) => Err(e),
            None => Ok(format!("http://127.0.0.1:{port}/#k={key}")),
        }
    }

    pub async fn pair_stop(app: &AppHandle) -> Status {
        let me = app.state::<Phones>();
        let _turn = me.turn.lock().await;
        *me.pairing.lock().unwrap() = None;
        if !me.enabled() {
            me.halt();
        }
        me.changed(app)
    }

    pub fn rename(app: &AppHandle, id: &str, name: &str) -> Status {
        let me = app.state::<Phones>();
        me.edit(id, |d| d.name = clean_name(name));
        me.changed(app)
    }

    pub async fn remove(app: &AppHandle, id: &str) -> Status {
        let me = app.state::<Phones>();
        let _turn = me.turn.lock().await;
        {
            let mut cfg = me.cfg.lock().unwrap();
            cfg.devices.retain(|d| d.id != id);
            cfg.enabled &= !cfg.devices.is_empty();
        }
        me.save();
        if !me.enabled() && me.pairing.lock().unwrap().is_none() {
            me.halt();
        }
        me.changed(app)
    }

    pub fn pages(&self, id: &str) -> Option<Pages> {
        let cfg = self.cfg.lock().unwrap();
        cfg.devices.iter().find(|d| d.id == id).map(|d| Pages {
            id: d.id.clone(),
            layout: d.layout.clone(),
            tall: d.tall,
            wide: d.wide,
        })
    }

    pub fn put_pages(&self, id: &str, layout: Value) {
        self.edit(id, |d| d.layout = layout);
        self.poke();
    }

    fn edit(&self, id: &str, f: impl FnOnce(&mut Device)) {
        let mut cfg = self.cfg.lock().unwrap();
        if let Some(d) = cfg.devices.iter_mut().find(|d| d.id == id) {
            f(d);
        }
        // `save` takes the lock again.
        drop(cfg);
        self.save();
    }

    fn emit_pages(&self, app: &AppHandle, id: &str) {
        if let Some(p) = self.pages(id) {
            let _ = app.emit_to("main", "phone-pages", p);
        }
    }

    fn halt(&self) {
        if let Some(stop) = self.stop.lock().unwrap().take() {
            let _ = stop.send(());
        }
        // Wakes the open streams, which end once the server is off.
        self.poke();
    }

    async fn start(&self, app: &AppHandle) {
        let port = self.cfg.lock().unwrap().port;
        // A server that was just stopped can hold the port for a moment longer.
        let mut bound = TcpListener::bind(("0.0.0.0", port)).await;
        for _ in 0..5 {
            if bound.is_ok() {
                break;
            }
            tokio::time::sleep(Duration::from_millis(120)).await;
            bound = TcpListener::bind(("0.0.0.0", port)).await;
        }
        let listener = match bound {
            Ok(l) => l,
            Err(e) => {
                *self.error.lock().unwrap() = Some(e.to_string());
                return;
            }
        };
        *self.error.lock().unwrap() = None;
        let (stop, stopped) = oneshot::channel::<()>();
        *self.stop.lock().unwrap() = Some(stop);
        tauri::async_runtime::spawn(server::serve(app.clone(), listener, stopped));
    }

    /// Finds a device by its key, `id.secret`.
    fn device(&self, raw: &str) -> Option<Device> {
        let (id, key) = raw.split_once('.')?;
        let cfg = self.cfg.lock().unwrap();
        cfg.devices
            .iter()
            .find(|d| d.id == id && same_secret(&d.key, key))
            .cloned()
    }

    fn served(&self, id: &str) -> bool {
        self.running() && self.cfg.lock().unwrap().devices.iter().any(|d| d.id == id)
    }

    fn count_stream(app: &AppHandle, id: &str, opened: bool) {
        let me = app.state::<Phones>();
        {
            let mut live = me.live.lock().unwrap();
            let n = live.entry(id.to_string()).or_default();
            *n = if opened { *n + 1 } else { n.saturating_sub(1) };
        }
        me.edit(id, |d| d.seen = now_ms());
        let _ = app.emit_to("main", "phones", me.status());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_empty_file_starts_with_the_server_off() {
        let c: Cfg = serde_json::from_str("{}").unwrap();
        assert!(!c.enabled && !c.commands && c.devices.is_empty());
        assert_eq!(c.port, DEFAULT_PORT);
    }
}
