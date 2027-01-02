//! Commands called by the web pages. Those that read the disk are async, so a slow disk never freezes a window.
use crate::hotkey::Hotkey;
use crate::phones::Phones;
use crate::telemetry::Telemetry;
use crate::tray::Tray;
use crate::{
    display, game, game_text, keys, native_window, overlay, panel, party, phones, session,
    show_main, store, telemetry,
};
use citadel_telemetry::{Report, SchemaInfo, TriggerOutcome};
use std::collections::HashMap;
use std::path::Path;
use tauri::{AppHandle, Manager, State};

#[tauri::command]
pub async fn detect_game() -> Vec<game::Channel> {
    game::detect()
}

#[tauri::command]
pub async fn channels_in(dir: String) -> Vec<game::Channel> {
    game::channels_under(Path::new(&dir))
        .iter()
        .map(|p| game::channel(p))
        .collect()
}

#[tauri::command]
pub async fn channel_info(dir: String) -> game::Channel {
    game::channel(Path::new(&dir))
}

#[tauri::command]
pub fn overlay_set(app: AppHandle, expanded: bool) -> Result<(), String> {
    overlay::apply(&app, expanded).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn overlay_toggle(app: AppHandle) {
    overlay::toggle(&app);
}

#[tauri::command]
pub fn overlay_edit(app: AppHandle) {
    overlay::edit(&app);
}

#[tauri::command]
pub async fn monitors(app: AppHandle) -> Vec<display::Screen> {
    display::monitors(&app).await
}

#[tauri::command]
pub fn panel_status(app: AppHandle) -> panel::Status {
    panel::status(&app)
}

#[tauri::command]
pub fn panel_edited(app: AppHandle, id: String) {
    panel::edited(&app, &id);
}

#[tauri::command]
pub async fn display_open(
    app: AppHandle,
    id: String,
    monitor: Option<String>,
    w: f64,
    h: f64,
) -> Result<(), String> {
    display::open(app, id, monitor, w, h).await
}

#[tauri::command]
pub async fn monitors_identify(app: AppHandle) -> Result<(), String> {
    display::identify(app).await
}

#[tauri::command]
pub fn display_close(app: AppHandle, id: String) {
    display::close(&app, &id);
}

#[tauri::command]
pub fn display_edit(app: AppHandle, id: String) {
    display::edit(&app, &id);
}

#[tauri::command]
pub fn overlay_enable(app: AppHandle, on: bool, monitor: Option<String>) {
    overlay::enable(&app, on, monitor);
}

#[tauri::command]
pub fn store_read(app: AppHandle) -> HashMap<String, String> {
    store::read_all(&app)
}

// Not async, so writes from different windows land in the order they were sent.
#[tauri::command]
pub fn store_write(app: AppHandle, key: String, value: String) -> Result<(), String> {
    store::write(&app, &key, &value)?;
    if let Some(p) = app.try_state::<Phones>() {
        // The language and the allowed actions also apply to the phones.
        p.poke();
    }
    Ok(())
}

#[tauri::command]
pub async fn cache_read(app: AppHandle, name: String) -> Option<String> {
    store::cache_read(&app, &name)
}

#[tauri::command]
pub async fn cache_write(app: AppHandle, name: String, value: String) -> Result<(), String> {
    store::cache_write(&app, &name, &value)
}

#[tauri::command]
pub fn overlay_state(state: State<overlay::OverlayState>) -> bool {
    state.lock().unwrap().expanded
}

#[tauri::command]
pub fn set_hotkey(app: AppHandle, state: State<Hotkey>, accel: String) -> Result<String, String> {
    state.set(&app, accel)
}

#[tauri::command]
pub fn hotkey_active(state: State<Hotkey>) -> bool {
    state.is_active()
}

#[tauri::command]
pub fn tray_labels(
    app: AppHandle,
    tray: State<Tray>,
    name: String,
    open: String,
    overlay: String,
    quit: String,
) {
    tray.set_labels(&app, name, open, overlay, quit);
}

#[tauri::command]
pub fn open_main(app: AppHandle) {
    show_main(&app);
}

#[tauri::command]
pub fn telemetry_configure(
    t: State<Telemetry>,
    enabled: bool,
    sensitive: bool,
    channel: Option<String>,
    remote: Option<String>,
) {
    t.configure(enabled, sensitive, channel.unwrap_or_default(), remote);
}

#[tauri::command]
pub fn telemetry_passphrase(t: State<Telemetry>) -> telemetry::PassphraseInfo {
    t.passphrase_info()
}

#[tauri::command]
pub fn telemetry_set_passphrase(
    t: State<Telemetry>,
    value: Option<String>,
) -> Result<telemetry::PassphraseInfo, String> {
    t.set_passphrase(value)
}

#[tauri::command]
pub fn telemetry_report(t: State<Telemetry>) -> Report {
    t.handle.report()
}

#[tauri::command]
pub fn telemetry_retry(t: State<Telemetry>) {
    t.handle.retry();
}

#[tauri::command]
pub async fn telemetry_actions(
    t: State<'_, Telemetry>,
    refresh: bool,
) -> Result<telemetry::Catalog, String> {
    t.actions(refresh).await
}

#[tauri::command]
pub async fn telemetry_trigger(
    window: tauri::Window,
    t: State<'_, Telemetry>,
    name: String,
    hold_ms: Option<u32>,
    confirmed: bool,
) -> Result<TriggerOutcome, String> {
    Ok(t.trigger(&name, hold_ms, confirmed, window.label()).await)
}

#[tauri::command]
pub fn telemetry_log(t: State<Telemetry>) -> Vec<telemetry::LogEntry> {
    t.log()
}

#[tauri::command]
pub async fn telemetry_diagnose(
    t: State<'_, Telemetry>,
    dir: String,
) -> Result<telemetry::Diagnosis, String> {
    Ok(t.diagnose(&dir))
}

#[tauri::command]
pub async fn repair_texts(dir: String) -> Result<game::Repaired, String> {
    game::repair_texts(Path::new(&dir))
}

#[tauri::command]
pub async fn telemetry_set_cfg(dir: String, cfg: game::TelemetryCfg) -> Result<(), String> {
    game::set_telemetry_cfg(Path::new(&dir), cfg)
}

#[tauri::command]
pub fn telemetry_schema(
    t: State<Telemetry>,
    path: Option<String>,
    build: Option<String>,
) -> Result<SchemaInfo, String> {
    t.use_schema(path, build)
}

#[tauri::command]
pub fn telemetry_record(t: State<Telemetry>, on: bool) -> Result<Option<String>, String> {
    t.record(on)
}

#[tauri::command]
pub fn party_state(w: State<party::Watch>) -> party::Party {
    w.now()
}

#[tauri::command]
pub fn session_state(j: State<session::Journal>) -> session::State {
    j.now()
}

#[tauri::command]
pub fn session_edit(j: State<session::Journal>, edit: session::Edit) -> session::State {
    j.edit(edit)
}

#[tauri::command]
pub fn keys_configure(k: State<keys::KeySender>, enabled: bool, channel: String) {
    k.configure(enabled, &channel);
}

#[tauri::command]
pub fn keys_bindings(k: State<keys::KeySender>) -> HashMap<String, String> {
    k.bindings()
}

#[tauri::command]
pub fn keys_press(
    k: State<keys::KeySender>,
    action: String,
    custom: Option<String>,
) -> keys::KeyPressOutcome {
    k.press(&action, custom.as_deref())
}

#[tauri::command]
pub fn keys_showlocation(k: State<keys::KeySender>) -> keys::KeyPressOutcome {
    k.send_showlocation()
}

#[tauri::command]
pub fn window_hide_capture(app: AppHandle, hide: bool) {
    native_window::hide_from_capture(&app, hide);
}

#[tauri::command]
pub fn cockpit_lock(app: AppHandle, locked: bool) -> bool {
    native_window::lock_cursor(&app, locked)
}

#[tauri::command]
pub fn parse_coords(text: String) -> Option<[f64; 3]> {
    game_text::parse_showlocation(&text)
}

#[tauri::command]
pub async fn phones_status(p: State<'_, Phones>) -> Result<phones::Status, String> {
    Ok(p.status())
}

#[tauri::command]
pub async fn phones_set(
    app: AppHandle,
    enabled: bool,
    port: u16,
    commands: bool,
) -> Result<phones::Status, String> {
    Ok(Phones::set(&app, enabled, port, commands).await)
}

#[tauri::command]
pub async fn phones_pair(app: AppHandle) -> Result<phones::Status, String> {
    Phones::pair(&app).await
}

#[tauri::command]
pub async fn phones_pair_stop(app: AppHandle) -> Result<phones::Status, String> {
    Ok(Phones::pair_stop(&app).await)
}

#[tauri::command]
pub async fn phone_rename(
    app: AppHandle,
    id: String,
    name: String,
) -> Result<phones::Status, String> {
    Ok(Phones::rename(&app, &id, &name))
}

#[tauri::command]
pub fn phone_pages(app: AppHandle, id: String) -> Option<phones::Pages> {
    app.state::<Phones>().pages(&id)
}

#[tauri::command]
pub fn phone_put_pages(app: AppHandle, id: String, layout: serde_json::Value) {
    app.state::<Phones>().put_pages(&id, layout);
}

#[tauri::command]
pub async fn phone_remove(app: AppHandle, id: String) -> Result<phones::Status, String> {
    Ok(Phones::remove(&app, &id).await)
}

#[tauri::command]
pub async fn obs_link(app: AppHandle) -> Result<String, String> {
    Phones::obs_link(&app).await
}
