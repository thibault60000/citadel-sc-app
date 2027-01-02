//! What the player wears and holds, read in Game.log because the telemetry does not report it.
use crate::game_text::between;
use serde::Serialize;

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum HelmetWhere {
    #[default]
    On,
    Hook,
    Hand,
    Off,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Worn {
    /// Attachment port, as the game names it (`Armor_Helmet`, `backpack`, `wep_stocked_2`).
    pub port: String,
    /// Item class, as the game names it (`volt_rifle_energy_01_black01`).
    pub cls: String,
    /// Slot a weapon was drawn from, while it is in hand.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub home: Option<String>,
    /// Mounted attachments, as `port:class`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub parts: Vec<String>,
    #[serde(skip)]
    id: String,
}

#[derive(Default)]
pub struct Gear {
    body: String,
    worn: Vec<Worn>,
    helmet_id: Option<String>,
    helmet_where: HelmetWhere,
    /// The log lists a weapon's attachments right after the weapon, without naming it.
    last_weapon: Option<String>,
}

/// Entity ids of the main menu's character start with this.
const MENU_ID: &str = "2000000002";

const HAND: &str = "weapon_attach_hand_";

const WEAPON_PARTS: [&str; 6] = [
    "optics_attach",
    "underbarrel_attach",
    "barrel_attach",
    "magazine_attach",
    "module_attach",
    "canister_attach",
];

// `magazine_attach` is the magazine in the gun. Spare ones are numbered (`magazine_attach_1`).
const KEPT_PREFIXES: [&str; 12] = [
    "Armor_",
    "Backpack_",
    "wep_",
    HAND,
    "utility_attach_",
    "magazine_attach_",
    "medPen_attach_",
    "oxyPen_attach_",
    "grenade_attach_",
    "gadget_attach_",
    "Clothing_",
    "helmethook",
];

fn is_kept(port: &str) -> bool {
    port == "backpack"
        || port == "Hair_ItemPort"
        || KEPT_PREFIXES.iter().any(|p| port.starts_with(p))
}

fn is_weapon_port(port: &str) -> bool {
    port.starts_with("wep_") || port.starts_with("utility_attach_") || port.starts_with(HAND)
}

/// Whether a line is about the player, or could be while their handle is unknown.
fn names_player(line: &str, me: Option<&str>, open: &str, close: &str) -> bool {
    let Some(me) = me else { return true };
    // The case of a handle can differ between the login lines and the attachment lines.
    let needle = format!("{open}{me}{close}").to_ascii_lowercase();
    line.to_ascii_lowercase().contains(&needle)
}

impl Gear {
    /// `me` is the player's handle: the log also tells about other players.
    pub fn line(&mut self, s: &str, me: Option<&str>) {
        if s.contains("<AttachmentReceived>") {
            if names_player(s, me, "Player[", "]") {
                self.attachment(s);
            }
        } else if s.contains("<StoreItem>") {
            if names_player(s, me, "by '", "'") {
                self.stored(s);
            }
        } else if s.contains("CSCActorCorpseUtils::")
            && !self.body.is_empty()
            && s.contains(&format!("body_01_noMagicPocket_{} ", self.body))
        {
            self.worn.clear();
            self.helmet_id = None;
            self.helmet_where = HelmetWhere::Off;
            self.last_weapon = None;
        }
    }

    fn attachment(&mut self, line: &str) {
        let (Some(item), Some(port)) = (
            between(line, "Attachment[", ']'),
            between(line, " Port[", ']'),
        ) else {
            return;
        };
        let fields: Vec<&str> = item.split(", ").collect();
        let [_, cls, id] = fields[..] else { return };
        // Placeholders of the engine, not items.
        if cls == "Default"
            || (line.contains("Status[local]") && cls.eq_ignore_ascii_case("default"))
        {
            return;
        }
        if port == "Body_ItemPort" {
            self.new_body(id);
            return;
        }
        if self.body.starts_with(MENU_ID) {
            return;
        }
        self.track_helmet(id, port);
        if WEAPON_PARTS.contains(&port) {
            self.weapon_part(cls, id, port);
        } else {
            self.item(cls, id, port);
        }
    }

    /// The log names the body first, then everything it wears.
    fn new_body(&mut self, id: &str) {
        if id.starts_with(MENU_ID) {
            self.worn.clear();
        } else if self.body != id {
            self.worn.clear();
            self.helmet_id = None;
            self.last_weapon = None;
        }
        self.body = id.to_string();
    }

    fn track_helmet(&mut self, id: &str, port: &str) {
        if port == "Armor_Helmet" {
            self.helmet_id = Some(id.to_string());
            self.helmet_where = HelmetWhere::On;
        } else if self.helmet_id.as_deref() == Some(id) {
            self.helmet_where = if port.starts_with("helmethook") {
                HelmetWhere::Hook
            } else if port.starts_with(HAND) {
                HelmetWhere::Hand
            } else {
                HelmetWhere::Off
            };
        }
    }

    fn weapon_part(&mut self, cls: &str, id: &str, port: &str) {
        // A spare magazine loaded into the gun leaves its slot.
        self.worn.retain(|w| w.id != id);
        if port == "magazine_attach" {
            return;
        }
        let Some(weapon) = self
            .last_weapon
            .as_deref()
            .and_then(|id| self.worn.iter_mut().find(|w| w.id == id))
        else {
            return;
        };
        let part = format!("{port}:{cls}");
        if !weapon.parts.contains(&part) {
            weapon.parts.push(part);
        }
    }

    fn item(&mut self, cls: &str, id: &str, port: &str) {
        let previous = self.worn.iter().find(|w| w.id == id).cloned();
        self.worn.retain(|w| w.id != id && w.port != port);
        if !is_kept(port) {
            return;
        }
        let (home, parts) = match previous {
            Some(old) if !port.starts_with(HAND) => (None, old.parts),
            Some(old) if old.port.starts_with(HAND) => (old.home, old.parts),
            Some(old) => (Some(old.port), old.parts),
            None => (None, Vec::new()),
        };
        if is_weapon_port(port) {
            self.last_weapon = Some(id.to_string());
        }
        self.worn.push(Worn {
            port: port.to_string(),
            cls: cls.to_string(),
            home,
            parts,
            id: id.to_string(),
        });
    }

    /// Reads `store '<name>' [<id>] by '<player>'`.
    fn stored(&mut self, line: &str) {
        let Some(id) = between(line, "' [", ']') else {
            return;
        };
        if self.helmet_id.as_deref() == Some(id) {
            self.helmet_where = HelmetWhere::Off;
        }
        self.worn.retain(|w| w.id != id);
    }

    pub fn now(&self) -> Vec<Worn> {
        self.worn.clone()
    }

    pub fn helmet_where(&self) -> HelmetWhere {
        if self.worn.iter().any(|w| w.port == "Armor_Helmet") {
            HelmetWhere::On
        } else if self.helmet_id.is_some() {
            self.helmet_where
        } else if self.worn.is_empty() {
            // Nothing seen yet: assume it is on rather than raise a false alarm.
            HelmetWhere::On
        } else {
            HelmetWhere::Off
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ME: Option<&str> = Some("The_Player");

    fn put(who: &str, cls: &str, id: &str, status: &str, port: &str) -> String {
        format!("[Notice] <AttachmentReceived> Player[{who}] Attachment[{cls}_{id}, {cls}, {id}] Status[{status}] Port[{port}] Elapsed[4246.213867] [Team_CoreGameplayFeatures][Inventory]")
    }

    fn mine(g: &mut Gear, cls: &str, id: &str, port: &str) {
        g.line(&put("The_Player", cls, id, "persistent", port), ME);
    }

    fn dressed() -> Gear {
        let mut g = Gear::default();
        mine(
            &mut g,
            "body_01_noMagicPocket",
            "989612511064",
            "Body_ItemPort",
        );
        mine(&mut g, "fta_medium_helmet_01_05_11", "1", "Armor_Helmet");
        mine(&mut g, "crlf_consumable_healing_01", "2", "medPen_attach_1");
        mine(&mut g, "volt_rifle_energy_01_black01", "3", "wep_stocked_3");
        mine(&mut g, "volt_rifle_energy_01_mag", "4", "magazine_attach");
        mine(&mut g, "volt_rifle_energy_01_mag", "5", "magazine_attach_1");
        mine(&mut g, "hair_60", "6", "Hair_ItemPort");
        g
    }

    fn at(g: &Gear, port: &str) -> Option<String> {
        g.now().into_iter().find(|w| w.port == port).map(|w| w.cls)
    }

    #[test]
    fn keeps_worn_items_and_spares_only() {
        let ports: Vec<String> = dressed().now().into_iter().map(|w| w.port).collect();
        assert_eq!(
            ports,
            [
                "Armor_Helmet",
                "medPen_attach_1",
                "wep_stocked_3",
                "magazine_attach_1",
                "Hair_ItemPort"
            ]
        );
    }

    #[test]
    fn keeps_clothes_and_grenades() {
        let mut g = dressed();
        mine(&mut g, "gsb_boots_03_01_01", "20", "Clothing_Feet");
        mine(&mut g, "behr_gren_frag_01", "21", "grenade_attach_1");
        mine(
            &mut g,
            "Shared_Scalp_Unified",
            "22",
            "Universal_Scalp_ItemPort",
        );
        assert_eq!(
            at(&g, "Clothing_Feet").as_deref(),
            Some("gsb_boots_03_01_01")
        );
        assert_eq!(
            at(&g, "grenade_attach_1").as_deref(),
            Some("behr_gren_frag_01")
        );
        assert_eq!(at(&g, "Universal_Scalp_ItemPort"), None);
    }

    #[test]
    fn tracks_undersuit_backpack_modules_and_non_persistent_status() {
        let mut g = dressed();
        g.line(
            &put(
                "The_Player",
                "rsi_odyssey_undersuit_01",
                "10",
                "active",
                "Armor_Undersuit",
            ),
            ME,
        );
        g.line(
            &put(
                "The_Player",
                "qrt_combat_medium_backpack_01",
                "11",
                "active",
                "backpack",
            ),
            ME,
        );
        mine(&mut g, "grin_multitool_01", "12", "utility_attach_1");
        mine(&mut g, "grin_multitool_tractor_01", "13", "module_attach");
        assert_eq!(
            at(&g, "Armor_Undersuit").as_deref(),
            Some("rsi_odyssey_undersuit_01")
        );
        assert_eq!(
            at(&g, "backpack").as_deref(),
            Some("qrt_combat_medium_backpack_01")
        );
        let tool = g
            .now()
            .into_iter()
            .find(|w| w.port == "utility_attach_1")
            .unwrap();
        assert_eq!(tool.parts, vec!["module_attach:grin_multitool_tractor_01"]);
    }

    #[test]
    fn a_drawn_gun_remembers_its_slot() {
        let mut g = dressed();
        let gun = "volt_rifle_energy_01_black01";
        mine(&mut g, gun, "3", "weapon_attach_hand_right");
        let in_hand = g
            .now()
            .into_iter()
            .find(|w| w.port == "weapon_attach_hand_right")
            .unwrap();
        assert_eq!(in_hand.cls, gun);
        assert_eq!(in_hand.home.as_deref(), Some("wep_stocked_3"));
        assert_eq!(at(&g, "wep_stocked_3"), None);
        mine(&mut g, gun, "3", "wep_stocked_3");
        assert_eq!(at(&g, "weapon_attach_hand_right"), None);
        assert_eq!(at(&g, "wep_stocked_3").as_deref(), Some(gun));
    }

    #[test]
    fn a_magazine_loaded_in_the_gun_leaves_its_slot() {
        let mut g = dressed();
        mine(&mut g, "volt_rifle_energy_01_mag", "5", "magazine_attach");
        assert_eq!(at(&g, "magazine_attach_1"), None);
    }

    #[test]
    fn tracks_where_the_helmet_is() {
        let mut g = dressed();
        assert_eq!(g.helmet_where(), HelmetWhere::On);
        mine(
            &mut g,
            "fta_medium_helmet_01_05_11",
            "1",
            "helmethook_attach",
        );
        assert_eq!(at(&g, "Armor_Helmet"), None);
        assert!(at(&g, "helmethook_attach").is_some());
        assert_eq!(g.helmet_where(), HelmetWhere::Hook);
        mine(&mut g, "fta_medium_helmet_01_05_11", "1", "Armor_Helmet");
        assert_eq!(g.helmet_where(), HelmetWhere::On);
        mine(&mut g, "cds_armor_heavy_helmet_01", "9", "Armor_Helmet");
        assert_eq!(
            at(&g, "Armor_Helmet").as_deref(),
            Some("cds_armor_heavy_helmet_01")
        );
        assert_eq!(g.now().len(), 5);
    }

    #[test]
    fn an_item_the_player_stores_is_gone() {
        let mut g = dressed();
        let store = |who: &str| {
            format!("[Notice] <StoreItem> Request[6] store 'fta_medium_helmet_01_05_11_1' [1] by '{who}' [204767876827] To Inventory[INVALID] Class[fta_medium_helmet_01_05_11] Rank[a] ItemsCount[3]")
        };
        g.line(&store("Some_Friend"), ME);
        assert!(at(&g, "Armor_Helmet").is_some());
        g.line(&store("The_Player"), ME);
        assert!(at(&g, "Armor_Helmet").is_none());
        assert_eq!(g.helmet_where(), HelmetWhere::Off);
    }

    #[test]
    fn ignores_other_players_and_placeholders() {
        let mut g = dressed();
        let before = g.now();
        g.line(
            &put(
                "Some_Friend",
                "klwe_pistol_energy_01",
                "70",
                "persistent",
                "weapon_attach_hand_right",
            ),
            ME,
        );
        g.line(
            &put("The_Player", "Default", "18619", "local", "Armor_Helmet"),
            ME,
        );
        g.line(
            "[Notice] <AttachmentReceived> Player[The_Player] Attachment[",
            ME,
        );
        assert_eq!(g.now(), before);
    }

    #[test]
    fn the_menu_character_and_a_corpse_wear_nothing() {
        let mut g = dressed();
        let corpse = |id: &str| {
            format!("[Notice] <Adding non kept item [CSCActorCorpseUtils::PopulateItemPortForItemRecoveryEntitlement]> Item 'body_01_noMagicPocket_{id} - Class(body_01_noMagicPocket)'")
        };
        g.line(&corpse("7"), ME);
        assert_eq!(g.now().len(), 5);
        g.line(&corpse("989612511064"), ME);
        assert!(g.now().is_empty());
        let mut g = dressed();
        mine(
            &mut g,
            "body_01_noMagicPocket",
            "200000000218",
            "Body_ItemPort",
        );
        mine(
            &mut g,
            "rsi_odyssey_undersuit_helmet_01_01_01",
            "200000000220",
            "Armor_Helmet",
        );
        assert!(g.now().is_empty());
    }
}
