//! Screens besides the overlay, such as a touch strip or a second monitor: one window each.
use crate::native_window::set_no_activate;
use crate::panel;
use serde::Serialize;
use std::time::Duration;
use tauri::{
    AppHandle, Emitter, LogicalSize, Manager, Monitor, PhysicalPosition, WebviewUrl,
    WebviewWindowBuilder,
};

const IDENTIFY_TIME: Duration = Duration::from_secs(3);

#[derive(Serialize)]
pub struct Screen {
    /// Number shown on the monitor by `identify`.
    n: usize,
    name: String,
    /// Size in CSS pixels.
    w: f64,
    h: f64,
    primary: bool,
    /// A USB panel, which the system does not see as a monitor.
    usb: bool,
}

/// Ids come from the settings, and window labels only accept some characters.
fn label(id: &str) -> Option<String> {
    let ok = !id.is_empty()
        && id.len() <= 24
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit());
    ok.then(|| format!("display-{id}"))
}

/// Some systems give monitors no name. Their size and position identify them instead.
pub fn name_of(m: &Monitor) -> String {
    m.name()
        .cloned()
        .filter(|n| !n.trim().is_empty())
        .unwrap_or_else(|| {
            format!(
                "{}×{} @ {},{}",
                m.size().width,
                m.size().height,
                m.position().x,
                m.position().y
            )
        })
}

pub async fn monitors(app: &AppHandle) -> Vec<Screen> {
    let primary = app.primary_monitor().ok().flatten().map(|m| name_of(&m));
    let mut all: Vec<Screen> = app
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .enumerate()
        .map(|(i, m)| {
            let k = m.scale_factor();
            let name = name_of(m);
            Screen {
                n: i + 1,
                primary: primary.as_deref() == Some(name.as_str()),
                w: (m.size().width as f64 / k).round(),
                h: (m.size().height as f64 / k).round(),
                name,
                usb: false,
            }
        })
        .collect();
    if let Some(p) = panel::probe(app).await {
        all.push(Screen {
            n: all.len() + 1,
            name: panel::NAME.into(),
            w: p.w as f64,
            h: p.h as f64,
            primary: false,
            usb: true,
        });
    }
    all
}

pub fn find(app: &AppHandle, name: &str) -> Option<Monitor> {
    app.available_monitors()
        .ok()?
        .into_iter()
        .find(|m| name_of(m) == name)
}

/// Must stay async: on Windows, creating a window from a blocking command deadlocks.
pub async fn open(
    app: AppHandle,
    id: String,
    monitor: Option<String>,
    w: f64,
    h: f64,
) -> Result<(), String> {
    let label = label(&id).ok_or("bad id")?;
    if panel::is_panel(monitor.as_deref()) {
        panel::open(&app, &id).await?;
        if let Some(w) = app.get_webview_window(&label) {
            let _ = w.destroy();
        }
        return Ok(());
    }
    panel::close(&app, &id);
    let win = match app.get_webview_window(&label) {
        Some(w) => w,
        None => WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("index.html".into()))
            .title("Citadelle")
            .inner_size(1280.0, 720.0)
            .decorations(false)
            .visible(false)
            .build()
            .map_err(|e| e.to_string())?,
    };
    match monitor.as_deref().and_then(|n| find(&app, n)) {
        Some(m) => {
            let _ = win.set_fullscreen(false);
            let _ = win.set_decorations(false);
            let _ = win.set_resizable(false);
            let _ = win.set_position(*m.position());
            let _ = win.set_size(*m.size());
            set_no_activate(&win, true);
        }
        None => {
            set_no_activate(&win, false);
            let _ = win.set_fullscreen(false);
            let _ = win.set_always_on_top(false);
            let _ = win.set_decorations(true);
            let _ = win.set_resizable(true);
            let _ = win.set_size(free_window_size(&app, w, h));
            let _ = win.center();
        }
    }
    let _ = win.unminimize();
    win.show().map_err(|e| e.to_string())
}

/// The requested size, scaled down with the same proportions to fit in the primary monitor.
fn free_window_size(app: &AppHandle, w: f64, h: f64) -> LogicalSize<f64> {
    let w = w.clamp(320.0, 7680.0);
    let h = h.clamp(240.0, 7680.0);
    let Ok(Some(monitor)) = app.primary_monitor() else {
        return LogicalSize::new(w.min(1600.0), h.min(900.0));
    };
    let k = monitor.scale_factor();
    let max_w = (monitor.size().width as f64 / k) * 0.9;
    let max_h = (monitor.size().height as f64 / k) * 0.86;
    let ratio = (max_w / w).min(max_h / h).min(1.0);
    LogicalSize::new(
        (w * ratio).max(320.0).round(),
        (h * ratio).max(240.0).round(),
    )
}

pub fn close(app: &AppHandle, id: &str) {
    panel::close(app, id);
    if let Some(w) = label(id).and_then(|l| app.get_webview_window(&l)) {
        let _ = w.destroy();
    }
}

/// Opens the layout editor on the screen itself.
pub fn edit(app: &AppHandle, id: &str) {
    if panel::edit(app, id) {
        return;
    }
    if let Some(l) = label(id) {
        if let Some(w) = app.get_webview_window(&l) {
            let _ = w.set_focus();
        }
        let _ = app.emit_to(l.as_str(), "screen-edit", ());
    }
}

/// Tells the main window that the player closed a screen, with Alt+F4 for instance.
pub fn closed(app: &AppHandle, label: &str) {
    if let Some(id) = label.strip_prefix("display-") {
        // It moved to the USB panel and is still shown there.
        if app.get_webview_window(&format!("panel-{id}")).is_some() {
            return;
        }
        let _ = app.emit_to("main", "display-closed", id.to_string());
    }
    if let Some(id) = label.strip_prefix("panel-") {
        if panel::closed(app) {
            let _ = app.emit_to("main", "display-closed", id.to_string());
        }
    }
}

/// Shows each monitor's number in the middle of it for a few seconds.
pub async fn identify(app: AppHandle) -> Result<(), String> {
    let all = app.available_monitors().map_err(|e| e.to_string())?;
    let mut labels = Vec::new();
    for (i, m) in all.iter().enumerate() {
        let label = format!("identify-{}", i + 1);
        if let Some(old) = app.get_webview_window(&label) {
            let _ = old.destroy();
        }
        let side = 320.0;
        let k = m.scale_factor();
        let px = (side * k) as i32;
        let x = m.position().x + (m.size().width as i32 - px) / 2;
        let y = m.position().y + (m.size().height as i32 - px) / 2;
        let win = WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("index.html".into()))
            .title("Citadelle")
            .inner_size(side, side)
            .decorations(false)
            .transparent(true)
            .always_on_top(true)
            .skip_taskbar(true)
            .shadow(false)
            .focused(false)
            .resizable(false)
            .visible(false)
            .build()
            .map_err(|e| e.to_string())?;
        let _ = win.set_position(PhysicalPosition::new(x, y));
        let _ = win.show();
        labels.push(label);
    }
    std::thread::spawn(move || {
        std::thread::sleep(IDENTIFY_TIME);
        for l in labels {
            if let Some(w) = app.get_webview_window(&l) {
                let _ = w.destroy();
            }
        }
    });
    Ok(())
}
