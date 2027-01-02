//! Native side of Citadel MFD. The web pages draw; this crate does what a page cannot: the game's folders and
//! telemetry, the overlay and screen windows, the hotkey, the tray icon and the local network server.
mod commands;
mod display;
mod game;
mod game_text;
mod gear;
mod hotkey;
mod keys;
mod native_window;
mod overlay;
mod panel;
mod party;
mod phones;
mod session;
mod store;
mod telemetry;
mod tray;
mod wounds;

use tauri::{App, AppHandle, Manager, WebviewWindowBuilder, Window, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_global_shortcut::ShortcutState;

/// Passed when the app starts with the computer: only the tray icon and the overlay show.
const MINIMIZED: &str = "--minimized";

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

pub fn run() {
    let mut builder = tauri::Builder::default();
    if hotkey::is_supported() {
        builder = builder.plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _, event| {
                    if event.state() == ShortcutState::Pressed {
                        hotkey::fire(app);
                    }
                })
                .build(),
        );
    }
    builder
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            show_main(app)
        }))
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec![MINIMIZED]),
        ))
        .manage(hotkey::Hotkey::default())
        .manage(keys::KeySender::default())
        .manage(panel::Panel::default())
        .manage(overlay::OverlayState::default())
        .setup(|app| Ok(setup(app)?))
        .on_window_event(on_window_event)
        .invoke_handler(tauri::generate_handler![
            commands::detect_game,
            commands::channels_in,
            commands::channel_info,
            commands::overlay_set,
            commands::overlay_toggle,
            commands::overlay_enable,
            commands::overlay_edit,
            commands::monitors,
            commands::display_open,
            commands::display_close,
            commands::display_edit,
            commands::monitors_identify,
            commands::panel_status,
            commands::panel_edited,
            commands::overlay_state,
            commands::store_read,
            commands::store_write,
            commands::cache_read,
            commands::cache_write,
            commands::set_hotkey,
            commands::hotkey_active,
            commands::tray_labels,
            commands::open_main,
            commands::telemetry_configure,
            commands::telemetry_passphrase,
            commands::telemetry_set_passphrase,
            commands::telemetry_report,
            commands::telemetry_retry,
            commands::telemetry_actions,
            commands::telemetry_trigger,
            commands::telemetry_log,
            commands::telemetry_diagnose,
            commands::repair_texts,
            commands::telemetry_set_cfg,
            commands::telemetry_schema,
            commands::telemetry_record,
            commands::party_state,
            commands::session_state,
            commands::session_edit,
            commands::keys_configure,
            commands::keys_bindings,
            commands::keys_press,
            commands::keys_showlocation,
            commands::window_hide_capture,
            commands::cockpit_lock,
            commands::parse_coords,
            commands::phones_status,
            commands::phones_set,
            commands::phones_pair,
            commands::phones_pair_stop,
            commands::phone_rename,
            commands::phone_pages,
            commands::phone_put_pages,
            commands::phone_remove,
            commands::obs_link,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Citadel");
}

fn setup(app: &App) -> tauri::Result<()> {
    let handle = app.handle();
    store::forget_old(handle);
    let hub = phones::Hub::new();
    app.manage(session::Journal::load(handle));
    app.manage(telemetry::Telemetry::start(handle, hub.clone()));
    app.manage(party::Watch::default());
    party::start(handle, hub.clone());
    app.manage(phones::Phones::load(handle, hub));
    let phones_handle = handle.clone();
    tauri::async_runtime::spawn(async move { phones::Phones::resume(&phones_handle).await });
    tauri::async_runtime::spawn_blocking(game::remove_old_help);
    tray::create(app)?;
    if hotkey::is_supported() {
        hotkey::start(handle);
    }

    // Created last (`create: false` in tauri.conf.json), because a page that calls a command before its state
    // is managed gets an error.
    for window in &app.config().app.windows {
        WebviewWindowBuilder::from_config(handle, window)?.build()?;
    }
    if !std::env::args().any(|a| a == MINIMIZED) {
        show_main(handle);
    }
    overlay::load(handle);
    let _ = overlay::apply(handle, false);
    Ok(())
}

fn on_window_event(window: &Window, event: &WindowEvent) {
    match event {
        // Closing the main window leaves the app in the tray, with the overlay still over the game.
        WindowEvent::CloseRequested { api, .. } if window.label() == "main" => {
            api.prevent_close();
            let _ = window.hide();
        }
        WindowEvent::Destroyed => display::closed(window.app_handle(), window.label()),
        _ => {}
    }
}
