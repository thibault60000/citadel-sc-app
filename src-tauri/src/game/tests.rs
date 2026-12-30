use super::cfg::*;
use super::install::*;
use super::texts::*;
use super::*;
use serde_json::{json, Value};

/// The language user.cfg asks for (`g_language = french_(france)`).
fn cfg_language(dir: &Path) -> Option<String> {
    let text = read_lossy(&ci(dir, "user.cfg"))?;
    text.lines().find_map(|l| {
        let (key, value) = l.split_once('=')?;
        let value = value.trim();
        (key.trim().eq_ignore_ascii_case("g_language") && !value.is_empty())
            .then(|| value.to_string())
    })
}

/// Writes user.cfg as the old contract help did, and tells whether it created the file.
fn write_cfg(dir: &Path, folder: &str) -> std::io::Result<bool> {
    let p = ci(dir, "user.cfg");
    let existed = p.exists();
    let text = read_lossy(&p).unwrap_or_default();
    let mut lines: Vec<String> = text
        .lines()
        .filter(|l| !is_language_line(l))
        .map(String::from)
        .collect();
    while lines.last().is_some_and(|l| l.trim().is_empty()) {
        lines.pop();
    }
    lines.push(format!("g_language = {folder}"));
    lines.push("g_languageAudio = english".into());
    fs::write(&p, lines.join("\r\n") + "\r\n")?;
    Ok(!existed)
}

/// Installs a pack as the old contract help did.
fn install(dir: &Path, folder: &str, content: &str, meta: Value) -> Result<Value, String> {
    if !is_channel(dir) {
        return Err("not-a-game-folder".into());
    }
    if folder.is_empty() || folder.contains(['/', '\\', '.']) {
        return Err("bad-folder".into());
    }
    if let Some(old) = pack_info(dir) {
        if old["folder"].as_str() != Some(folder) {
            remove_help(dir)?;
        }
    }
    let loc = ci(&localization(dir), folder);
    fs::create_dir_all(&loc).map_err(|e| e.to_string())?;
    let target = ci(&loc, "global.ini");
    let marker = loc.join(MARKER);
    let previous: Value = read_lossy(&marker)
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or(json!({}));
    let ours = marker.exists();
    if target.exists() && !ours && !backup_of(&target).exists() {
        fs::copy(&target, backup_of(&target)).map_err(|e| e.to_string())?;
    }
    let cfg = ci(dir, "user.cfg");
    if cfg.exists() && !ours && !backup_of(&cfg).exists() {
        fs::copy(&cfg, backup_of(&cfg)).map_err(|e| e.to_string())?;
    }
    fs::write(&target, content).map_err(|e| e.to_string())?;
    let created = write_cfg(dir, folder).map_err(|e| e.to_string())?;
    let mut info = meta;
    info["cfg_created"] =
        json!(previous["cfg_created"].as_bool().unwrap_or(false) || (created && !ours));
    fs::write(
        &marker,
        serde_json::to_string_pretty(&info).unwrap_or_default(),
    )
    .map_err(|e| e.to_string())?;
    info["folder"] = json!(folder);
    Ok(info)
}

fn scratch(name: &str) -> PathBuf {
    let p = std::env::temp_dir().join(format!("citadelle-test-{name}"));
    let _ = fs::remove_dir_all(&p);
    fs::create_dir_all(&p).unwrap();
    p
}

fn touch(p: &Path) {
    fs::create_dir_all(p.parent().unwrap()).unwrap();
    fs::write(p, b"").unwrap();
}

#[test]
fn finds_the_game_in_the_wine_prefixes_of_a_linux_home() {
    let home = scratch("home");
    // Lutris, Steam's Proton and Bottles, with one game in each.
    for prefix in [
        home.join("Games").join("star-citizen"),
        home.join(".local/share/Steam/steamapps/compatdata/3141592/pfx"),
        home.join(".var/app/com.usebottles.bottles/data/bottles/bottles/SC"),
    ] {
        touch(
            &prefix
                .join("drive_c/Program Files/Roberts Space Industries/StarCitizen/LIVE/Data.p4k"),
        );
    }
    // A prefix without the game, and a folder that is not a prefix.
    fs::create_dir_all(home.join("Games/other/drive_c")).unwrap();
    fs::create_dir_all(home.join("Games/notes")).unwrap();
    let prefixes = wine_prefixes(&home);
    assert_eq!(prefixes.len(), 4);
    let found: Vec<PathBuf> = prefixes
        .iter()
        .flat_map(|p| rsi_roots(&p.join("drive_c")))
        .flat_map(|r| channels_under(&r))
        .collect();
    assert_eq!(found.len(), 3);
    assert!(found.iter().all(|p| p.ends_with("LIVE")));
}

#[test]
fn reads_the_game_files_whatever_the_case_of_their_names() {
    let live = scratch("case");
    touch(&live.join("DATA.p4k"));
    touch(&live.join("Data/LOCALIZATION/English/global.ini"));
    fs::write(live.join("USER.cfg"), "g_language = english\r\n").unwrap();
    assert!(is_channel(&live));
    assert_eq!(cfg_language(&live).as_deref(), Some("english"));
    // Windows returns the name as asked, Linux the one on disk.
    let lower = |p: PathBuf| p.to_string_lossy().to_lowercase();
    assert_eq!(
        lower(localization(&live)),
        lower(live.join("Data").join("LOCALIZATION"))
    );
    assert!(localization(&live).is_dir());
    assert!(ci(&localization(&live), "english")
        .join("global.ini")
        .exists());
}

const ON: TelemetryCfg = TelemetryCfg {
    enabled: true,
    actions: false,
    perf: false,
};
const OFF: TelemetryCfg = TelemetryCfg {
    enabled: false,
    actions: false,
    perf: false,
};

#[test]
fn writes_the_actions_and_perf_lines_with_the_telemetry_and_reads_the_port() {
    let live = scratch("telemetry-all").join("PTU");
    fs::create_dir_all(&live).unwrap();
    touch(&live.join("Data.p4k"));
    fs::write(
        live.join("user.cfg"),
        "grpc.client.server.port = 50051\r\nserver.game.telemetry.enabled=0\r\n",
    )
    .unwrap();
    let all = TelemetryCfg {
        enabled: true,
        actions: true,
        perf: true,
    };
    set_telemetry_cfg(&live, all).unwrap();
    assert_eq!(telemetry_cfg(&live), Some(all));
    assert_eq!(cfg_port(&live), Some(50051));
    assert_eq!(
        fs::read_to_string(live.join("user.cfg")).unwrap(),
        "grpc.client.server.port = 50051\r\nserver.game.telemetry.enabled = 1\r\nserver.game.telemetry.trigger.actions.enabled = 1\r\nserver.game.telemetry.debug.displayinfo = 1\r\n"
    );
    fs::write(
        live.join("Game.log"),
        "<2026-11-26T10:00:00.000Z> Log started\nFileVersion: 5.0.202.46035\n",
    )
    .unwrap();
    assert_eq!(log_version(&live).as_deref(), Some("5.0.202.46035"));
}

#[test]
fn the_telemetry_line_survives_the_contract_help_coming_and_going() {
    let live = scratch("telemetry").join("LIVE");
    fs::create_dir_all(&live).unwrap();
    touch(&live.join("Data.p4k"));
    fs::write(live.join("user.cfg"), "r_displayInfo = 0\r\n").unwrap();
    assert_eq!(telemetry_cfg(&live), Some(OFF));
    set_telemetry_cfg(&live, ON).unwrap();
    assert_eq!(telemetry_cfg(&live), Some(ON));
    install(&live, "english", "x=y", json!({})).unwrap();
    assert_eq!(telemetry_cfg(&live), Some(ON));
    set_telemetry_cfg(&live, OFF).unwrap();
    set_telemetry_cfg(&live, ON).unwrap();
    remove_help(&live).unwrap();
    assert_eq!(
        fs::read_to_string(live.join("user.cfg")).unwrap(),
        "r_displayInfo = 0\r\nserver.game.telemetry.enabled = 1\r\n"
    );
    set_telemetry_cfg(&live, OFF).unwrap();
    assert_eq!(
        fs::read_to_string(live.join("user.cfg")).unwrap(),
        "r_displayInfo = 0\r\n"
    );
}

#[test]
fn a_user_cfg_made_by_the_help_keeps_the_telemetry_line_when_the_help_goes() {
    let live = scratch("telemetry-created").join("LIVE");
    fs::create_dir_all(&live).unwrap();
    touch(&live.join("Data.p4k"));
    install(&live, "english", "x=y", json!({})).unwrap();
    set_telemetry_cfg(&live, ON).unwrap();
    remove_help(&live).unwrap();
    assert_eq!(
        fs::read_to_string(live.join("user.cfg")).unwrap(),
        "server.game.telemetry.enabled = 1\r\n"
    );
}

#[test]
fn installs_then_puts_the_game_back_as_it_was() {
    let live = scratch("install");
    touch(&live.join("Data.p4k"));
    fs::write(live.join("user.cfg"), "r_displayInfo = 0\r\n").unwrap();
    let info = install(&live, "english", "\u{feff}k=v", json!({ "lang": "fr" })).unwrap();
    assert_eq!(info["folder"], "english");
    assert_eq!(cfg_language(&live).as_deref(), Some("english"));
    assert!(live.join("data/Localization/english/global.ini").exists());
    remove_help(&live).unwrap();
    assert_eq!(
        fs::read_to_string(live.join("user.cfg")).unwrap(),
        "r_displayInfo = 0\r\n"
    );
    assert!(!live.join("data").exists());
}

#[test]
fn repairs_the_texts_whatever_left_them() {
    let live = scratch("repair");
    touch(&live.join("Data.p4k"));
    fs::write(live.join("user.cfg"), "g_language = french_(france)\r\nserver.game.telemetry.enabled = 1\r\ng_languageAudio = english\r\n").unwrap();
    // A translation from another tool.
    let fr = live.join("data/Localization/french_(france)");
    fs::create_dir_all(&fr).unwrap();
    fs::write(fr.join("global.ini"), "k=v").unwrap();
    let done = repair_texts(&live).unwrap();
    assert_eq!(
        done,
        Repaired {
            folders: vec!["french_(france)".into()],
            cfg: true
        }
    );
    assert!(!live.join("data").exists());
    assert_eq!(
        fs::read_to_string(live.join("citadelle-backup/Localization/french_(france)/global.ini"))
            .unwrap(),
        "k=v"
    );
    assert_eq!(
        fs::read_to_string(live.join("user.cfg")).unwrap(),
        "server.game.telemetry.enabled = 1\r\n"
    );
    assert_eq!(repair_texts(&live).unwrap(), Repaired::default());
}

#[test]
fn repairs_the_old_help_and_keeps_the_players_other_files() {
    let live = scratch("repair-old");
    touch(&live.join("Data.p4k"));
    install(&live, "english", "k=v", json!({})).unwrap();
    let en = live.join("data/Localization/english");
    fs::write(en.join("notes.txt"), "mine").unwrap();
    let done = repair_texts(&live).unwrap();
    assert!(done.folders.is_empty());
    assert!(!en.join("global.ini").exists());
    assert_eq!(fs::read_to_string(en.join("notes.txt")).unwrap(), "mine");
    assert!(!live.join("user.cfg").exists());
    assert!(repair_texts(&live.join("nowhere")).is_err());
}
