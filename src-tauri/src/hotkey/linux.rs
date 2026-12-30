use super::codes::{group_of, Group};
use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut};
use x11rb::connection::Connection;
use x11rb::protocol::xproto::ConnectionExt;
use x11rb::rust_connection::RustConnection;

/// The X server's view of the keyboard, which a keyboard grab does not hide.
pub(super) struct Keyboard {
    conn: RustConnection,
    min_keycode: u8,
    keysyms_per_keycode: usize,
    keysyms: Vec<u32>,
}

impl Keyboard {
    pub(super) fn open() -> Option<Self> {
        std::env::var_os("DISPLAY")?;
        let (conn, _) = x11rb::connect(None).ok()?;
        let setup = conn.setup();
        let (min, max) = (setup.min_keycode, setup.max_keycode);
        let map = conn
            .get_keyboard_mapping(min, max - min + 1)
            .ok()?
            .reply()
            .ok()?;
        Some(Keyboard {
            min_keycode: min,
            keysyms_per_keycode: map.keysyms_per_keycode as usize,
            keysyms: map.keysyms,
            conn,
        })
    }

    fn keycodes(&self, keysym: u32) -> Vec<u8> {
        if self.keysyms_per_keycode == 0 {
            return vec![];
        }
        self.keysyms
            .chunks(self.keysyms_per_keycode)
            .enumerate()
            .filter(|(_, syms)| syms.contains(&keysym))
            .map(|(i, _)| self.min_keycode.saturating_add(i as u8))
            .collect()
    }

    /// Modifiers must match exactly: Ctrl+Alt+Shift+C is not Alt+Shift+C.
    pub(super) fn pressed(&self, key: &Shortcut) -> bool {
        let Some(sym) = keysym(key.key) else {
            return false;
        };
        let Ok(Ok(map)) = self.conn.query_keymap().map(|c| c.reply()) else {
            return false;
        };
        let is_down = |code: u8| map.keys[(code / 8) as usize] & (1 << (code % 8)) != 0;
        let any_down = |syms: &[u32]| syms.iter().flat_map(|s| self.keycodes(*s)).any(is_down);
        // Left and right keysyms of each modifier.
        let modifiers: [(Modifiers, [u32; 2]); 4] = [
            (Modifiers::ALT, [0xFFE9, 0xFFEA]),
            (Modifiers::SHIFT, [0xFFE1, 0xFFE2]),
            (Modifiers::CONTROL, [0xFFE3, 0xFFE4]),
            (Modifiers::SUPER, [0xFFEB, 0xFFEC]),
        ];
        modifiers
            .iter()
            .all(|(m, syms)| key.mods.contains(*m) == any_down(syms))
            && any_down(&[sym])
    }
}

/// Unshifted keysym of a key.
fn keysym(code: Code) -> Option<u32> {
    if let Some(group) = group_of(code) {
        return Some(match group {
            Group::Letter(i) => 0x61 + u32::from(i),
            Group::Digit(i) => 0x30 + u32::from(i),
            Group::Function(i) => 0xFFBE + u32::from(i),
            Group::Numpad(i) => 0xFFB0 + u32::from(i),
        });
    }
    Some(match code {
        Code::Space => 0x20,
        Code::Tab => 0xFF09,
        Code::Enter => 0xFF0D,
        Code::Backquote => 0x60,
        Code::Minus => 0x2D,
        Code::Equal => 0x3D,
        Code::BracketLeft => 0x5B,
        Code::BracketRight => 0x5D,
        Code::Backslash => 0x5C,
        Code::Semicolon => 0x3B,
        Code::Quote => 0x27,
        Code::Comma => 0x2C,
        Code::Period => 0x2E,
        Code::Slash => 0x2F,
        Code::Insert => 0xFF63,
        Code::Delete => 0xFFFF,
        Code::Home => 0xFF50,
        Code::End => 0xFF57,
        Code::PageUp => 0xFF55,
        Code::PageDown => 0xFF56,
        Code::Pause => 0xFF13,
        Code::ScrollLock => 0xFF14,
        _ => return None,
    })
}
