use tauri_plugin_global_shortcut::Shortcut;

pub(super) struct Keyboard;

impl Keyboard {
    pub(super) fn open() -> Option<Self> {
        None
    }

    pub(super) fn pressed(&self, _: &Shortcut) -> bool {
        false
    }
}
