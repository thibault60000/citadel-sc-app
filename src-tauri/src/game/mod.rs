//! The game's folders on disk: install locations, Game.log, user.cfg and installed translations.
mod cfg;
mod install;
#[cfg(test)]
mod tests;
mod texts;

pub use cfg::{cfg_port, set_telemetry_cfg, telemetry_cfg, TelemetryCfg};
pub use install::{channels_under, detect};
pub use texts::{installed_texts, remove_old_help, repair_texts, Repaired};

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize)]
pub struct Channel {
    pub dir: String,
    pub name: String,
    pub has_log: bool,
    pub version: Option<String>,
}

fn read_lossy(path: &Path) -> Option<String> {
    fs::read(path)
        .ok()
        .map(|b| String::from_utf8_lossy(&b).into_owned())
}

/// Finds a child of `dir` whatever the case of its name, or returns `name` as written.
/// Under Wine the game does not care whether a folder is called `Data` or `data`, but Linux does.
pub fn ci(dir: &Path, name: &str) -> PathBuf {
    let exact = dir.join(name);
    if exact.exists() {
        return exact;
    }
    fs::read_dir(dir)
        .ok()
        .and_then(|entries| {
            entries
                .flatten()
                .find(|e| e.file_name().to_string_lossy().eq_ignore_ascii_case(name))
        })
        .map(|e| e.path())
        .unwrap_or(exact)
}

fn is_channel(dir: &Path) -> bool {
    ["Data.p4k", "Game.log", "Bin64"]
        .iter()
        .any(|name| ci(dir, name).exists())
}

pub fn channel(dir: &Path) -> Channel {
    Channel {
        dir: dir.to_string_lossy().into_owned(),
        name: dir
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default(),
        has_log: ci(dir, "Game.log").exists(),
        version: log_version(dir),
    }
}

/// Game version from the head of Game.log (`FileVersion: 5.0.202.35026`).
pub fn log_version(dir: &Path) -> Option<String> {
    const FIELD: &str = "FileVersion:";
    let head = log_head(dir, 256 * 1024)?;
    let version: String = head[head.find(FIELD)? + FIELD.len()..]
        .trim_start()
        .chars()
        .take_while(|c| c.is_ascii_digit() || *c == '.')
        .collect();
    (!version.is_empty()).then_some(version)
}

/// The first `max` bytes of Game.log, which can grow to hundreds of megabytes.
pub fn log_head(dir: &Path, max: usize) -> Option<String> {
    use std::io::Read;
    let mut head = vec![0u8; max];
    let n = fs::File::open(ci(dir, "Game.log"))
        .ok()?
        .read(&mut head)
        .ok()?;
    Some(String::from_utf8_lossy(&head[..n]).into_owned())
}
