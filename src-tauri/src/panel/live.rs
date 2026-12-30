use super::{shots, usb, wire, Status};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};
use tokio::sync::Notify;

/// The last picture is sent again when nothing changes, or the panel goes back to its logo.
const RESEND: Duration = Duration::from_millis(150);
const RETRY: Duration = Duration::from_secs(2);
/// Used until the panel has reported its size.
const DEFAULT_SIZE: (u32, u32) = (1920, 440);
/// Tauri's default arguments, plus those that keep a hidden window drawing. They apply to a whole WebView2 profile,
/// so the panel has its own.
const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-background-timer-throttling";

#[derive(Default)]
struct Feed {
    last: Mutex<Option<Arc<Vec<u8>>>>,
    fresh: Notify,
    /// Set while the layout is edited on a monitor: the panel keeps its last picture.
    held: AtomicBool,
    stop: AtomicBool,
}

#[derive(Default)]
pub struct Panel {
    status: Mutex<Status>,
    feed: Mutex<Option<Arc<Feed>>>,
    /// Only one connection can use the USB device at a time, the app's own probe included.
    usb_lock: tokio::sync::Mutex<()>,
}

fn label(id: &str) -> String {
    format!("panel-{id}")
}

pub fn status(app: &AppHandle) -> Status {
    app.state::<Panel>().status.lock().unwrap().clone()
}

fn update_status(app: &AppHandle, change: impl FnOnce(&mut Status)) {
    let next = {
        let p = app.state::<Panel>();
        let mut s = p.status.lock().unwrap();
        change(&mut s);
        s.clone()
    };
    let _ = app.emit("panel-status", next);
}

fn set_model(app: &AppHandle, state: &str, m: wire::Model) {
    update_status(app, |s| {
        *s = Status {
            state: state.into(),
            w: m.w,
            h: m.h,
            turned: m.turned,
            ..Status::default()
        }
    });
}

fn set_error(app: &AppHandle, e: String) {
    update_status(app, |s| {
        s.fps = 0;
        s.state = if e == "absent" || e == "busy" {
            e.clone()
        } else {
            "error".into()
        };
        s.detail = e;
    });
}

/// Looks for the panel and asks its size once. `None` when it is not plugged in.
pub async fn probe(app: &AppHandle) -> Option<Status> {
    let p = app.state::<Panel>();
    if usb::plugged().is_none() {
        if status(app).state != "absent" {
            set_error(app, "absent".into());
        }
        return None;
    }
    // The lock is taken while the panel is in use or already being probed.
    if let Ok(_lock) = p.usb_lock.try_lock() {
        if status(app).state != "ready" {
            match usb::open().await {
                Ok((_, m)) => set_model(app, "ready", m),
                Err(e) => set_error(app, e),
            }
        }
    }
    let mut s = status(app);
    if s.w == 0 {
        (s.w, s.h) = DEFAULT_SIZE;
    }
    Some(s)
}

fn panel_size(app: &AppHandle) -> (u32, u32) {
    let s = status(app);
    if s.w == 0 {
        DEFAULT_SIZE
    } else {
        (s.w, s.h)
    }
}

/// Moves the window to the left of every monitor.
fn move_off_screen(app: &AppHandle, win: &WebviewWindow) {
    let (w, h) = panel_size(app);
    let left = app
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .map(|m| m.position().x)
        .min()
        .unwrap_or(0);
    let _ = win.set_always_on_top(false);
    let _ = win.set_position(PhysicalPosition::new(left - w as i32 - 400, 0));
    let _ = win.set_size(PhysicalSize::new(w, h));
}

pub async fn open(app: &AppHandle, id: &str) -> Result<(), String> {
    let label = label(id);
    if app.get_webview_window(&label).is_some() {
        return Ok(());
    }
    let p = app.state::<Panel>();
    // Learns the size first, so the window is created right. Without a panel, the window waits for it.
    probe(app).await;
    let profile = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("panel");
    let win = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
        .title("Citadelle")
        .inner_size(DEFAULT_SIZE.0 as f64, DEFAULT_SIZE.1 as f64)
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .skip_taskbar(true)
        .focused(false)
        .visible(false)
        .data_directory(profile)
        .additional_browser_args(BROWSER_ARGS)
        .build()
        .map_err(|e| e.to_string())?;
    move_off_screen(app, &win);
    win.show().map_err(|e| e.to_string())?;

    let feed = Arc::new(Feed::default());
    if let Some(old) = p.feed.lock().unwrap().replace(feed.clone()) {
        stop(&old);
    }
    let into = feed.clone();
    let owner = app.clone();
    shots::capture(&win, panel_size(app), move |jpeg| {
        if into.held.load(Ordering::Relaxed) {
            return;
        }
        // Pictures from the editor's size can still arrive, and the panel only takes its own size.
        let got = wire::jpeg_size(&jpeg).unwrap_or_default();
        if got != panel_size(&owner) {
            eprintln!("citadelle: panel picture of {got:?} left out");
        } else {
            *into.last.lock().unwrap() = Some(Arc::new(jpeg));
            into.fresh.notify_one();
        }
    })?;
    tauri::async_runtime::spawn(feed_panel(app.clone(), feed));
    Ok(())
}

/// Feeds the panel until its screen is closed, and retries when it is unplugged or used by another program.
async fn feed_panel(app: AppHandle, feed: Arc<Feed>) {
    let p = app.state::<Panel>();
    let _lock = p.usb_lock.lock().await;
    while !feed.stop.load(Ordering::Relaxed) {
        if let Err(e) = stream(&app, &feed).await {
            set_error(&app, e);
            let _ = tokio::time::timeout(RETRY, wait_stop(&feed)).await;
        }
    }
    update_status(&app, |s| {
        s.fps = 0;
        if s.state == "live" {
            s.state = "ready".into();
        }
    });
}

async fn wait_stop(feed: &Feed) {
    while !feed.stop.load(Ordering::Relaxed) {
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
}

async fn stream(app: &AppHandle, feed: &Feed) -> Result<(), String> {
    let (usb, model) = usb::open().await?;
    let before = status(app);
    set_model(app, "live", model);
    // The window was created before the panel reported its size.
    if (before.w, before.h) != (model.w, model.h) && !feed.held.load(Ordering::Relaxed) {
        for (l, w) in app.webview_windows() {
            if l.starts_with("panel-") {
                move_off_screen(app, &w);
                shots::restart(&w, (model.w, model.h));
            }
        }
    }
    let (mut sent, mut since) = (0, Instant::now());
    while !feed.stop.load(Ordering::Relaxed) {
        let _ = tokio::time::timeout(RESEND, feed.fresh.notified()).await;
        let last = feed.last.lock().unwrap().clone();
        if let Some(jpeg) = last {
            wire::send_picture(&usb, usb.product, &jpeg).await?;
            sent += 1;
        }
        if since.elapsed() >= Duration::from_secs(2) {
            let fps = (sent as f32 / since.elapsed().as_secs_f32()).round() as u32;
            update_status(app, |s| s.fps = fps);
            (sent, since) = (0, Instant::now());
        }
    }
    Ok(())
}

fn stop(feed: &Feed) {
    feed.stop.store(true, Ordering::Relaxed);
    feed.fresh.notify_one();
}

pub fn close(app: &AppHandle, id: &str) {
    if let Some(w) = app.get_webview_window(&label(id)) {
        if let Some(feed) = app.state::<Panel>().feed.lock().unwrap().take() {
            stop(&feed);
        }
        let _ = w.destroy();
    }
}

/// Called when the window is destroyed. Returns whether the player closed it, rather than `close`.
pub fn closed(app: &AppHandle) -> bool {
    let feed = app.state::<Panel>().feed.lock().unwrap().take();
    if let Some(f) = &feed {
        stop(f);
    }
    feed.is_some()
}

/// The panel has no touch or mouse input, so its window moves to the primary monitor to be edited.
pub fn edit(app: &AppHandle, id: &str) -> bool {
    let Some(w) = app.get_webview_window(&label(id)) else {
        return false;
    };
    set_held(app, true);
    if let Ok(Some(m)) = app.primary_monitor() {
        let (mw, mh) = (m.size().width, m.size().height);
        let (ww, wh) = (mw * 96 / 100, mh * 86 / 100);
        let _ = w.set_size(PhysicalSize::new(ww, wh));
        let _ = w.set_position(PhysicalPosition::new(
            m.position().x + (mw - ww) as i32 / 2,
            m.position().y + (mh - wh) as i32 / 2,
        ));
    }
    let _ = w.set_always_on_top(true);
    let _ = w.set_focus();
    let _ = app.emit_to(label(id).as_str(), "screen-edit", ());
    true
}

pub fn edited(app: &AppHandle, id: &str) {
    if let Some(w) = app.get_webview_window(&label(id)) {
        move_off_screen(app, &w);
        shots::restart(&w, panel_size(app));
        set_held(app, false);
    }
}

fn set_held(app: &AppHandle, on: bool) {
    if let Some(f) = app.state::<Panel>().feed.lock().unwrap().as_ref() {
        f.held.store(on, Ordering::Relaxed);
    }
}
