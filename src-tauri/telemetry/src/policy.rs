//! Which actions may be sent to the game, checked here whatever the window asks.
use serde::Serialize;

/// Never sent.
pub const BLOCKED: &[&str] = &["v_self_destruct"];

/// Sent only when the settings allow it and the player confirms each time.
pub const SENSITIVE: &[&str] = &[
    "v_eject",
    "v_emergency_exit",
    "v_power_set_off",
    "v_power_toggle",
    "v_open_all_doors",
    "v_toggle_all_doors",
    "v_unlock_all_doors",
    "v_unlock_all_ports",
    "v_toggle_all_doorlocks",
    "v_toggle_all_portlocks",
];

/// Shortest time between two actions.
pub const MIN_GAP_MS: u64 = 150;

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Refusal {
    Blocked,
    NotInCatalog,
    SensitiveDisabled,
    NeedsConfirmation,
    TooFast,
}

impl Refusal {
    pub fn code(self) -> &'static str {
        match self {
            Refusal::Blocked => "BLOCKED",
            Refusal::NotInCatalog => "NOT_IN_CATALOG",
            Refusal::SensitiveDisabled => "SENSITIVE_DISABLED",
            Refusal::NeedsConfirmation => "NEEDS_CONFIRMATION",
            Refusal::TooFast => "TOO_FAST",
        }
    }
}

pub struct Request<'a> {
    pub name: &'a str,
    pub catalog: &'a [String],
    pub sensitive_allowed: bool,
    pub confirmed: bool,
    pub since_last_ms: Option<u64>,
}

pub fn is_sensitive(name: &str) -> bool {
    SENSITIVE.contains(&name)
}

pub fn check(r: &Request) -> Result<(), Refusal> {
    if BLOCKED.contains(&r.name) {
        return Err(Refusal::Blocked);
    }
    if !r.catalog.iter().any(|a| a == r.name) {
        return Err(Refusal::NotInCatalog);
    }
    if is_sensitive(r.name) {
        if !r.sensitive_allowed {
            return Err(Refusal::SensitiveDisabled);
        }
        if !r.confirmed {
            return Err(Refusal::NeedsConfirmation);
        }
    }
    if r.since_last_ms.is_some_and(|ms| ms < MIN_GAP_MS) {
        return Err(Refusal::TooFast);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cat() -> Vec<String> {
        [
            "v_lights_on",
            "v_eject",
            "v_self_destruct",
            "v_power_set_off",
        ]
        .iter()
        .map(|s| s.to_string())
        .collect()
    }

    fn req<'a>(name: &'a str, catalog: &'a [String]) -> Request<'a> {
        Request {
            name,
            catalog,
            sensitive_allowed: false,
            confirmed: false,
            since_last_ms: None,
        }
    }

    #[test]
    fn the_self_destruct_is_never_sent_even_allowed_and_confirmed() {
        let c = cat();
        let r = Request {
            sensitive_allowed: true,
            confirmed: true,
            ..req("v_self_destruct", &c)
        };
        assert_eq!(check(&r), Err(Refusal::Blocked));
    }

    #[test]
    fn a_name_the_game_did_not_list_is_refused() {
        let c = cat();
        assert_eq!(check(&req("v_lights_off", &c)), Err(Refusal::NotInCatalog));
        assert_eq!(check(&req("rm -rf", &c)), Err(Refusal::NotInCatalog));
        assert_eq!(check(&req("v_lights_on", &c)), Ok(()));
    }

    #[test]
    fn a_sensitive_action_needs_the_setting_then_a_confirmation() {
        let c = cat();
        assert_eq!(check(&req("v_eject", &c)), Err(Refusal::SensitiveDisabled));
        let allowed = Request {
            sensitive_allowed: true,
            ..req("v_power_set_off", &c)
        };
        assert_eq!(check(&allowed), Err(Refusal::NeedsConfirmation));
        assert_eq!(
            check(&Request {
                confirmed: true,
                ..allowed
            }),
            Ok(())
        );
    }

    #[test]
    fn presses_too_close_together_are_refused() {
        let c = cat();
        assert_eq!(
            check(&Request {
                since_last_ms: Some(40),
                ..req("v_lights_on", &c)
            }),
            Err(Refusal::TooFast)
        );
        assert_eq!(
            check(&Request {
                since_last_ms: Some(400),
                ..req("v_lights_on", &c)
            }),
            Ok(())
        );
    }
}
