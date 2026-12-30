use super::codes::{group_of, Group};
use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, VK_CONTROL, VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT,
};

pub(super) struct Keyboard;

fn is_down(vk: u16) -> bool {
    unsafe { GetAsyncKeyState(vk as i32) as u16 & 0x8000 != 0 }
}

impl Keyboard {
    pub(super) fn open() -> Option<Self> {
        Some(Keyboard)
    }

    /// Modifiers must match exactly: Ctrl+Alt+Shift+C is not Alt+Shift+C.
    pub(super) fn pressed(&self, key: &Shortcut) -> bool {
        let Some(vk) = virtual_key(key.key) else {
            return false;
        };
        let modifiers = [
            (Modifiers::ALT, is_down(VK_MENU)),
            (Modifiers::SHIFT, is_down(VK_SHIFT)),
            (Modifiers::CONTROL, is_down(VK_CONTROL)),
            (Modifiers::SUPER, is_down(VK_LWIN) || is_down(VK_RWIN)),
        ];
        modifiers
            .iter()
            .all(|&(m, down)| key.mods.contains(m) == down)
            && is_down(vk)
    }
}

/// Must give the same keys as the global shortcut plugin.
fn virtual_key(code: Code) -> Option<u16> {
    if let Some(group) = group_of(code) {
        return Some(match group {
            Group::Letter(i) => 0x41 + i,
            Group::Digit(i) => 0x30 + i,
            Group::Function(i) => 0x70 + i,
            Group::Numpad(i) => 0x60 + i,
        });
    }
    Some(match code {
        Code::Space => 0x20,
        Code::Tab => 0x09,
        Code::Enter => 0x0D,
        Code::Backquote => 0xC0,
        Code::Minus => 0xBD,
        Code::Equal => 0xBB,
        Code::BracketLeft => 0xDB,
        Code::BracketRight => 0xDD,
        Code::Backslash => 0xDC,
        Code::Semicolon => 0xBA,
        Code::Quote => 0xDE,
        Code::Comma => 0xBC,
        Code::Period => 0xBE,
        Code::Slash => 0xBF,
        Code::Insert => 0x2D,
        Code::Delete => 0x2E,
        Code::Home => 0x24,
        Code::End => 0x23,
        Code::PageUp => 0x21,
        Code::PageDown => 0x22,
        Code::Pause => 0x13,
        Code::ScrollLock => 0x91,
        _ => return None,
    })
}
