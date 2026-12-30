//! Window features Tauri does not offer. They do nothing outside Windows.
use tauri::{AppHandle, Manager, WebviewWindow};

/// Hides the overlay and the screens from recordings and streams.
pub fn hide_from_capture(app: &AppHandle, hide: bool) {
    for (label, win) in app.webview_windows() {
        if label == "overlay" || label.starts_with("display-") {
            platform::set_capture_hidden(&win, hide);
        }
    }
}

pub use platform::{lock_cursor, set_no_activate};

#[cfg(windows)]
mod platform {
    use super::*;
    use windows_sys::Win32::Foundation::RECT;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        ClipCursor, GetWindowLongPtrW, SetWindowDisplayAffinity, SetWindowLongPtrW, GWL_EXSTYLE,
        WDA_EXCLUDEFROMCAPTURE, WDA_NONE, WS_EX_NOACTIVATE,
    };

    pub fn set_capture_hidden(win: &WebviewWindow, hide: bool) {
        let affinity = if hide {
            WDA_EXCLUDEFROMCAPTURE
        } else {
            WDA_NONE
        };
        if let Ok(hwnd) = win.hwnd() {
            unsafe { SetWindowDisplayAffinity(hwnd.0 as _, affinity) };
        }
    }

    /// Keeps a click or a touch on the window from taking the focus away from the game.
    pub fn set_no_activate(win: &WebviewWindow, on: bool) {
        let Ok(hwnd) = win.hwnd() else { return };
        unsafe {
            let style = GetWindowLongPtrW(hwnd.0 as _, GWL_EXSTYLE);
            let next = if on {
                style | WS_EX_NOACTIVATE as isize
            } else {
                style & !(WS_EX_NOACTIVATE as isize)
            };
            if next != style {
                SetWindowLongPtrW(hwnd.0 as _, GWL_EXSTYLE, next);
            }
        }
    }

    /// Keeps the mouse on the primary monitor. Returns whether Windows accepted the change.
    pub fn lock_cursor(app: &AppHandle, locked: bool) -> bool {
        if !locked {
            return unsafe { ClipCursor(std::ptr::null()) != 0 };
        }
        let Some(monitor) = app.primary_monitor().ok().flatten() else {
            return false;
        };
        let (position, size) = (monitor.position(), monitor.size());
        let rect = RECT {
            left: position.x,
            top: position.y,
            right: position.x + size.width as i32,
            bottom: position.y + size.height as i32,
        };
        unsafe { ClipCursor(&rect) != 0 }
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;

    pub fn set_capture_hidden(_: &WebviewWindow, _: bool) {}

    pub fn set_no_activate(_: &WebviewWindow, _: bool) {}

    pub fn lock_cursor(_: &AppHandle, _: bool) -> bool {
        false
    }
}
