//! One-time pairing codes and device keys.

/// Codes expire after ten minutes or ten wrong attempts.
pub(super) const CODE_MS: u64 = 10 * 60 * 1000;
const CODE_TRIES: u32 = 10;
const CODE_LEN: usize = 8;
/// No 0, O, 1, I or L: the code is read on a screen and typed on a phone.
const LETTERS: &[u8] = b"23456789ABCDEFGHJKMNPQRSTUVWXYZ";

#[derive(Debug, Clone)]
pub(super) struct Pairing {
    pub(super) code: String,
    pub(super) until: u64,
    tries: u32,
}

impl Pairing {
    pub(super) fn new(until: u64) -> Result<Pairing, String> {
        Ok(Pairing {
            code: new_code()?,
            until,
            tries: 0,
        })
    }
}

/// Checks a typed code. The pairing ends once the code is used, expired, or guessed wrong too often.
pub(super) fn redeem(slot: &mut Option<Pairing>, code: &str, now: u64) -> bool {
    let Some(pairing) = slot else { return false };
    if now > pairing.until {
        *slot = None;
        return false;
    }
    if same_secret(&pairing.code, &normalize(code)) {
        *slot = None;
        return true;
    }
    pairing.tries += 1;
    if pairing.tries >= CODE_TRIES {
        *slot = None;
    }
    false
}

fn new_code() -> Result<String, String> {
    let mut code = String::new();
    // Rejecting the bytes above the last full run of letters keeps every letter equally likely.
    let limit = 256 - 256 % LETTERS.len();
    while code.len() < CODE_LEN {
        for b in random::<16>()? {
            if (b as usize) < limit && code.len() < CODE_LEN {
                code.push(LETTERS[b as usize % LETTERS.len()] as char);
            }
        }
    }
    Ok(code)
}

/// Accepts spaces, dashes and lower case.
fn normalize(code: &str) -> String {
    code.chars()
        .filter(char::is_ascii_alphanumeric)
        .take(32)
        .collect::<String>()
        .to_ascii_uppercase()
}

/// Compares in constant time, so a wrong guess does not reveal how much of it was right.
pub(super) fn same_secret(a: &str, b: &str) -> bool {
    a.len() == b.len()
        && a.bytes()
            .zip(b.bytes())
            .fold(0u8, |acc, (x, y)| acc | (x ^ y))
            == 0
}

pub(super) fn random<const N: usize>() -> Result<[u8; N], String> {
    let mut bytes = [0u8; N];
    getrandom::fill(&mut bytes).map_err(|e| e.to_string())?;
    Ok(bytes)
}

pub(super) fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|x| format!("{x:02x}")).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn waiting() -> Option<Pairing> {
        Some(Pairing {
            code: "ABCD2345".into(),
            until: 100,
            tries: 0,
        })
    }

    #[test]
    fn a_code_works_once_however_it_is_typed() {
        let mut p = waiting();
        assert!(redeem(&mut p, " abcd-2345 ", 50));
        assert!(!redeem(&mut p, "ABCD2345", 50));
    }

    #[test]
    fn a_code_expires_or_dies_after_ten_wrong_attempts() {
        let mut p = waiting();
        assert!(!redeem(&mut p, "ABCD2345", 101));
        assert!(p.is_none());
        let mut p = waiting();
        for _ in 0..CODE_TRIES {
            assert!(!redeem(&mut p, "WRONG", 50));
        }
        assert!(!redeem(&mut p, "ABCD2345", 50));
    }

    #[test]
    fn codes_are_readable_and_differ() {
        let (a, b) = (new_code().unwrap(), new_code().unwrap());
        assert_eq!(a.len(), CODE_LEN);
        assert!(a.bytes().all(|c| LETTERS.contains(&c)));
        assert_ne!(a, b);
    }
}
