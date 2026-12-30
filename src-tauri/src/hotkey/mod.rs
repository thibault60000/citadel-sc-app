//! The overlay's hotkey, registered with the system and also read from the keyboard state.
//!
//! A game in front can keep system hotkeys from firing: raw input with `RIDEV_NOHOTKEYS` on Windows, which Star
//! Citizen uses, or a keyboard grab under Wine. The keyboard state still shows which keys are down, so it is polled.
#[cfg(any(windows, target_os = "linux"))]
mod codes;
#[cfg(target_os = "linux")]
mod linux;
#[cfg(not(any(windows, target_os = "linux")))]
mod unsupported;
#[cfg(windows)]
mod windows;

#[cfg(target_os = "linux")]
use self::linux::Keyboard;
#[cfg(not(any(windows, target_os = "linux")))]
use self::unsupported::Keyboard;
#[cfg(windows)]
use self::windows::Keyboard;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

const DEFAULT: &str = "Alt+Shift+C";
const POLL: Duration = Duration::from_millis(15);
/// The system and the poll can both report the same press. Only the first within this time counts.
const SAME_PRESS_MS: u64 = 400;

static LAST_FIRED: AtomicU64 = AtomicU64::new(0);

#[derive(Default)]
pub struct Hotkey {
    registered: Mutex<Option<Shortcut>>,
    /// The shortcut the poll looks for.
    watched: Arc<Mutex<Option<Shortcut>>>,
}

impl Hotkey {
    pub fn is_active(&self) -> bool {
        self.registered.lock().unwrap().is_some()
    }

    pub fn set(&self, app: &AppHandle, accel: String) -> Result<String, String> {
        if !is_supported() {
            return Err("no-hotkeys".into());
        }
        let next: Shortcut = accel.parse().map_err(|_| "bad-hotkey".to_string())?;
        let mut current = self.registered.lock().unwrap();
        if *current == Some(next) {
            return Ok(accel);
        }
        let shortcuts = app.global_shortcut();
        let old = current.take();
        if let Some(old) = old {
            let _ = shortcuts.unregister(old);
        }
        let result = match shortcuts.register(next) {
            Ok(()) => {
                *current = Some(next);
                Ok(accel)
            }
            Err(e) => {
                // Taken by another program: go back to the previous one.
                *current = old.filter(|old| shortcuts.register(*old).is_ok());
                Err(e.to_string())
            }
        };
        self.watch(*current);
        let _ = app.emit_to("overlay", "hotkey-state", current.is_some());
        result
    }

    fn watch(&self, key: Option<Shortcut>) {
        if let Ok(mut watched) = self.watched.lock() {
            *watched = key;
        }
    }
}

/// Global hotkeys need an X11 display on Linux (XWayland counts). Without one their plugin stops the app.
pub fn is_supported() -> bool {
    !cfg!(target_os = "linux") || std::env::var_os("DISPLAY").is_some()
}

pub fn start(app: &AppHandle) {
    let hotkey = app.state::<Hotkey>();
    if let Ok(key) = DEFAULT.parse::<Shortcut>() {
        if app.global_shortcut().register(key).is_ok() {
            hotkey.watch(Some(key));
            *hotkey.registered.lock().unwrap() = Some(key);
        }
    }
    poll(app.clone(), hotkey.watched.clone());
}

pub fn fire(app: &AppHandle) {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let last = LAST_FIRED.load(Ordering::Relaxed);
    if now.saturating_sub(last) < SAME_PRESS_MS
        || LAST_FIRED
            .compare_exchange(last, now, Ordering::Relaxed, Ordering::Relaxed)
            .is_err()
    {
        return;
    }
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || crate::overlay::toggle(&handle));
}

fn poll(app: AppHandle, watched: Arc<Mutex<Option<Shortcut>>>) {
    let _ = std::thread::Builder::new()
        .name("hotkey-poll".into())
        .spawn(move || {
            let Some(keyboard) = Keyboard::open() else {
                return;
            };
            let mut was_down = false;
            loop {
                std::thread::sleep(POLL);
                let key = watched.lock().ok().and_then(|w| *w);
                let down = key.is_some_and(|k| keyboard.pressed(&k));
                if down && !was_down {
                    fire(&app);
                }
                was_down = down;
            }
        });
}
