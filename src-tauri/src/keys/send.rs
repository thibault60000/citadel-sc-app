#[cfg(not(windows))]
pub(super) use self::unsupported::{chat_command, combo};
#[cfg(windows)]
pub(super) use self::windows::{chat_command, combo};

#[cfg(windows)]
mod windows {
    use super::super::KeyPressOutcome;
    use std::thread::sleep;
    use std::time::Duration;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
        KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, KEYEVENTF_SCANCODE, KEYEVENTF_UNICODE,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowTextW};

    const ENTER: u16 = 0x1C;

    fn pause(ms: u64) {
        sleep(Duration::from_millis(ms));
    }

    fn game_in_foreground() -> bool {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.is_null() {
                return false;
            }
            let mut buf = [0u16; 256];
            let n = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
            if n <= 0 {
                return false;
            }
            String::from_utf16_lossy(&buf[..n as usize])
                .to_ascii_lowercase()
                .contains("star citizen")
        }
    }

    fn send(scan: u16, flags: KEYBD_EVENT_FLAGS, up: bool) -> bool {
        let input = INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: 0,
                    wScan: scan,
                    dwFlags: if up { flags | KEYEVENTF_KEYUP } else { flags },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        unsafe { SendInput(1, &input, std::mem::size_of::<INPUT>() as i32) == 1 }
    }

    /// The game reads scan codes, not virtual keys.
    fn send_key(code: u16, up: bool) -> bool {
        let extended = if code & 0x100 != 0 {
            KEYEVENTF_EXTENDEDKEY
        } else {
            0
        };
        send(code & 0xFF, KEYEVENTF_SCANCODE | extended, up)
    }

    fn tap(code: u16) {
        for up in [false, true] {
            send_key(code, up);
            pause(35);
        }
    }

    fn not_focused() -> KeyPressOutcome {
        KeyPressOutcome::refused("not_focused", "The game must be in the foreground")
    }

    pub fn combo(codes: &[u16], hold_ms: u64) -> KeyPressOutcome {
        if !game_in_foreground() {
            return not_focused();
        }
        for &code in codes {
            if !send_key(code, false) {
                return KeyPressOutcome::refused("blocked", "Blocked by Windows");
            }
            pause(18);
        }
        pause(hold_ms.clamp(40, 800));
        for &code in codes.iter().rev() {
            send_key(code, true);
            pause(14);
        }
        KeyPressOutcome::sent("Command sent")
    }

    /// Opens the chat, types the command as Unicode so the keyboard layout does not matter, and submits it.
    pub fn chat_command(cmd: &str, ok_message: &str) -> KeyPressOutcome {
        if !game_in_foreground() {
            return not_focused();
        }
        tap(ENTER);
        pause(80);
        for unit in cmd.encode_utf16() {
            for up in [false, true] {
                send(unit, KEYEVENTF_UNICODE, up);
                pause(12);
            }
        }
        pause(40);
        tap(ENTER);
        KeyPressOutcome::sent(ok_message)
    }
}

#[cfg(not(windows))]
mod unsupported {
    use super::super::KeyPressOutcome;

    pub fn combo(_codes: &[u16], _hold_ms: u64) -> KeyPressOutcome {
        KeyPressOutcome::refused("unsupported", "Keybinds only work on Windows")
    }

    pub fn chat_command(_cmd: &str, _ok_message: &str) -> KeyPressOutcome {
        KeyPressOutcome::refused("unsupported", "Chat commands only work on Windows")
    }
}
