//! A simulated game: the same gRPC service, with a pilot whose ship lands, flies and jumps, and actions that change
//! the ship. Used by the tests and the `mock` example.
mod actions;
mod service;

pub use service::{serve, MockService};

use crate::schema::Schema;
use actions::{ACTIONS, AXES};
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Instant;

#[derive(Debug, Clone)]
pub struct MockOptions {
    pub fps: f64,
    /// `false` simulates 4.10, which has telemetry but answers UNIMPLEMENTED to actions.
    pub actions: bool,
    pub ship: &'static str,
    /// Required on every call when set.
    pub passphrase: Option<String>,
}

impl Default for MockOptions {
    fn default() -> Self {
        MockOptions {
            fps: 17.0,
            actions: true,
            ship: "AEGS_Avenger_Titan",
            passphrase: None,
        }
    }
}

#[derive(Debug, Clone)]
pub struct ShipState {
    pub lights: bool,
    pub gear_down: bool,
    pub nav: bool,
    pub power: bool,
    pub shields: bool,
    pub weapons: bool,
    pub engines: bool,
    pub decoupled: bool,
    pub gsafe: bool,
    pub proximity: bool,
    pub doors_locked: bool,
    pub limiter: bool,
    pub gimbals_locked: bool,
    pub staggered: bool,
    pub triggered: Vec<String>,
}

impl Default for ShipState {
    fn default() -> Self {
        ShipState {
            lights: false,
            gear_down: true,
            nav: false,
            power: true,
            shields: true,
            weapons: true,
            engines: true,
            decoupled: false,
            gsafe: true,
            proximity: true,
            doors_locked: false,
            limiter: true,
            gimbals_locked: true,
            staggered: false,
            triggered: vec![],
        }
    }
}

pub struct Mock {
    pub schema: Arc<Schema>,
    pub options: MockOptions,
    pub ship: Mutex<ShipState>,
    started: Instant,
    closed: AtomicBool,
}

impl Mock {
    pub fn new(schema: Schema, options: MockOptions) -> Arc<Self> {
        Arc::new(Mock {
            schema: Arc::new(schema),
            options,
            ship: Mutex::new(ShipState::default()),
            started: Instant::now(),
            closed: Default::default(),
        })
    }

    /// Applies an action to the ship and returns the game's status and message.
    pub fn apply(&self, name: &str) -> (&'static str, &'static str) {
        if !ACTIONS.iter().any(|(a, _)| *a == name) {
            return (
                "TRIGGER_GAME_ACTION_STATUS_UNKNOWN_ACTION",
                "unknown action",
            );
        }
        if AXES.contains(&name) {
            return (
                "TRIGGER_GAME_ACTION_STATUS_FILTERED",
                "axis actions are not allowed",
            );
        }
        let mut s = self.ship.lock().unwrap();
        s.triggered.push(name.to_string());
        match name {
            "v_lights" => s.lights = !s.lights,
            "v_lights_on" => s.lights = true,
            "v_lights_off" => s.lights = false,
            "v_deploy_landing_system" => s.gear_down = true,
            "v_retract_landing_system" => s.gear_down = false,
            "v_toggle_landing_system" => s.gear_down = !s.gear_down,
            "v_master_mode_set_nav" => s.nav = true,
            "v_master_mode_set_scm" => s.nav = false,
            "v_ifcs_vector_decoupling_on" => s.decoupled = true,
            "v_ifcs_vector_decoupling_off" => s.decoupled = false,
            "v_ifcs_gsafe_on" => s.gsafe = true,
            "v_ifcs_gsafe_off" => s.gsafe = false,
            "v_ifcs_proximity_assist_on" => s.proximity = true,
            "v_ifcs_proximity_assist_off" => s.proximity = false,
            "v_power_set_on" => s.power = true,
            "v_power_set_off" => s.power = false,
            "v_power_set_shields_on" => s.shields = true,
            "v_power_set_shields_off" => s.shields = false,
            "v_power_set_weapons_on" => s.weapons = true,
            "v_power_set_weapons_off" => s.weapons = false,
            "v_power_set_thrusters_on" => s.engines = true,
            "v_power_set_thrusters_off" => s.engines = false,
            "v_lock_all_doors" => s.doors_locked = true,
            "v_unlock_all_doors" => s.doors_locked = false,
            "v_speed_limiter_on" => s.limiter = true,
            "v_speed_limiter_off" => s.limiter = false,
            "v_weapon_gimbal_lock_toggle" => s.gimbals_locked = !s.gimbals_locked,
            "v_weapon_staggered_fire_toggle" => s.staggered = !s.staggered,
            // The game's own door actions fail too.
            "v_open_all_doors" | "v_close_all_doors" => {
                return ("TRIGGER_GAME_ACTION_STATUS_FAILED", "no doors")
            }
            _ => {}
        }
        ("TRIGGER_GAME_ACTION_STATUS_OK", "")
    }

    /// Frame number `seq`, at `t` seconds of a 90-second flight. Like the game, it leaves some sections out of most frames.
    pub fn frame(&self, seq: u64, t: f64) -> Value {
        let s = self.ship.lock().unwrap().clone();
        let phase = t % 90.0;
        let flying = (10.0..80.0).contains(&phase);
        let jumping = (35.0..55.0).contains(&phase);
        let speed = if !flying || jumping {
            0.0
        } else {
            120.0 + 60.0 * (t * 0.3).sin()
        };
        let deployed = |on: bool| {
            if on {
                "VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYED"
            } else {
                "VEHICLE_COMPONENT_DEPLOYMENT_STATE_RETRACTED"
            }
        };
        let avail = |on: bool| json!({ "enabled": true, "active": on });
        let mut qt = json!({ "state": if jumping { "QUANTUM_TRAVEL_STATE_TRAVELING" } else if flying { "QUANTUM_TRAVEL_STATE_IDLE" } else { "QUANTUM_TRAVEL_STATE_OFF" } });
        if jumping {
            let left = 55.0 - phase;
            qt["eta_seconds"] = json!(left);
            qt["remaining_distance_m"] = json!(left * 2.1e8);
            qt["spool_ratio"] = json!(1.0);
            qt["calibration_ratio"] = json!(1.0);
            qt["destination"] = json!({ "id": "Stanton2b", "display_name": "Daymar" });
        }
        let annunciator = |ok: bool, fault: &'static str| {
            if ok {
                "ANNUNCIATOR_STATE_NOMINAL"
            } else {
                fault
            }
        };
        let mut frame = json!({
            "header": { "sequence": seq, "game_time_unix_ms": crate::supervisor::now_ms() },
            "vehicle": { "state": {
                "name": format!("{}_877343717547", self.options.ship),
                "class_name": self.options.ship,
                "manufacturer": "Aegis Dynamics",
                "type": "VEHICLE_TYPE_SPACESHIP",
                "lights_enabled": s.lights,
                "annunciators": {
                    "pwr": annunciator(s.power, "ANNUNCIATOR_STATE_MAJOR_ON"),
                    "wpn": annunciator(s.weapons, "ANNUNCIATOR_STATE_MINOR_ON"),
                    "thr": "ANNUNCIATOR_STATE_NOMINAL",
                    "shld": annunciator(s.shields, "ANNUNCIATOR_STATE_MINOR_FLASHING"),
                    "cool": "ANNUNCIATOR_STATE_OFF",
                    "qdrv": annunciator(jumping, "ANNUNCIATOR_STATE_OFF"),
                    "radr": "ANNUNCIATOR_STATE_NOMINAL",
                    "prox": "ANNUNCIATOR_STATE_NOMINAL",
                    "hit": "ANNUNCIATOR_STATE_NOMINAL",
                    "misl": "ANNUNCIATOR_STATE_NOMINAL"
                },
                "flight": {
                    "state": { "is_landed": !flying, "gear": deployed(s.gear_down || !flying) },
                    "settings": {
                        "ifcs_coupled": avail(!s.decoupled),
                        "ifcs_g_safe": avail(s.gsafe),
                        "ifcs_esp": avail(true),
                        "ifcs_proximity_assist": avail(s.proximity),
                        "ifcs_cruise_mode": {},
                        "ifcs_speed_limiter": avail(s.limiter),
                        "ifcs_gravity_compensation": avail(true),
                        "ifcs_stability": avail(true),
                        "course_prediction": true
                    },
                    "instruments": {
                        "speed": speed,
                        "hydrogen_fuel": 0.98 - 0.4 * (phase / 90.0),
                        "quantum_fuel": if phase < 55.0 { 1.0 - 0.3 * ((phase - 35.0).max(0.0) / 20.0) } else { 0.7 },
                        "g_meter": { "current": if flying { 1.0 + 0.8 * (t * 0.7).sin().abs() } else { 1.0 }, "max": 3.4 },
                        "boost": { "reserves": 0.6 + 0.4 * (t * 0.2).cos().abs(), "engaged": flying && (t * 0.2).sin() > 0.9 },
                        "altitude": if flying && !jumping { 1200.0 + 600.0 * (t * 0.1).sin() } else { f32::MAX as f64 },
                        "radar_altitude": if flying { 800.0 + 400.0 * (t * 0.1).sin() } else { 4.48 },
                        "vertical_speed_indicator": if flying { 12.0 * (t * 0.1).cos() } else { 0.0 },
                        "atmospheric_density": if jumping { 0.0 } else { 1.2 },
                        "heading": (t * 8.0) % 360.0
                    }
                },
                "power": {
                    "powerplants": s.power, "engines": s.power && s.engines, "weapons": s.power && s.weapons,
                    "coolers": s.power, "life_support": s.power, "gravity_generators": s.power, "sensors": s.power,
                    "shield_generators": s.power && s.shields, "shield_emitters": s.power && s.shields
                },
                "shields": { "level": if s.shields { 0.9 } else { 0.0 }, "faces": [0.95, 0.88, 1.0, 0.76] },
                "health": 0.93,
                "master_mode": { "mode": if s.nav { "VEHICLE_MASTER_MODE_NAVIGATION" } else { "VEHICLE_MASTER_MODE_SCM" }, "spooled": true },
                "quantum_travel": qt
            }},
            "actor": {
                "vitals": {
                    "health": { "current": 100.0, "max": 100.0 },
                    "oxygen": { "current": 1.0, "max": 1.0 },
                    "hunger": { "current": 73.0 - phase / 30.0, "max": 100.0 },
                    "thirst": { "current": 39.5 - phase / 20.0, "max": 100.0 },
                    "body_temperature": { "current": 36.5, "max": 100.0 },
                    "heart_rate": 62.0 + 18.0 * (t * 0.05).sin().abs(),
                    "gravity": if jumping { 0.0 } else { 1.0 },
                    "pressure": 1.0
                },
                "state": {
                    "locomotion": "ACTOR_LOCOMOTION_STATE_SEATED",
                    "crew_role": "ACTOR_CREW_ROLE_PILOT",
                    "seat_name": format!("{}_SCItem_Seat_877343717560", self.options.ship),
                    "uec_balance": 1_254_300,
                    "operator_mode": if jumping { "ACTOR_OPERATOR_MODE_QUANTUM_NAVIGATION" } else { "ACTOR_OPERATOR_MODE_FLIGHT" },
                    "location": {
                        "hierarchy": [
                            { "id": "Stanton", "display_name": "Stanton" },
                            { "id": "Stanton2", "display_name": "Crusader" },
                            { "id": "Stanton2b", "display_name": "Daymar" }
                        ],
                        "jurisdiction": { "id": "crusader", "display_name": "Crusader Industries" },
                        "armistice_zone": !flying
                    },
                    "tracked_contract": { "revision": 3, "details": {
                        "contract_id": "c-1", "title": "Covalex Shipping: Local Delivery", "giver_name": "Covalex",
                        "current_objective": { "text": "Deliver the package to Shubin SMO-10" },
                        "objectives_completed": 1, "objectives_total": 3
                    }},
                    "crime_stat": 0,
                    "player_name": "Citizen"
                },
                "environment": { "external_temperature": if jumping { -270.0 } else { 21.0 }, "breathable_atmosphere": !jumping, "ambient_radiation_rate": 0.0 }
            }
        });
        if seq.is_multiple_of(5) {
            frame["weapons"] = json!({
                "settings": { "gimbals_locked": s.gimbals_locked, "staggered_fire": s.staggered },
                "preset_index": 1, "preset_name": "Group 1",
                "weapons": [
                    { "name": "KLWE_LaserRepeater_S2_1", "is_powered": s.weapons, "ready_to_fire": s.weapons, "contained_in_preset": true },
                    { "name": "KLWE_LaserRepeater_S2_2", "is_powered": s.weapons, "ready_to_fire": s.weapons, "contained_in_preset": true },
                    { "name": "BEHR_LaserCannon_S3_1", "is_powered": s.weapons, "ready_to_fire": false, "contained_in_preset": false }
                ],
                "countermeasures": [ { "type": "COUNTERMEASURE_TYPE_DECOY", "amount": 48 }, { "type": "COUNTERMEASURE_TYPE_NOISE", "amount": 5 } ]
            });
        }
        if seq.is_multiple_of(10) {
            frame["game"] = json!({
                "state": "GAME_STATE_IN_GAME", "game_mode": "SC_Default",
                "debug": { "fps": 58.0 + 6.0 * (t * 0.5).sin(), "frame_time_ms": 17.1, "main_thread_ms": 12.4, "render_thread_ms": 9.8, "gpu_ms": 14.2,
                    "vram": { "used_mb": 9120, "budget_mb": 12288 },
                    "network": { "ping_ms": 38.0, "packet_loss_percent": 0.0, "bits_per_second_in": 420_000, "bits_per_second_out": 64_000 },
                    "server": { "fps": 22.0, "min_frame_time_ms": 30.0, "max_frame_time_ms": 61.0, "hitch_count": 2 },
                    "shard_name": "EUW1-PTU-012" }
            });
        }
        if seq == 0 {
            frame["events"] =
                json!({ "events": [ { "type": "GAME_EVENT_TYPE_ACTOR_ENTER_SEAT" } ] });
        }
        frame
    }

    /// Ends the open streams, as when the game quits.
    pub fn close(&self) {
        self.closed.store(true, Ordering::Relaxed);
    }

    pub fn elapsed(&self) -> f64 {
        self.started.elapsed().as_secs_f64()
    }
}
