use crate::game;
use std::collections::HashMap;
use std::path::Path;

/// Reads the keyboard rebinds of the player's actionmaps.xml: `<action name="…"><rebind input="kb1_…"/>`.
pub(super) fn load_actionmaps(channel_dir: &Path) -> HashMap<String, String> {
    let mut map = HashMap::new();
    let xml_path = game::ci(channel_dir, "user")
        .join("Client")
        .join("0")
        .join("Profiles")
        .join("default")
        .join("actionmaps.xml");
    let Ok(text) = std::fs::read_to_string(&xml_path) else {
        return map;
    };
    let mut action: Option<String> = None;
    for raw in text.lines() {
        let line = raw.trim();
        if let Some(rest) = line.strip_prefix("<action ") {
            if let Some(name) = attr(rest, "name") {
                action = Some(name.to_string());
            }
        } else if line.starts_with("</action>") {
            action = None;
        } else if let (Some(name), Some(rest)) = (&action, line.strip_prefix("<rebind ")) {
            if let Some(input) = attr(rest, "input") {
                if let Some(key) = input.strip_prefix("kb1_") {
                    map.insert(name.clone(), key.trim().to_string());
                }
            }
        }
    }
    map
}

fn attr<'a>(s: &'a str, key: &str) -> Option<&'a str> {
    let needle = format!("{key}=\"");
    let start = s.find(&needle)? + needle.len();
    let end = s[start..].find('"')?;
    Some(&s[start..start + end])
}

fn is_modifier(sc: u16) -> bool {
    matches!(sc, 0x1D | 0x11D | 0x2A | 0x36 | 0x38 | 0x138)
}

/// Hardware scan code (set 1) of a key as actionmaps.xml names it. 0x100 marks an extended key.
fn scan_code(key: &str) -> Option<u16> {
    Some(match key.trim().to_ascii_lowercase().as_str() {
        "escape" => 0x01,
        "1" => 0x02,
        "2" => 0x03,
        "3" => 0x04,
        "4" => 0x05,
        "5" => 0x06,
        "6" => 0x07,
        "7" => 0x08,
        "8" => 0x09,
        "9" => 0x0A,
        "0" => 0x0B,
        "minus" | "-" => 0x0C,
        "equals" | "=" => 0x0D,
        "backspace" => 0x0E,
        "tab" => 0x0F,
        "q" => 0x10,
        "w" => 0x11,
        "e" => 0x12,
        "r" => 0x13,
        "t" => 0x14,
        "y" => 0x15,
        "u" => 0x16,
        "i" => 0x17,
        "o" => 0x18,
        "p" => 0x19,
        "lbracket" => 0x1A,
        "rbracket" => 0x1B,
        "enter" | "return" => 0x1C,
        "lctrl" => 0x1D,
        "a" => 0x1E,
        "s" => 0x1F,
        "d" => 0x20,
        "f" => 0x21,
        "g" => 0x22,
        "h" => 0x23,
        "j" => 0x24,
        "k" => 0x25,
        "l" => 0x26,
        "semicolon" => 0x27,
        "apostrophe" => 0x28,
        "grave" => 0x29,
        "lshift" => 0x2A,
        "backslash" => 0x2B,
        "z" => 0x2C,
        "x" => 0x2D,
        "c" => 0x2E,
        "v" => 0x2F,
        "b" => 0x30,
        "n" => 0x31,
        "m" => 0x32,
        "comma" => 0x33,
        "period" => 0x34,
        "slash" | "/" => 0x35,
        "rshift" => 0x36,
        "np_multiply" => 0x37,
        "lalt" => 0x38,
        "space" => 0x39,
        "capslock" => 0x3A,
        "f1" => 0x3B,
        "f2" => 0x3C,
        "f3" => 0x3D,
        "f4" => 0x3E,
        "f5" => 0x3F,
        "f6" => 0x40,
        "f7" => 0x41,
        "f8" => 0x42,
        "f9" => 0x43,
        "f10" => 0x44,
        "f11" => 0x57,
        "f12" => 0x58,
        "np_7" | "num7" => 0x47,
        "np_8" | "num8" => 0x48,
        "np_9" | "num9" => 0x49,
        "np_subtract" => 0x4A,
        "np_4" | "num4" => 0x4B,
        "np_5" | "num5" => 0x4C,
        "np_6" | "num6" => 0x4D,
        "np_add" => 0x4E,
        "np_1" | "num1" => 0x4F,
        "np_2" | "num2" => 0x50,
        "np_3" | "num3" => 0x51,
        "np_0" | "num0" => 0x52,
        "np_period" => 0x53,
        "rctrl" => 0x11D,
        "ralt" => 0x138,
        "home" => 0x147,
        "up" => 0x148,
        "pgup" => 0x149,
        "left" => 0x14B,
        "right" => 0x14D,
        "end" => 0x14F,
        "down" => 0x150,
        "pgdn" => 0x151,
        "insert" => 0x152,
        "delete" => 0x153,
        _ => return None,
    })
}

/// Scan codes of a combo, modifiers first: the game also writes `f6+lalt`.
pub(super) fn parse_combo(combo: &str) -> Option<Vec<u16>> {
    let mut mods = Vec::new();
    let mut keys = Vec::new();
    for part in combo.split('+') {
        let sc = scan_code(part)?;
        if is_modifier(sc) {
            mods.push(sc);
        } else {
            keys.push(sc);
        }
    }
    mods.extend(keys);
    (!mods.is_empty()).then_some(mods)
}
