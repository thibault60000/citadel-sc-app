use super::{channel, ci, is_channel, Channel};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

const CHANNELS: [&str; 5] = ["LIVE", "PTU", "EPTU", "TECH-PREVIEW", "HOTFIX"];

/// Usual install folders, inside a Windows drive or a Wine prefix's `drive_c`.
const RSI_DIRS: [&[&str]; 4] = [
    &["Program Files", "Roberts Space Industries"],
    &["Roberts Space Industries"],
    &["Games", "Roberts Space Industries"],
    &["Program Files (x86)", "Roberts Space Industries"],
];

pub fn detect() -> Vec<Channel> {
    let mut seen = HashSet::new();
    install_roots()
        .iter()
        .flat_map(|root| channels_under(root))
        .filter(|dir| seen.insert(dir.clone()))
        .map(|dir| channel(&dir))
        .collect()
}

/// The channels under a folder the player picked: a channel itself, the game's root, or the RSI folder.
pub fn channels_under(dir: &Path) -> Vec<PathBuf> {
    if is_channel(dir) {
        return vec![dir.to_path_buf()];
    }
    [dir.to_path_buf(), ci(dir, "StarCitizen")]
        .iter()
        .flat_map(|root| CHANNELS.iter().map(|c| ci(root, c)))
        .filter(|p| p.is_dir() && is_channel(p))
        .collect()
}

pub(super) fn rsi_roots(drive: &Path) -> Vec<PathBuf> {
    RSI_DIRS
        .iter()
        .map(|parts| parts.iter().fold(drive.to_path_buf(), |p, s| ci(&p, s)))
        .collect()
}

#[cfg(windows)]
fn install_roots() -> Vec<PathBuf> {
    local_drives().iter().flat_map(|d| rsi_roots(d)).collect()
}

#[cfg(not(windows))]
fn install_roots() -> Vec<PathBuf> {
    let home = std::env::var_os("HOME")
        .map(PathBuf::from)
        .unwrap_or_default();
    wine_prefixes(&home)
        .iter()
        .flat_map(|p| rsi_roots(&p.join("drive_c")))
        .collect()
}

/// Fixed disks only: a disconnected network drive or a disc reader can block a lookup for a minute.
#[cfg(windows)]
fn local_drives() -> Vec<PathBuf> {
    use windows_sys::Win32::Storage::FileSystem::{GetDriveTypeW, GetLogicalDrives};
    const DRIVE_FIXED: u32 = 3;
    let mask = unsafe { GetLogicalDrives() };
    (0..26u8)
        .filter(|i| mask & (1 << i) != 0)
        .map(|i| format!("{}:\\", (b'A' + i) as char))
        .filter(|d| {
            let wide: Vec<u16> = d.encode_utf16().chain(std::iter::once(0)).collect();
            unsafe { GetDriveTypeW(wide.as_ptr()) == DRIVE_FIXED }
        })
        .map(PathBuf::from)
        .collect()
}

/// Wine prefixes of a Linux home that may hold the launcher: LUG Helper and Lutris (`~/Games`), Heroic,
/// Steam's Proton, Bottles, and the default `~/.wine`.
#[cfg_attr(windows, allow(dead_code))]
pub(super) fn wine_prefixes(home: &Path) -> Vec<PathBuf> {
    let children = |dir: PathBuf| -> Vec<PathBuf> {
        fs::read_dir(dir)
            .map(|r| r.flatten().map(|e| e.path()).collect())
            .unwrap_or_default()
    };
    let mut out = vec![home.join(".wine")];
    for dir in [
        "Games",
        "Games/Heroic/Prefixes",
        "Games/Heroic/Prefixes/default",
    ] {
        out.extend(children(home.join(dir)));
    }
    for steam in [
        ".steam/steam",
        ".local/share/Steam",
        ".var/app/com.valvesoftware.Steam/data/Steam",
    ] {
        let games = children(home.join(steam).join("steamapps/compatdata"));
        out.extend(games.into_iter().map(|p| p.join("pfx")));
    }
    for bottles in [
        ".local/share/bottles/bottles",
        ".var/app/com.usebottles.bottles/data/bottles/bottles",
    ] {
        out.extend(children(home.join(bottles)));
    }
    out.retain(|p| p.join("drive_c").is_dir());
    out
}
