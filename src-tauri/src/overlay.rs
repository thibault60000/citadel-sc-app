//! Transparent window that stays on top of the game, which must run borderless.
//!
//! Folded, clicks go through it to the game. Unfolded by the hotkey, it takes the mouse and the keyboard, and gives
//! them back when folded again. It never touches the game's process.
use crate::native_window::set_no_activate;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, Monitor, PhysicalPosition, PhysicalSize, WebviewWindow};

#[derive(Default)]
pub struct Overlay {
    /// Whether the player wants the overlay at all.
    pub on: bool,
    /// Name of the monitor to cover. The primary one is used when it is unset or unplugged.
    pub monitor: Option<String>,
    pub expanded: bool,
    /// Window that had the focus before unfolding, usually the game.
    pub previous: isize,
    /// Whether clicks go through the window.
    pub click_through: bool,
}

pub type OverlayState = Mutex<Overlay>;

#[cfg(windows)]
fn foreground() -> isize {
    unsafe { windows_sys::Win32::UI::WindowsAndMessaging::GetForegroundWindow() as isize }
}

#[cfg(windows)]
fn give_focus(h: isize) {
    if h != 0 {
        unsafe {
            windows_sys::Win32::UI::WindowsAndMessaging::SetForegroundWindow(h as _);
        }
    }
}

#[cfg(windows)]
fn own(win: &WebviewWindow) -> isize {
    win.hwnd().map(|h| h.0 as isize).unwrap_or(0)
}

#[cfg(not(windows))]
fn foreground() -> isize {
    0
}

#[cfg(not(windows))]
fn give_focus(_: isize) {}

#[cfg(not(windows))]
fn own(_: &WebviewWindow) -> isize {
    0
}

/// GTK shrinks a window that is not resizable to the size of its content. On Linux the overlay therefore stays
/// resizable, and equal minimum and maximum sizes keep the player from stretching it.
#[cfg(target_os = "linux")]
fn lock_size(win: &WebviewWindow, w: u32, h: u32) {
    use tauri::{PhysicalUnit, PixelUnit, WindowSizeConstraints};
    let (w, h) = (
        PixelUnit::Physical(PhysicalUnit(w as i32)),
        PixelUnit::Physical(PhysicalUnit(h as i32)),
    );
    let _ = win.set_size_constraints(WindowSizeConstraints {
        min_width: Some(w),
        min_height: Some(h),
        max_width: Some(w),
        max_height: Some(h),
    });
}

#[cfg(not(target_os = "linux"))]
fn lock_size(_: &WebviewWindow, _: u32, _: u32) {}

fn target_monitor(app: &AppHandle, win: &WebviewWindow, monitor: Option<&str>) -> Option<Monitor> {
    monitor
        .and_then(|n| crate::display::find(app, n))
        .or(win.primary_monitor().ok().flatten())
        .or(win.current_monitor().ok().flatten())
}

fn place(app: &AppHandle, win: &WebviewWindow, monitor: Option<&str>) -> tauri::Result<()> {
    let Some(m) = target_monitor(app, win, monitor) else {
        return Ok(());
    };
    let (w, h) = (m.size().width.max(1), m.size().height.max(1));
    lock_size(win, w, h);
    win.set_size(PhysicalSize::new(w, h))?;
    win.set_position(PhysicalPosition::new(m.position().x, m.position().y))?;
    Ok(())
}

/// Shows the overlay folded or unfolded, or hides it when it is off.
pub fn apply(app: &AppHandle, expanded: bool) -> tauri::Result<()> {
    let Some(win) = app.get_webview_window("overlay") else {
        return Ok(());
    };
    let state = app.state::<OverlayState>();
    let mut s = state.lock().unwrap();
    if !s.on {
        s.expanded = false;
        win.hide()?;
        let _ = app.emit_to("overlay", "overlay-state", false);
        return Ok(());
    }
    if expanded && !s.expanded {
        let now = foreground();
        if now != own(&win) {
            s.previous = now;
        }
    }
    s.expanded = expanded;
    place(app, &win, s.monitor.as_deref())?;
    if expanded {
        win.show()?;
        if s.click_through {
            win.set_ignore_cursor_events(false)?;
            s.click_through = false;
        }
        set_no_activate(&win, false);
        win.set_focus()?;
    } else {
        set_no_activate(&win, true);
        win.show()?;
        // On Linux, tao panics if this is set on a window that is not shown yet.
        if !s.click_through && win.is_visible().unwrap_or(false) {
            win.set_ignore_cursor_events(true)?;
            s.click_through = true;
        }
        give_focus(s.previous);
    }
    win.set_always_on_top(true)?;
    let _ = app.emit_to("overlay", "overlay-state", expanded);
    Ok(())
}

pub fn enable(app: &AppHandle, on: bool, monitor: Option<String>) {
    {
        let state = app.state::<OverlayState>();
        let mut s = state.lock().unwrap();
        if s.on == on && s.monitor == monitor {
            return;
        }
        s.on = on;
        s.monitor = monitor;
    }
    let _ = apply(app, false);
}

/// Unfolds the overlay straight into its layout editor.
pub fn edit(app: &AppHandle) {
    if !app.state::<OverlayState>().lock().unwrap().on {
        return;
    }
    let _ = apply(app, true);
    let _ = app.emit_to("overlay", "screen-edit", ());
}

pub fn toggle(app: &AppHandle) {
    let expanded = app.state::<OverlayState>().lock().unwrap().expanded;
    let _ = apply(app, !expanded);
}

pub fn load(app: &AppHandle) {
    if cfg!(target_os = "linux") {
        return;
    }
    if let Some(win) = app.get_webview_window("overlay") {
        let _ = win.set_resizable(false);
    }
}
