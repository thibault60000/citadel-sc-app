//! The player's injuries, read in Game.log. The telemetry has one health figure for the whole body, while the
//! log names the injured part and the medical bed tier that heals it.
//!
//! Every body has an entity id that stays the same between sessions, and injuries belong to a body.
use crate::game;
use crate::game_text::strip_tags;
use serde::Serialize;
use std::collections::HashMap;
use std::path::Path;

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Part {
    Head,
    Torso,
    LeftArm,
    RightArm,
    LeftLeg,
    RightLeg,
}

/// Names used by the log itself, whatever the game's language.
const PARTS: [(&str, Part); 6] = [
    ("head", Part::Head),
    ("torso", Part::Torso),
    ("leftArm", Part::LeftArm),
    ("rightArm", Part::RightArm),
    ("leftLeg", Part::LeftLeg),
    ("rightLeg", Part::RightLeg),
];

/// The on-screen warning is translated. These are the words of the game and of its usual translations.
const WORDS: [(&str, [&str; 6]); 5] = [
    (
        "en",
        [
            "head",
            "torso",
            "left arm",
            "right arm",
            "left leg",
            "right leg",
        ],
    ),
    (
        "fr",
        [
            "tête",
            "torse",
            "bras gauche",
            "bras droit",
            "jambe gauche",
            "jambe droite",
        ],
    ),
    (
        "de",
        [
            "kopf",
            "oberkörper",
            "linker arm",
            "rechter arm",
            "linkes bein",
            "rechtes bein",
        ],
    ),
    (
        "es",
        [
            "cabeza",
            "torso",
            "brazo izquierdo",
            "brazo derecho",
            "pierna izquierda",
            "pierna derecha",
        ],
    ),
    (
        "it",
        [
            "testa",
            "busto",
            "braccio sinistro",
            "braccio destro",
            "gamba sinistra",
            "gamba destra",
        ],
    ),
];

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Wound {
    pub part: Part,
    /// Medical bed tier required: 1 is the most severe injury, 3 the lightest.
    pub tier: u8,
    pub at: u64,
}

pub struct Wounds {
    words: HashMap<String, Part>,
    /// Entity id of the player's current body, empty until the log names it.
    body: String,
    bodies: HashMap<String, Vec<Wound>>,
}

impl Default for Wounds {
    fn default() -> Self {
        let mut words = HashMap::new();
        for (_, list) in WORDS {
            for (word, (_, part)) in list.iter().zip(PARTS) {
                words.insert(word.to_string(), part);
            }
        }
        Wounds {
            words,
            body: String::new(),
            bodies: HashMap::new(),
        }
    }
}

/// Body part names of the translations the player installed.
pub fn translated_parts(dir: &Path) -> Vec<(String, Part)> {
    const KEY: &str = "hud_actorStatus_injuryWarning_bodyPart_";
    let mut out = vec![];
    for text in game::installed_texts(dir) {
        for line in text.lines() {
            let Some((key, word)) = line.strip_prefix(KEY).and_then(|l| l.split_once('=')) else {
                continue;
            };
            // A key may carry a flag, as in `head,P=Tête`.
            let key = key.split(',').next().unwrap_or(key);
            if let Some((_, part)) = PARTS.iter().find(|(name, _)| *name == key) {
                out.push((plain(word), *part));
            }
        }
    }
    out
}

fn plain(s: &str) -> String {
    strip_tags(s).to_lowercase()
}

impl Wounds {
    pub fn learn(&mut self, words: Vec<(String, Part)>) {
        self.words
            .extend(words.into_iter().filter(|(w, _)| !w.is_empty()));
    }

    /// Reads a notification such as `Severe Injury Detected - Head - Tier 1 Treatment Required`.
    pub fn notice(&mut self, text: &str, at: u64) {
        let text = plain(text.split('"').next().unwrap_or(text));
        let bits: Vec<&str> = text.split(" - ").map(str::trim).collect();
        let [_, place, bed] = bits[..] else { return };
        let Some(part) = self.words.get(place).copied() else {
            return;
        };
        let mut digits = bed.chars().filter(char::is_ascii_digit);
        let tier = match (digits.next(), digits.next()) {
            (Some(d @ '1'..='3'), None) => d as u8 - b'0',
            _ => return,
        };
        let list = self.bodies.entry(self.body.clone()).or_default();
        match list.iter_mut().find(|w| w.part == part) {
            // A lighter injury on the same part does not replace a worse one.
            Some(w) => {
                *w = Wound {
                    part,
                    tier: tier.min(w.tier),
                    at,
                }
            }
            None => list.push(Wound { part, tier, at }),
        }
        list.sort_by_key(|w| (w.tier, w.part as u8));
    }

    /// Reads any other log line. `me` is the player's handle: the log also tells about other players.
    pub fn line(&mut self, s: &str, me: Option<&str>) {
        if s.contains("<MED BED HEAL>") {
            let mine = me.is_some_and(|m| s.contains(&format!("Actor: {m} ")));
            if !mine || !s.contains("surgery event Success") {
                return;
            }
            if let Some(list) = self.bodies.get_mut(&self.body) {
                list.retain(|w| {
                    !PARTS
                        .iter()
                        .any(|(name, p)| *p == w.part && s.contains(&format!("{name}: true")))
                });
            }
        } else if s.contains("<AttachmentReceived>") && s.contains("Port[Body_ItemPort]") {
            if !me.is_none_or(|m| s.contains(&format!("Player[{m}]"))) {
                return;
            }
            if let Some(id) = body_in(s) {
                // Injuries seen before the log named the body belong to it.
                if self.body.is_empty() {
                    if let Some(list) = self.bodies.remove("") {
                        self.bodies.insert(id.clone(), list);
                    }
                }
                self.body = id;
            }
        } else if s.contains("CSCActorCorpseUtils::") {
            if let Some(id) = body_in(s) {
                self.bodies.remove(&id);
            }
        }
    }

    /// Injuries of the current body received after `dead_at`, the player's last death.
    pub fn now(&self, dead_at: u64) -> Vec<Wound> {
        let list = self.bodies.get(&self.body).cloned().unwrap_or_default();
        list.into_iter().filter(|w| w.at > dead_at).collect()
    }
}

/// Entity id at the end of `body_01_noMagicPocket_989612511064`.
fn body_in(s: &str) -> Option<String> {
    const BODY: &str = "body_01_noMagicPocket_";
    let id: String = s[s.find(BODY)? + BODY.len()..]
        .chars()
        .take_while(char::is_ascii_digit)
        .collect();
    (!id.is_empty()).then_some(id)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ME: Option<&str> = Some("The_Player");
    const MINE: &str = "[Notice] <AttachmentReceived> Player[The_Player] Attachment[body_01_noMagicPocket_989612511064, body_01_noMagicPocket, 989612511064] Status[persistent] Port[Body_ItemPort] Elapsed[273.02] [Team_CoreGameplayFeatures][Inventory]";

    fn corpse(id: &str) -> String {
        format!("[Notice] <Adding non kept item [CSCActorCorpseUtils::PopulateItemPortForItemRecoveryEntitlement]> Item 'body_01_noMagicPocket_{id} - Class(body_01_noMagicPocket) - Context(Streamable Runtime-spawned) - Socpak()', Recorded data is: Port Name 'Body_ItemPort', Class GUID: 'dbaa', KeptId: '{id}'")
    }

    fn bed(who: &str, how: &str) -> String {
        format!("[Notice] <MED BED HEAL> Actor: {who} (Non-Authoritative CLIENT: The_Player) | [CEntityComponentMedBed::HandleComponentEvent:1101] | -> Perform surgery event {how}, med bed name: Bed_Single_Medical_Instance_Hospital_SOO003, vehicle name: none, head: true torso: false leftArm: true rightArm: false leftLeg: false rightLeg: false [Team_ActorFeatures][Actor]")
    }

    fn hurt() -> Wounds {
        let mut w = Wounds::default();
        w.line(MINE, ME);
        w.notice(
            "Minor Injury Detected - Left arm - Tier 3 Treatment Required : \" [20] to queue.",
            10,
        );
        w.notice(
            "Severe Injury Detected - Head - Tier 1 Treatment Required : \" [51] to queue.",
            20,
        );
        w.notice(
            "Moderate Injury Detected - Right Leg - Tier 2 Treatment Required : \" [52] to queue.",
            30,
        );
        w
    }

    fn told(w: &Wounds) -> Vec<(Part, u8)> {
        w.now(0).iter().map(|x| (x.part, x.tier)).collect()
    }

    #[test]
    fn lists_the_worst_injuries_first() {
        assert_eq!(
            told(&hurt()),
            [(Part::Head, 1), (Part::RightLeg, 2), (Part::LeftArm, 3)]
        );
    }

    #[test]
    fn reads_the_warning_in_every_language_and_through_the_games_tags() {
        for (_, words) in WORDS {
            for (word, (_, part)) in words.iter().zip(PARTS) {
                let mut w = Wounds::default();
                w.notice(&format!("<EM4>??? - {word} - ??? 2 ???</EM4>: \" [1]"), 1);
                assert_eq!(told(&w), [(part, 2)], "{word}");
            }
        }
        let mut w = Wounds::default();
        w.notice(
            "Blessure Grave DÉtectÉe - Bras droit - Traitement Niv. 1 requis: \" [3]",
            1,
        );
        assert_eq!(told(&w), [(Part::RightArm, 1)]);
    }

    #[test]
    fn learns_the_words_of_the_translation_installed() {
        let dir = std::env::temp_dir().join(format!("citadelle-wounds-{}", std::process::id()));
        let loc = dir.join("Data/Localization/polish");
        std::fs::create_dir_all(&loc).unwrap();
        std::fs::write(
            loc.join("global.ini"),
            "\u{feff}a=b\r\nhud_actorStatus_injuryWarning_bodyPart_head=Głowa\r\nhud_actorStatus_injuryWarning_bodyPart_leftLeg,P=Lewa noga\r\n",
        )
        .unwrap();
        let mut w = Wounds::default();
        w.notice("Poważne - Głowa - Poziom 1: \" [3]", 1);
        assert!(told(&w).is_empty());
        w.learn(translated_parts(&dir));
        w.notice("Poważne - Głowa - Poziom 1: \" [3]", 1);
        w.notice("Lekkie - Lewa noga - Poziom 3: \" [4]", 1);
        assert_eq!(told(&w), [(Part::Head, 1), (Part::LeftLeg, 3)]);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn other_notices_are_not_injuries() {
        let mut w = Wounds::default();
        for text in [
            "Entering Armistice Zone - Combat Prohibited: \" [1]",
            "Medical Device - Modes: Toggle to the Advanced Mode - 3: \" [2]",
            "No Injury Detected - Head - : \" [3]",
            "Optic - Head - Zoom 12: \" [4]",
        ] {
            w.notice(text, 1);
        }
        assert!(told(&w).is_empty());
    }

    #[test]
    fn a_lighter_injury_keeps_the_worst() {
        let mut w = hurt();
        w.notice(
            "Minor Injury Detected - Head - Tier 3 Treatment Required",
            40,
        );
        w.notice(
            "Severe Injury Detected - Left arm - Tier 1 Treatment Required",
            50,
        );
        assert_eq!(
            told(&w),
            [(Part::Head, 1), (Part::LeftArm, 1), (Part::RightLeg, 2)]
        );
    }

    #[test]
    fn a_bed_heals_the_parts_it_names_for_the_player_only() {
        let mut w = hurt();
        w.line(&bed("Some_Friend", "Success"), ME);
        w.line(&bed("The_Player", "Failed"), ME);
        assert_eq!(told(&w).len(), 3);
        w.line(&bed("The_Player", "Success"), ME);
        assert_eq!(told(&w), [(Part::RightLeg, 2)]);
    }

    #[test]
    fn only_the_players_own_death_clears_injuries() {
        let mut w = hurt();
        w.line(&corpse("989603832595"), ME);
        assert_eq!(told(&w).len(), 3);
        w.line(&corpse("989612511064"), ME);
        assert!(told(&w).is_empty());
        // A death reported by the telemetry only clears what came before it.
        let w = hurt();
        assert_eq!(w.now(20).len(), 1);
    }

    #[test]
    fn injuries_stay_with_their_body() {
        let mut w = hurt();
        // The main menu has a body of its own.
        w.line(&MINE.replace("989612511064", "200000000218"), ME);
        assert!(told(&w).is_empty());
        w.line(MINE, ME);
        assert_eq!(told(&w).len(), 3);
        w.line(
            &MINE
                .replace("The_Player", "Some_Friend")
                .replace("989612511064", "7"),
            ME,
        );
        assert_eq!(told(&w).len(), 3);
    }
}
