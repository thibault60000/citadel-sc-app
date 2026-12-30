#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs::File;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

/// `%LOCALAPPDATA%\citadelle.log` on Windows, `~/.local/share/citadelle.log` on Linux.
fn log_file() -> Option<PathBuf> {
    #[cfg(windows)]
    let base = std::env::var_os("LOCALAPPDATA").map(PathBuf::from);
    #[cfg(not(windows))]
    let base = std::env::var_os("XDG_DATA_HOME")
        .map(PathBuf::from)
        .or_else(|| {
            std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".local").join("share"))
        });
    base.map(|b| b.join("citadelle.log"))
}

fn open_log(path: &Path) -> Option<File> {
    let _ = std::fs::create_dir_all(path.parent()?);
    std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
        .ok()
}

fn log_start(path: &Path) {
    let Some(mut f) = open_log(path) else { return };
    let since = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let env = |k: &str| std::env::var(k).unwrap_or_default();
    let _ = writeln!(
        f,
        "--- start {} at {} · session {} · wayland {} · display {} · gdk {}",
        env!("CARGO_PKG_VERSION"),
        since,
        env("XDG_SESSION_TYPE"),
        env("WAYLAND_DISPLAY"),
        env("DISPLAY"),
        env("GDK_BACKEND"),
    );
}

fn main() {
    let log = log_file();
    linux_defaults();
    if let Some(path) = &log {
        log_start(path);
        stderr_to_log(path);
        let path = path.clone();
        std::panic::set_hook(Box::new(move |info| {
            if let Some(mut f) = open_log(&path) {
                let _ = writeln!(f, "panic: {info}");
            }
            eprintln!("{info}");
        }));
    }
    citadelle_lib::run()
}

/// Works around WebKitGTK and Wayland problems. Values set by the player win.
#[cfg(target_os = "linux")]
fn linux_defaults() {
    let unset = |k: &str| std::env::var_os(k).is_none();
    // With some drivers, WebKitGTK's DMA-BUF renderer shows a blank window or crashes at start.
    if unset("WEBKIT_DISABLE_DMABUF_RENDERER") {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
    // The game is an XWayland window under Wine, and the overlay and the hotkey only work over it from XWayland.
    // This also avoids a GTK protocol error at start on Wayland.
    if unset("GDK_BACKEND") && !unset("DISPLAY") {
        std::env::set_var("GDK_BACKEND", "x11");
    }
}

#[cfg(not(target_os = "linux"))]
fn linux_defaults() {}

/// Sends stderr to the log when there is no terminal, to keep what GTK and WebKit print before a crash.
#[cfg(target_os = "linux")]
fn stderr_to_log(path: &Path) {
    use std::os::fd::AsRawFd;
    if unsafe { libc::isatty(2) } == 1 {
        return;
    }
    if let Some(f) = open_log(path) {
        unsafe {
            libc::dup2(f.as_raw_fd(), 2);
        }
    }
}

#[cfg(not(target_os = "linux"))]
fn stderr_to_log(_: &Path) {}
