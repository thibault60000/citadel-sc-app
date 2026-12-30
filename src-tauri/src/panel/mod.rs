//! USB panel inside the PC case (Thermalright Trofeo Vision), offered like a monitor.
//!
//! The system does not see it as a monitor. Its screen is drawn in a window kept off every monitor, and the pictures
//! of that window are sent over USB. Windows only, because the pictures come from WebView2.
#[cfg(windows)]
mod live;
#[cfg(windows)]
mod shots;
#[cfg(windows)]
mod usb;
#[cfg(any(windows, test))]
mod wire;

use serde::Serialize;

/// Stored in the settings as the monitor's name.
pub const NAME: &str = "Trofeo Vision (USB)";

pub fn is_panel(monitor: Option<&str>) -> bool {
    cfg!(windows) && monitor == Some(NAME)
}

#[derive(Clone, Default, Serialize)]
pub struct Status {
    /// `absent`, `busy`, `ready`, `live` or `error`.
    pub state: String,
    pub detail: String,
    pub w: u32,
    pub h: u32,
    pub turned: bool,
    pub fps: u32,
}

#[cfg(windows)]
pub use self::live::{close, closed, edit, edited, open, probe, status, Panel};

#[cfg(not(windows))]
mod unsupported {
    use super::Status;
    use tauri::AppHandle;

    #[derive(Default)]
    pub struct Panel {}

    pub async fn probe(_: &AppHandle) -> Option<Status> {
        None
    }
    pub fn status(_: &AppHandle) -> Status {
        Status {
            state: "absent".into(),
            ..Status::default()
        }
    }
    pub async fn open(_: &AppHandle, _: &str) -> Result<(), String> {
        Err("windows-only".into())
    }
    pub fn close(_: &AppHandle, _: &str) {}
    pub fn edit(_: &AppHandle, _: &str) -> bool {
        false
    }
    pub fn closed(_: &AppHandle) -> bool {
        false
    }
    pub fn edited(_: &AppHandle, _: &str) {}
}
#[cfg(not(windows))]
pub use self::unsupported::{close, closed, edit, edited, open, probe, status, Panel};
