//! Helpers for the text Star Citizen writes: its log lines, notifications and clipboard output.

/// Milliseconds since 1970 for a log timestamp such as `2026-12-20T14:36:12.354Z`.
pub fn timestamp(s: &str) -> Option<u64> {
    let number = |from: usize, to: usize| s.get(from..to)?.parse::<i64>().ok();
    if s.len() < 20 || s.as_bytes()[10] != b'T' {
        return None;
    }
    let (year, month, day) = (number(0, 4)?, number(5, 7)?, number(8, 10)?);
    // Civil calendar to days, with years that start in March so the leap day comes last.
    let year = if month <= 2 { year - 1 } else { year };
    let era = year.div_euclid(400);
    let year_of_era = year - era * 400;
    let day_of_year = (153 * ((month + 9) % 12) + 2) / 5 + day - 1;
    let days = era * 146_097 + year_of_era * 365 + year_of_era / 4 - year_of_era / 100
        + day_of_year
        - 719_468;
    let secs = days * 86_400 + number(11, 13)? * 3600 + number(14, 16)? * 60 + number(17, 19)?;
    u64::try_from(secs * 1000 + number(20, 23).unwrap_or(0)).ok()
}

/// Splits a log line into its timestamp and the rest.
pub fn split_line(line: &str) -> Option<(u64, &str)> {
    let (at, rest) = line.strip_prefix('<')?.split_once('>')?;
    Some((timestamp(at)?, rest.trim_start()))
}

pub fn after<'a>(s: &'a str, marker: &str) -> Option<&'a str> {
    Some(s[s.find(marker)? + marker.len()..].trim_start())
}

pub fn between<'a>(s: &'a str, open: &str, close: char) -> Option<&'a str> {
    let rest = &s[s.find(open)? + open.len()..];
    rest.split(close).next()
}

pub fn number_after(s: &str, marker: &str) -> Option<String> {
    let digits: String = after(s, marker)?
        .chars()
        .take_while(char::is_ascii_digit)
        .collect();
    (!digits.is_empty()).then_some(digits)
}

/// Drops the game's emphasis tags (`<EM4>…</EM4>`).
pub fn strip_tags(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut in_tag = false;
    for c in s.chars() {
        match c {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(c),
            _ => {}
        }
    }
    out.trim().to_string()
}

/// Reads what `/showlocation` copies: `Coordinates: x:12345.6 y:-789.0 z:42.1`.
pub fn parse_showlocation(text: &str) -> Option<[f64; 3]> {
    const PREFIX: &str = "Coordinates:";
    let rest = &text[text.find(PREFIX)? + PREFIX.len()..];
    let (mut x, mut y, mut z) = (None, None, None);
    for token in rest.split_whitespace().take(6) {
        if let Some(v) = token.strip_prefix("x:") {
            x = v.parse().ok();
        } else if let Some(v) = token.strip_prefix("y:") {
            y = v.parse().ok();
        } else if let Some(v) = token.strip_prefix("z:") {
            z = v.parse().ok();
        }
    }
    Some([x?, y?, z?])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_timestamps() {
        assert_eq!(timestamp("1970-01-01T00:00:00.000Z"), Some(0));
        assert_eq!(timestamp("2000-03-01T00:00:00.007Z"), Some(951_868_800_007));
        assert_eq!(
            timestamp("2028-02-29T00:00:00.000Z"),
            Some(1_835_395_200_000)
        );
        assert_eq!(timestamp("not a date"), None);
    }

    #[test]
    fn parses_showlocation_coordinates() {
        let sample = "Coordinates: x:12894512.45 y:-440219.12 z:8912.5";
        assert_eq!(
            parse_showlocation(sample),
            Some([12894512.45, -440219.12, 8912.5])
        );
        assert_eq!(parse_showlocation("nothing here"), None);
    }
}
