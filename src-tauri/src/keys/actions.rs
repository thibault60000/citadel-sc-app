pub(super) struct ActionDef {
    pub(super) name: &'static str,
    pub(super) default_key: &'static str,
    /// Some actions only trigger on a long press, such as master mode or the radar ping.
    pub(super) hold_ms: u64,
    /// Another action name in actionmaps.xml to try when this one is not rebound.
    pub(super) alt_xml: Option<&'static str>,
    /// Chat command to send when no key is bound.
    pub(super) chat_cmd: Option<&'static str>,
}

const fn act(name: &'static str, default_key: &'static str) -> ActionDef {
    ActionDef {
        name,
        default_key,
        hold_ms: 40,
        alt_xml: None,
        chat_cmd: None,
    }
}

const fn act_hold(
    name: &'static str,
    default_key: &'static str,
    hold_ms: u64,
    alt_xml: Option<&'static str>,
) -> ActionDef {
    ActionDef {
        name,
        default_key,
        hold_ms,
        alt_xml,
        chat_cmd: None,
    }
}

const fn emote(name: &'static str, chat_cmd: &'static str) -> ActionDef {
    ActionDef {
        name,
        default_key: "",
        hold_ms: 40,
        alt_xml: None,
        chat_cmd: Some(chat_cmd),
    }
}

/// The only actions that can be sent, with the default keys of defaultProfile.xml in Star Citizen 4.10.
pub(super) const DEFAULTS: &[ActionDef] = &[
    act("v_power_toggle", "u"),
    act("v_power_set_on", "u"),
    act("v_power_toggle_thrusters", "i"),
    act("v_power_toggle_shields", "o"),
    act("v_power_toggle_weapons", "p"),
    act("v_flightready", "ralt+r"),
    act("v_toggle_landing_system", "n"),
    act("v_vtol_toggle", "k"),
    act("v_ifcs_vector_decoupling_toggle", "c"),
    act("v_lights", "l"),
    act("v_light_amplification_toggle", "ralt+l"),
    act_hold(
        "v_master_mode_cycle",
        "b",
        520,
        Some("v_master_mode_cycle_long"),
    ),
    act_hold("v_weapon_countermeasure_decoy_launch", "h", 120, None),
    act("v_weapon_countermeasure_noise_launch", "j"),
    act_hold("v_invoke_ping", "tab", 160, None),
    act("v_atc_request", "lalt+n"),
    act("v_target_hail", "9"),
    act("v_toggle_docking_request", "ralt+n"),
    act("v_open_all_doors", ""),
    act("v_close_all_doors", ""),
    act("v_lock_all_doors", ""),
    act("v_unlock_all_doors", ""),
    act("v_weapon_gimbals_state_toggle", "g"),
    act_hold(
        "v_set_mining_mode",
        "m",
        40,
        Some("v_cycle_industrial_mode"),
    ),
    act_hold(
        "v_set_salvage_mode",
        "m",
        40,
        Some("v_cycle_industrial_mode"),
    ),
    act("v_toggle_mining_laser_type", ""),
    act("v_engineering_assignment_weapons_increase", "f5"),
    act("v_engineering_assignment_engine_increase", "f6"),
    act("v_engineering_assignment_shields_increase", "f7"),
    act("v_engineering_assignment_reset", "f8"),
    act("mobiglas", "f1"),
    act("v_starmap", "f2"),
    act("toggle_contact", "f11"),
    act("toggle_chat", "f12"),
    act("toggleAttachHelmet", "lalt+h"),
    act("toggleEquipHelmet", "ralt+h"),
    emote("emote_wave", "/wave"),
    emote("emote_salute", "/salute"),
    emote("emote_point", "/point"),
    emote("emote_cheer", "/cheer"),
    emote("emote_clap", "/clap"),
    emote("emote_dance", "/dance"),
];

/// Maps the ids saved by older layouts to the game's action names.
pub(super) fn canonical_action(action: &str) -> &str {
    match action {
        "v_comms_hail" => "v_target_hail",
        "v_docking_toggle" => "v_toggle_docking_request",
        "v_scanning_trigger_ping" => "v_invoke_ping",
        "v_doors_open_all" => "v_open_all_doors",
        "v_doors_close_all" => "v_close_all_doors",
        "v_doors_lock_all" => "v_lock_all_doors",
        "v_doors_unlock_all" => "v_unlock_all_doors",
        "v_weapon_gimbal_mode" => "v_weapon_gimbals_state_toggle",
        "v_mining_toggle" => "v_set_mining_mode",
        "v_salvage_toggle" => "v_set_salvage_mode",
        "v_light_amplification_on" => "v_light_amplification_toggle",
        "v_engineering_assignment_engines_increase" => "v_engineering_assignment_engine_increase",
        "pc_mobiglas" => "mobiglas",
        "pc_starmap" => "v_starmap",
        "pc_comms" => "toggle_contact",
        "pc_chat_toggle" => "toggle_chat",
        "pc_helmet_toggle" => "toggleAttachHelmet",
        _ => action,
    }
}
