use super::texts::backup_of;
use super::{ci, is_channel, read_lossy};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

const TELEMETRY_KEY: &str = "server.game.telemetry.enabled";
/// Needed for actions since build 13273298.
const ACTIONS_KEY: &str = "server.game.telemetry.trigger.actions.enabled";
/// Adds the performance fields to the stream (`game.debug`).
const PERF_KEY: &str = "server.game.telemetry.debug.displayinfo";
const PORT_KEY: &str = "grpc.client.server.port";

#[derive(Serialize, Deserialize, Default, Debug, Clone, Copy, PartialEq)]
pub struct TelemetryCfg {
    pub enabled: bool,
    pub actions: bool,
    pub perf: bool,
}

pub(super) fn key_of(line: &str) -> String {
    line.split(|c: char| c == '=' || c.is_whitespace())
        .next()
        .unwrap_or("")
        .to_ascii_lowercase()
}

pub(super) fn is_language_line(line: &str) -> bool {
    matches!(key_of(line).as_str(), "g_language" | "g_languageaudio")
}

/// Value of a user.cfg key. When a key is repeated, the game uses the last one.
fn value_of<'a>(text: &'a str, key: &str) -> Option<&'a str> {
    text.lines()
        .rev()
        .find(|l| key_of(l) == key)
        .map(|l| l[key.len()..].trim_start_matches([' ', '=', '\t']).trim())
}

fn is_on(text: &str, key: &str) -> bool {
    value_of(text, key).is_some_and(|v| v == "1" || v.eq_ignore_ascii_case("true"))
}

fn with_telemetry(text: &str, want: TelemetryCfg) -> String {
    let keys = [TELEMETRY_KEY, ACTIONS_KEY, PERF_KEY];
    let mut lines: Vec<String> = text
        .lines()
        .filter(|l| !keys.contains(&key_of(l).as_str()))
        .map(String::from)
        .collect();
    while lines.last().is_some_and(|l| l.trim().is_empty()) {
        lines.pop();
    }
    if want.enabled {
        lines.push(format!("{TELEMETRY_KEY} = 1"));
        if want.actions {
            lines.push(format!("{ACTIONS_KEY} = 1"));
        }
        if want.perf {
            lines.push(format!("{PERF_KEY} = 1"));
        }
    }
    if lines.is_empty() {
        String::new()
    } else {
        lines.join("\r\n") + "\r\n"
    }
}

/// The telemetry lines of user.cfg, or `None` without a user.cfg.
pub fn telemetry_cfg(dir: &Path) -> Option<TelemetryCfg> {
    let text = read_lossy(&ci(dir, "user.cfg"))?;
    Some(TelemetryCfg {
        enabled: is_on(&text, TELEMETRY_KEY),
        actions: is_on(&text, ACTIONS_KEY),
        perf: is_on(&text, PERF_KEY),
    })
}

/// The port user.cfg asks for. Some builds follow it, LIVE 4.10 does not.
pub fn cfg_port(dir: &Path) -> Option<u16> {
    let text = read_lossy(&ci(dir, "user.cfg"))?;
    value_of(&text, PORT_KEY)?.parse().ok()
}

pub fn set_telemetry_cfg(dir: &Path, want: TelemetryCfg) -> Result<(), String> {
    if !is_channel(dir) {
        return Err("not-a-game-folder".into());
    }
    let cfg = ci(dir, "user.cfg");
    let backup = backup_of(&cfg);
    // The backup replaces user.cfg when the old contract help is removed, so it must keep this choice too.
    for path in [&cfg, &backup] {
        if !path.exists() && path != &cfg {
            continue;
        }
        let text = read_lossy(path).unwrap_or_default();
        let next = with_telemetry(&text, want);
        if next.is_empty() && !path.exists() {
            continue;
        }
        fs::write(path, next).map_err(|e| e.to_string())?;
    }
    Ok(())
}
