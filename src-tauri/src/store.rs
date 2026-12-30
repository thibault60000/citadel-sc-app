//! Settings (config folder) and game data kept for offline launches (cache folder).
//!
//! They are files because the webview's own storage writes to disk minutes late when it holds megabytes, which lost
//! settings on shutdown.
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

/// Keys used by the pages, and their files.
const KEPT: [(&str, &str); 1] = [("cit.settings", "settings.json")];

fn kept_file(app: &AppHandle, key: &str) -> Option<PathBuf> {
    let name = KEPT.iter().find(|(k, _)| *k == key)?.1;
    app.path().app_config_dir().ok().map(|d| d.join(name))
}

/// Only accepts names that cannot leave the cache folder.
fn cache_file(app: &AppHandle, name: &str) -> Option<PathBuf> {
    let safe = !name.is_empty()
        && name.len() <= 64
        && !name.contains("..")
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-');
    if !safe {
        return None;
    }
    app.path()
        .app_cache_dir()
        .ok()
        .map(|d| d.join(format!("{name}.json")))
}

/// Writes to a temporary file first, so a crash never leaves half a file.
pub fn write_whole(path: &Path, text: &str) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, text).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}

pub fn read_all(app: &AppHandle) -> HashMap<String, String> {
    KEPT.iter()
        .filter_map(|(key, _)| {
            Some((
                key.to_string(),
                fs::read_to_string(kept_file(app, key)?).ok()?,
            ))
        })
        .collect()
}

pub fn write(app: &AppHandle, key: &str, value: &str) -> Result<(), String> {
    let path = kept_file(app, key).ok_or("unknown key")?;
    write_whole(&path, value)
}

/// Deletes the files of features removed in 1.0.
pub fn forget_old(app: &AppHandle) {
    if let Ok(d) = app.path().app_config_dir() {
        let _ = fs::remove_file(d.join("tracked.json"));
        let _ = fs::remove_file(d.join("relay.json"));
    }
    if let Ok(d) = app.path().app_data_dir() {
        let _ = fs::remove_file(d.join("journal.json"));
    }
}

pub fn cache_read(app: &AppHandle, name: &str) -> Option<String> {
    fs::read_to_string(cache_file(app, name)?).ok()
}

pub fn cache_write(app: &AppHandle, name: &str, value: &str) -> Result<(), String> {
    let path = cache_file(app, name).ok_or("bad name")?;
    write_whole(&path, value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_is_replaced_whole() {
        let dir = std::env::temp_dir().join(format!("citadelle-store-{}", std::process::id()));
        let path = dir.join("settings.json");
        write_whole(&path, "{\"lang\":\"fr\"}").unwrap();
        write_whole(&path, "{\"lang\":\"de\"}").unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "{\"lang\":\"de\"}");
        assert!(!path.with_extension("tmp").exists());
        fs::remove_dir_all(&dir).unwrap();
    }
}
