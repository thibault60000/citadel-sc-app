use crate::{overlay, show_main};
use std::panic::{catch_unwind, AssertUnwindSafe};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Manager, Wry};

const ID: &str = "tray";

pub struct Tray {
    open: MenuItem<Wry>,
    overlay: MenuItem<Wry>,
    quit: MenuItem<Wry>,
}

impl Tray {
    pub fn set_labels(
        &self,
        app: &AppHandle,
        name: String,
        open: String,
        overlay: String,
        quit: String,
    ) {
        if let Some(icon) = app.tray_by_id(ID) {
            let _ = icon.set_tooltip(Some(name));
        }
        let _ = self.open.set_text(open);
        let _ = self.overlay.set_text(overlay);
        let _ = self.quit.set_text(quit);
    }
}

pub fn create(app: &App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Citadel", true, None::<&str>)?;
    let overlay = MenuItem::with_id(app, "overlay", "Overlay", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &overlay, &quit])?;
    let mut icon = TrayIconBuilder::with_id(ID)
        .tooltip("Citadelle")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show_main(app),
            "overlay" => overlay::toggle(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main(tray.app_handle());
            }
        });
    if let Some(image) = app.default_window_icon() {
        icon = icon.icon(image.clone());
    }
    // Some Linux desktops have no tray, and the tray library can panic when a system library is missing.
    // The app works without it.
    match catch_unwind(AssertUnwindSafe(|| icon.build(app))) {
        Ok(Ok(_)) => {}
        Ok(Err(e)) => eprintln!("citadelle: no tray icon: {e}"),
        Err(_) => eprintln!("citadelle: no tray icon (its library panicked)"),
    }
    app.manage(Tray {
        open,
        overlay,
        quit,
    });
    Ok(())
}
