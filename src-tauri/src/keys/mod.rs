//! Optional key sender for the actions the game's telemetry service does not offer, such as ATC calls and emotes.
//!
//! It is off by default, only sends the actions of a fixed list, only types while the game is in the foreground,
//! and limits how often it does.
mod actions;
mod bindings;
mod send;

use actions::{canonical_action, ActionDef, DEFAULTS};
use bindings::{load_actionmaps, parse_combo};
use serde::Serialize;
use std::collections::HashMap;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

const PRESS_GAP: Duration = Duration::from_millis(120);
const LOCATE_GAP: Duration = Duration::from_secs(3);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyPressOutcome {
    pub ok: bool,
    pub code: String,
    pub message: String,
}

impl KeyPressOutcome {
    #[cfg_attr(not(windows), allow(dead_code))]
    fn sent(message: &str) -> Self {
        KeyPressOutcome {
            ok: true,
            code: "ok".into(),
            message: message.into(),
        }
    }

    fn refused(code: &str, message: &str) -> Self {
        KeyPressOutcome {
            ok: false,
            code: code.into(),
            message: message.into(),
        }
    }

    fn disabled() -> Self {
        Self::refused("disabled", "Keybinds are off in the settings")
    }
}

#[derive(Default)]
pub struct KeySender {
    enabled: AtomicBool,
    last_press: Mutex<Option<Instant>>,
    last_locate: Mutex<Option<Instant>>,
    /// The player's rebinds, by action name. An empty value is an action they unbound.
    overrides: Mutex<HashMap<String, String>>,
}

/// Records a use, unless the previous one is more recent than `gap`.
fn take_turn(last: &Mutex<Option<Instant>>, gap: Duration) -> bool {
    let mut last = last.lock().unwrap();
    if last.is_some_and(|t| t.elapsed() < gap) {
        return false;
    }
    *last = Some(Instant::now());
    true
}

impl KeySender {
    pub fn configure(&self, enabled: bool, channel_dir: &str) {
        self.enabled.store(enabled, Ordering::Relaxed);
        if !channel_dir.is_empty() {
            *self.overrides.lock().unwrap() = load_actionmaps(Path::new(channel_dir));
        }
    }

    pub fn bindings(&self) -> HashMap<String, String> {
        let overrides = self.overrides.lock().unwrap();
        DEFAULTS
            .iter()
            .map(|def| {
                let key = overrides
                    .get(def.name)
                    .or_else(|| def.alt_xml.and_then(|alt| overrides.get(alt)))
                    .cloned()
                    .unwrap_or_else(|| def.default_key.to_string());
                (def.name.to_string(), key)
            })
            .collect()
    }

    fn binding(&self, def: &ActionDef) -> String {
        let overrides = self.overrides.lock().unwrap();
        let bound = |name: &str| overrides.get(name).filter(|k| !k.is_empty()).cloned();
        bound(def.name)
            .or_else(|| def.alt_xml.and_then(bound))
            .unwrap_or_else(|| def.default_key.to_string())
    }

    pub fn press(&self, action: &str, custom_keys: Option<&str>) -> KeyPressOutcome {
        if !self.enabled.load(Ordering::Relaxed) {
            return KeyPressOutcome::disabled();
        }
        let action = canonical_action(action);
        let Some(def) = DEFAULTS.iter().find(|a| a.name == action) else {
            return KeyPressOutcome::refused("not_allowed", "Action not allowed");
        };
        if !take_turn(&self.last_press, PRESS_GAP) {
            return KeyPressOutcome::refused("too_quick", "Too fast, try again");
        }
        let binding = custom_keys
            .filter(|k| !k.trim().is_empty())
            .map(str::to_string)
            .unwrap_or_else(|| self.binding(def));
        if binding.is_empty() {
            return match def.chat_cmd {
                Some(cmd) => send::chat_command(cmd, "Emote sent"),
                None => KeyPressOutcome::refused(
                    "unbound",
                    "No key is bound to this action in the game",
                ),
            };
        }
        match parse_combo(&binding) {
            Some(codes) => send::combo(&codes, def.hold_ms),
            None => KeyPressOutcome::refused("bad_key", "Unknown key"),
        }
    }

    pub fn send_showlocation(&self) -> KeyPressOutcome {
        if !self.enabled.load(Ordering::Relaxed) {
            return KeyPressOutcome::disabled();
        }
        if !take_turn(&self.last_locate, LOCATE_GAP) {
            return KeyPressOutcome::refused("too_quick", "Wait 3 seconds before sending again");
        }
        send::chat_command("/showlocation", "Position read")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn puts_modifiers_first_in_a_combo() {
        assert_eq!(parse_combo("lalt+n"), Some(vec![0x38, 0x31]));
        assert_eq!(parse_combo("ralt+r"), Some(vec![0x138, 0x13]));
        assert_eq!(parse_combo("f6+lalt"), Some(vec![0x38, 0x40]));
        assert_eq!(parse_combo("tab"), Some(vec![0x0F]));
        assert_eq!(parse_combo("unknown_key"), None);
    }

    #[test]
    fn knows_the_default_keys_and_the_old_action_names() {
        let bindings = KeySender::default().bindings();
        for (action, key) in [
            ("v_flightready", "ralt+r"),
            ("v_target_hail", "9"),
            ("v_toggle_docking_request", "ralt+n"),
            ("v_invoke_ping", "tab"),
            ("v_light_amplification_toggle", "ralt+l"),
            ("emote_wave", ""),
            ("v_toggle_mining_laser_type", ""),
        ] {
            assert_eq!(bindings.get(action).map(String::as_str), Some(key));
        }
        assert_eq!(canonical_action("v_doors_open_all"), "v_open_all_doors");
        assert_eq!(canonical_action("v_comms_hail"), "v_target_hail");
    }

    #[test]
    fn sends_nothing_when_disabled() {
        let outcome = KeySender::default().press("v_atc_request", None);
        assert!(!outcome.ok);
        assert_eq!(outcome.code, "disabled");
    }
}
