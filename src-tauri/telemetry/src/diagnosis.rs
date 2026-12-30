//! What Game.log says about the session's telemetry. Some builds (13273298, 13284307) read the user.cfg line but never
//! register the service, and only the log tells that apart from a missing line.
use serde::Serialize;

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LogDiagnosis {
    pub has_log: bool,
    /// The user.cfg line as the game read it, `None` when the log does not mention it.
    pub cfg_enabled: Option<bool>,
    /// Same for the line that allows actions.
    pub cfg_actions: Option<bool>,
    /// The game registered its telemetry service.
    pub registered: bool,
    /// Address the service listens on.
    pub listening: Option<String>,
    /// The game's "Local Services Access" option is set to External: other computers can connect.
    pub external: bool,
    /// The game started the player's telemetry component.
    pub component: bool,
    pub file_version: Option<String>,
    pub build: Option<String>,
}

/// Value of a boolean user.cfg key in a lower-case log line.
fn flag(line: &str, key: &str) -> Option<bool> {
    let rest = &line[line.find(key)? + key.len()..];
    match rest
        .trim_start_matches([' ', '=', '\t'])
        .split_whitespace()
        .next()?
    {
        "1" | "true" => Some(true),
        "0" | "false" => Some(false),
        _ => None,
    }
}

fn number_after(line: &str, marker: &str, allowed: fn(char) -> bool) -> Option<String> {
    let rest = &line[line.find(marker)? + marker.len()..];
    let number: String = rest
        .trim_start()
        .chars()
        .take_while(|c| allowed(*c))
        .collect();
    (!number.is_empty()).then_some(number)
}

pub fn diagnose(log: &str) -> LogDiagnosis {
    let mut d = LogDiagnosis {
        has_log: !log.is_empty(),
        ..Default::default()
    };
    for line in log.lines() {
        let low = line.to_ascii_lowercase();
        d.cfg_actions =
            flag(&low, "server.game.telemetry.trigger.actions.enabled").or(d.cfg_actions);
        d.cfg_enabled = flag(&low, "server.game.telemetry.enabled").or(d.cfg_enabled);
        d.registered |= low.contains("gametelemetryservice") && low.contains("registered");
        d.component |= low.contains("initializing game telemetry component");
        // The wording depends on the build.
        for marker in [
            "local services server is running on",
            "local services server listens on",
        ] {
            if let Some(i) = low.find(marker) {
                let rest = line[i + marker.len()..].trim();
                let addr = rest
                    .split_whitespace()
                    .next()
                    .unwrap_or(rest)
                    .trim_end_matches([':', ',', '.', ';']);
                d.external = !is_loopback(addr) || low.contains("other computers");
                d.listening = Some(addr.to_string());
            }
        }
        if d.file_version.is_none() {
            d.file_version = number_after(line, "FileVersion:", |c| c.is_ascii_digit() || c == '.');
        }
        if d.build.is_none() {
            d.build = number_after(line, "Build(", |c| c.is_ascii_digit());
        }
    }
    d
}

pub fn is_loopback(addr: &str) -> bool {
    let host = addr
        .rsplit_once(':')
        .map(|(h, _)| h)
        .unwrap_or(addr)
        .trim_matches(['[', ']']);
    host.starts_with("127.") || host == "localhost" || host == "::1"
}

/// The loopback address of a service this computer's game opened, whatever interface it listens on.
pub fn local_address(addr: &str) -> Option<String> {
    let (host, port) = addr.rsplit_once(':')?;
    let port: u16 = port.parse().ok()?;
    match host.trim_matches(['[', ']']) {
        h if is_loopback(addr) => Some(format!("{h}:{port}")),
        _ => Some(format!("127.0.0.1:{port}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_session_where_the_service_starts() {
        let log = "<2026-11-21T10:00:00.000Z> FileVersion: 5.0.202.22326\n\
            <…> BackupNameAttachment=\" Build(13260598) 21 Nov 26 (10 00 00)\"\n\
            [User CFG ] server.game.telemetry.enabled=true\n\
            [User CFG ] server.game.telemetry.trigger.actions.enabled=true\n\
            <Register Service> Service 'sc.game.telemetry.v1.GameTelemetryService' registered\n\
            <GameTelemetry> Local services server is running on 127.0.0.1:2942\n\
            Initializing game telemetry component of local player\n";
        let d = diagnose(log);
        assert_eq!(d.cfg_enabled, Some(true));
        assert_eq!(d.cfg_actions, Some(true));
        assert!(d.registered && d.component);
        assert_eq!(d.listening.as_deref(), Some("127.0.0.1:2942"));
        assert_eq!(d.file_version.as_deref(), Some("5.0.202.22326"));
        assert_eq!(d.build.as_deref(), Some("13260598"));
    }

    #[test]
    fn a_build_that_reads_the_line_but_never_starts_the_service() {
        let d = diagnose("[User CFG ] server.game.telemetry.enabled=true\nInitializing game telemetry component of local player\n");
        assert_eq!(d.cfg_enabled, Some(true));
        assert!(d.component && !d.registered && d.listening.is_none());
    }

    #[test]
    fn the_external_access_of_the_options_is_seen() {
        let d = diagnose("<GameTelemetry> Local services server is running on 0.0.0.0:2942\n");
        assert!(d.external);
        assert_eq!(
            local_address(d.listening.as_deref().unwrap()).as_deref(),
            Some("127.0.0.1:2942")
        );
        let d = diagnose("Local services server listens on 192.168.1.20:2950: other computers on the network can read telemetry\n");
        assert!(d.external);
        assert_eq!(d.listening.as_deref(), Some("192.168.1.20:2950"));
        assert_eq!(
            local_address("192.168.1.20:2950").as_deref(),
            Some("127.0.0.1:2950")
        );
        let d = diagnose("Local services server is running on 127.0.0.1:2942\n");
        assert!(!d.external);
        assert_eq!(
            local_address("127.0.0.1:2942").as_deref(),
            Some("127.0.0.1:2942")
        );
    }

    #[test]
    fn no_log_no_line() {
        let d = diagnose("");
        assert!(!d.has_log);
        assert_eq!(d.cfg_enabled, None);
    }
}
