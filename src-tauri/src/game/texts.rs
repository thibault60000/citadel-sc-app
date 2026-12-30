//! Text files installed over the game's own. Versions before 1.0 shipped a "contract help" that rewrote the
//! game's `global.ini`; it is undone here.
use super::cfg::is_language_line;
use super::{ci, detect, is_channel, read_lossy};
use serde::Serialize;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

pub(super) const BACKUP: &str = "citadelle-backup";
/// Written by the contract help next to the `global.ini` it installed.
pub(super) const MARKER: &str = "citadelle.json";

#[derive(Serialize, Debug, Default, PartialEq)]
pub struct Repaired {
    /// Language folders whose `global.ini` was set aside.
    pub folders: Vec<String>,
    /// Whether the language lines were taken out of user.cfg.
    pub cfg: bool,
}

pub(super) fn localization(dir: &Path) -> PathBuf {
    ci(&ci(dir, "data"), "Localization")
}

pub(super) fn backup_of(path: &Path) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(format!(".{BACKUP}"));
    path.with_file_name(name)
}

/// The installed `global.ini` files, one per language folder.
pub fn installed_texts(dir: &Path) -> Vec<String> {
    let Ok(folders) = fs::read_dir(localization(dir)) else {
        return vec![];
    };
    folders
        .flatten()
        .filter_map(|e| read_lossy(&ci(&e.path(), "global.ini")))
        .collect()
}

pub(super) fn pack_info(dir: &Path) -> Option<Value> {
    let entries = fs::read_dir(localization(dir)).ok()?;
    entries.flatten().find_map(|e| {
        let text = read_lossy(&e.path().join(MARKER))?;
        let mut info: Value = serde_json::from_str(&text).unwrap_or(json!({}));
        info["folder"] = json!(e.file_name().to_string_lossy());
        Some(info)
    })
}

/// Undoes the contract help: the player's own files come back, or ours are deleted.
pub(super) fn remove_help(dir: &Path) -> Result<(), String> {
    let Some(info) = pack_info(dir) else {
        return Ok(());
    };
    let folder = ci(
        &localization(dir),
        info["folder"].as_str().unwrap_or_default(),
    );
    let texts = ci(&folder, "global.ini");
    let saved_texts = backup_of(&texts);
    if saved_texts.exists() {
        fs::rename(&saved_texts, &texts).map_err(|e| e.to_string())?;
    } else if texts.exists() {
        fs::remove_file(&texts).map_err(|e| e.to_string())?;
    }
    let _ = fs::remove_file(folder.join(MARKER));
    let _ = fs::remove_dir(&folder);
    remove_empty_data(dir);

    let cfg = ci(dir, "user.cfg");
    let saved_cfg = backup_of(&cfg);
    if saved_cfg.exists() {
        fs::rename(&saved_cfg, &cfg).map_err(|e| e.to_string())?;
    } else if info["cfg_created"].as_bool().unwrap_or(false) {
        // The player's telemetry lines may have been added to this file since.
        let text = read_lossy(&cfg).unwrap_or_default();
        let kept: Vec<&str> = text
            .lines()
            .filter(|l| !is_language_line(l) && !l.trim().is_empty())
            .collect();
        if kept.is_empty() {
            let _ = fs::remove_file(&cfg);
        } else {
            fs::write(&cfg, kept.join("\r\n") + "\r\n").map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// `remove_dir` fails on a folder that still holds something, which is what we want here.
fn remove_empty_data(dir: &Path) {
    let _ = fs::remove_dir(localization(dir));
    let _ = fs::remove_dir(ci(dir, "data"));
}

/// Puts the game back on the texts it carries in Data.p4k.
///
/// A leftover `global.ini` overrides them, and once a patch adds missions their raw keys show up in game.
/// Files are moved to the channel's backup folder, never deleted.
pub fn repair_texts(dir: &Path) -> Result<Repaired, String> {
    if !is_channel(dir) {
        return Err("not-a-game-folder".into());
    }
    remove_help(dir)?;
    let mut folders = vec![];
    if let Ok(entries) = fs::read_dir(localization(dir)) {
        for entry in entries.flatten().filter(|e| e.path().is_dir()) {
            let name = entry.file_name().to_string_lossy().into_owned();
            let backup = dir.join(BACKUP).join("Localization").join(&name);
            if set_texts_aside(&entry.path(), &backup)? {
                folders.push(name);
                let _ = fs::remove_dir(entry.path());
            }
        }
    }
    remove_empty_data(dir);
    let cfg = drop_language_lines(&ci(dir, "user.cfg"))?;
    Ok(Repaired { folders, cfg })
}

fn set_texts_aside(folder: &Path, backup: &Path) -> Result<bool, String> {
    let mut moved = false;
    for file in fs::read_dir(folder).into_iter().flatten().flatten() {
        let name = file.file_name().to_string_lossy().to_ascii_lowercase();
        if name != "global.ini" && !name.starts_with("global.ini.") {
            continue;
        }
        fs::create_dir_all(backup).map_err(|e| e.to_string())?;
        let from = file.path();
        let to = backup.join(file.file_name());
        let _ = fs::remove_file(&to);
        fs::rename(&from, &to)
            .or_else(|_| fs::copy(&from, &to).and_then(|_| fs::remove_file(&from)))
            .map_err(|e| e.to_string())?;
        moved = true;
    }
    Ok(moved)
}

fn drop_language_lines(cfg: &Path) -> Result<bool, String> {
    let Some(text) = read_lossy(cfg) else {
        return Ok(false);
    };
    if !text.lines().any(is_language_line) {
        return Ok(false);
    }
    let kept: Vec<&str> = text.lines().filter(|l| !is_language_line(l)).collect();
    if kept.iter().all(|l| l.trim().is_empty()) {
        fs::remove_file(cfg).map_err(|e| e.to_string())?;
    } else {
        fs::write(cfg, kept.join("\r\n") + "\r\n").map_err(|e| e.to_string())?;
    }
    Ok(true)
}

/// Removes the contract help from every install found. Failures are logged, never fatal.
pub fn remove_old_help() {
    for c in detect() {
        if let Err(e) = remove_help(Path::new(&c.dir)) {
            eprintln!("citadelle: contract help left in {}: {e}", c.dir);
        }
    }
}
