use super::reader::{Reader, INVITE_MS, REJOIN_MS, SILENT_MS};
use super::tail::Tail;
use super::Party;

// Lines of a real log, with the players renamed.
const INVITE: &str = r#"<2026-12-20T14:30:50.000Z> [Notice] <AccountLoginCharacterStatus_Character> Character: createdAt 1 - updatedAt 2 - geid 100 - accountId 9 - name The_Player - state STATE_CURRENT
<2026-12-20T14:30:57.919Z> [Notice] <SubscribeToPlayerSocial> Subscribing to player 100 social topics [Team_GameServices][Social]
<2026-12-20T14:32:37.573Z> [Notice] <Join PU> address[1.2.3.4] port[64302] shard[pub_euw1b_12345_120] locationId[-1] [Team_GameServices][GIM][Matchmaking]
<2026-12-20T14:36:12.354Z> [Notice] <SHUDEvent_OnNotification> Added notification "Some_Friend
<2026-12-20T14:36:12.354Z> Party Invite Received: Accept Invitation?: " [7] to queue. New queue size: 1, MissionId: [0], ObjectiveId: [] [Team_CoreGameplayFeatures][Missions][Comms]
"#;
const JOINED: &str = r#"<2026-12-20T14:36:14.055Z> [Notice] <Accept invitation> Client 100 accept invitation 8db9d6a1 [Team_GameServices][Social]
<2026-12-20T14:36:14.293Z> [Notice] <SHUDEvent_OnNotification> Added notification "You have joined
<2026-12-20T14:36:14.293Z> party: " [8] to queue. New queue size: 1, MissionId: [0], ObjectiveId: [] [Team_CoreGameplayFeatures][Missions][Comms]
<2026-12-20T14:36:14.329Z> [Notice] <CPartyMarkerComponent RWES> Streamed in party marker id 990897017034. TrackedEntityId: 300 [Team_GameServices][EntitySubscription]
<2026-12-20T14:36:14.329Z> [Notice] <CPartyMarkerComponent RWES> Streamed in party marker id 1003338496004. TrackedEntityId: 200 [Team_GameServices][EntitySubscription]
<2026-12-20T14:36:14.930Z> [Notice] <CPartyMarkerComponent RWES> Streamed in party marker id 989612511063. TrackedEntityId: 100 [Team_GameServices][EntitySubscription]
<2026-12-20T14:36:30.554Z> [Notice] <SHUDEvent_OnNotification> Added notification "You have joined channel 'Drake Clipper : The_Player'.
<2026-12-20T14:36:30.554Z> : " [8] to queue. New queue size: 1, MissionId: [0], ObjectiveId: [] [Team_CoreGameplayFeatures][Missions][Comms]
<2026-12-20T16:08:09.012Z> [Notice] <SHUDEvent_OnNotification> Added notification "You have joined channel 'RSI Constellation Mk V Centaurus : Some_Friend'.
<2026-12-20T16:08:09.012Z> : " [9] to queue. New queue size: 1, MissionId: [0], ObjectiveId: [] [Team_CoreGameplayFeatures][Missions][Comms]
"#;
const LEFT: &str = r#"<2026-12-20T16:23:38.485Z> [Notice] <CPartyMarkerComponent UFES> Streaming out party marker id 1003338496004. TrackedEntityId: 200 [Team_GameServices][EntitySubscription]
<2026-12-20T16:23:39.099Z> [Notice] <CPartyMarkerComponent UFES> Streaming out party marker id 989612511063. TrackedEntityId: 100 [Team_GameServices][EntitySubscription]
"#;

fn read(r: &mut Reader, text: &str) -> Party {
    text.lines().for_each(|l| r.line(l));
    r.now(r.last_at, 0)
}

#[test]
fn an_invite_says_who_and_goes_with_the_answer() {
    let mut r = Reader::default();
    let p = read(&mut r, INVITE);
    assert!(p.playing && !p.grouped);
    assert_eq!(p.shard.as_deref(), Some("pub_euw1b_12345_120"));
    assert_eq!(p.invite.unwrap().from, "Some_Friend");
    let p = read(&mut r, JOINED);
    assert_eq!(p.invite, None);
    assert_eq!(p.invited_by.as_deref(), Some("Some_Friend"));
}

#[test]
fn parses_contracts_atc_and_nav_target() {
    let mut r = Reader::default();
    let log = r#"<2026-12-20T14:30:50.000Z> [Notice] Handle[Pilot_One]
<2026-12-20T14:31:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Accepted: VLRT Bounty: " [1] to queue. MissionId: [11111111-2222-3333-4444-555555555555]
<2026-12-20T14:31:05.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "New Objective: Neutralize target: " [2] to queue. MissionId: [11111111-2222-3333-4444-555555555555]
<2026-12-20T14:32:00.000Z> [Notice] communication partner AImodule_ATC_OrisonATC01_landing
<2026-12-20T14:32:10.000Z> [Notice] <Player Selected Quantum Target> [12]| selected point Stanton2_Orison as their destination
"#;
    let p = read(&mut r, log);
    assert_eq!(p.handle.as_deref(), Some("Pilot_One"));
    assert_eq!(p.contracts.len(), 1);
    assert_eq!(p.contracts[0].title, "VLRT Bounty");
    assert_eq!(
        p.contracts[0].objective.as_deref(),
        Some("Neutralize target")
    );
    assert!(p.atc_at.is_some());
    assert_eq!(p.nav_target.as_deref(), Some("Stanton2_Orison"));
}

#[test]
fn events_carry_only_their_detail() {
    const MISSION: &str = "MissionId: [11111111-2222-3333-4444-555555555555]";
    let notices = [
        "Contract Accepted: VLRT Bounty: ",
        "New Objective: <EM4>Neutralize</EM4> target: ",
        "Received Blueprint: Volt Rifle: ",
        "Contract Complete: VLRT Bounty: ",
        "Contract Failed: Cargo Run: ",
        "Contract Withdrawn: Salvage: ",
    ];
    let mut r = Reader::default();
    read(&mut r, INVITE);
    for (i, notice) in notices.iter().enumerate() {
        r.line(&format!(
            "<2026-12-20T14:37:0{i}.000Z> [Notice] <SHUDEvent_OnNotification> Added notification \"{notice}\" [{i}] to queue. {MISSION}"
        ));
    }
    let p = read(
        &mut r,
        "<2026-12-20T14:38:00.000Z> [Notice] communication partner AImodule_ATC_OrisonATC01_landing
<2026-12-20T14:38:01.000Z> [Notice] <SHUDEvent_OnNotification> Added notification \"You have joined channel 'RSI Galaxy : Some_Friend'.",
    );
    let events: Vec<(&str, &str)> = p
        .events
        .iter()
        .map(|e| (e.kind.as_str(), e.text.as_str()))
        .collect();
    assert_eq!(
        events,
        [
            ("board", "RSI Galaxy (Some_Friend)"),
            ("atc", ""),
            ("withdrawn", "Salvage"),
            ("failed", "Cargo Run"),
            ("complete", "VLRT Bounty"),
            ("blueprint", "Volt Rifle"),
            ("objective", "Neutralize target"),
            ("contract", "VLRT Bounty"),
            ("invite", "Some_Friend"),
        ]
    );
    assert!(p.contracts.is_empty());
}

#[test]
fn an_event_logged_twice_counts_once() {
    let mut r = Reader::default();
    let atc =
        |at: &str| format!("<2026-12-20T{at}Z> [Notice] communication partner AImodule_ATC_1");
    read(&mut r, &atc("14:38:00.000"));
    assert_eq!(read(&mut r, &atc("14:38:01.000")).events.len(), 1);
    assert_eq!(read(&mut r, &atc("14:38:05.000")).events.len(), 2);
}

#[test]
fn an_invite_in_unknown_words_is_known_once_accepted() {
    let mut r = Reader::default();
    let text = INVITE.replace("Party Invite Received: Accept Invitation?", "???");
    assert_eq!(read(&mut r, &text).invite, None);
    assert_eq!(
        read(&mut r, JOINED).invited_by.as_deref(),
        Some("Some_Friend")
    );
}

#[test]
fn an_unanswered_invite_fades() {
    let mut r = Reader::default();
    read(&mut r, INVITE);
    assert_eq!(r.now(r.last_at + INVITE_MS + 1, 0).invite, None);
}

#[test]
fn the_group_is_known_by_the_players_own_marker() {
    let mut r = Reader::default();
    read(&mut r, INVITE);
    let p = read(&mut r, JOINED);
    assert!(p.grouped);
    assert_eq!(p.near, 2);
    // Boarding their own ship does not count.
    assert_eq!(p.seen.len(), 1);
    assert_eq!(p.seen[0].name, "Some_Friend");
    assert_eq!(p.seen[0].ship, "RSI Constellation Mk V Centaurus");
    let p = read(&mut r, LEFT);
    assert!(!p.grouped);
    assert_eq!((p.near, p.since, p.invited_by), (0, None, None));
}

#[test]
fn another_server_keeps_the_group_until_its_markers_are_late() {
    let mut r = Reader::default();
    read(&mut r, INVITE);
    read(&mut r, JOINED);
    let p = read(
        &mut r,
        "<2026-12-20T16:20:00.000Z> [Notice] <Join PU> address[1.2.3.4] port[1] shard[b]",
    );
    assert!(p.grouped);
    assert!(!r.now(r.last_at + REJOIN_MS + 1, 0).grouped);
}

#[test]
fn the_injuries_come_along_until_the_player_dies() {
    let mut r = Reader::default();
    read(&mut r, INVITE);
    let p = read(
        &mut r,
        r#"<2026-12-20T14:40:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "Severe Injury Detected - Head - Tier 1 Treatment Required : " [51] to queue. New queue size: 1, MissionId: [0], ObjectiveId: [] [Team_CoreGameplayFeatures][Missions][Comms]
<2026-12-20T14:40:00.000Z>    "Severe Injury Detected - Head - Tier 1 Treatment Required : " [51]
<2026-12-20T14:40:00.010Z> [Notice] <UpdateNotificationItem> Notification "Severe Injury Detected - Head - Tier 1 Treatment Required : " [51], Action: Next [Team_CoreGameplayFeatures][Missions][Comms]
"#,
    );
    assert_eq!(p.wounds.len(), 1);
    assert_eq!(p.wounds[0].tier, 1);
    assert!(r.now(r.last_at, r.last_at).wounds.is_empty());
}

#[test]
fn a_game_closed_or_gone_silent_leaves_nothing() {
    let mut r = Reader::default();
    read(&mut r, INVITE);
    read(&mut r, JOINED);
    assert_eq!(r.now(r.last_at + SILENT_MS + 1, 0), Party::default());
    let quit =
        "<2026-12-20T16:23:40.731Z> [Notice] <SystemQuit> CSystem::Quit invoked with - cause=30016";
    assert_eq!(read(&mut r, quit), Party::default());
}

#[test]
fn follows_the_file_as_it_grows_and_when_a_new_game_starts_it_again() {
    let dir = std::env::temp_dir().join(format!("citadelle-party-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join("Game.log");
    let mut t = Tail::default();
    // A half-written line waits for its end.
    std::fs::write(&path, &INVITE[..INVITE.len() - 40]).unwrap();
    t.read(&path).unwrap();
    assert_eq!(t.reader.party.invite, None);
    std::fs::write(&path, INVITE).unwrap();
    t.read(&path).unwrap();
    assert!(t.reader.party.invite.is_some());
    // Longer than the old file, but from another session.
    let again = format!(
        "<2026-12-21T09:00:00.000Z> Log started\n{}",
        " \n".repeat(2000)
    );
    std::fs::write(&path, again).unwrap();
    t.read(&path).unwrap();
    assert_eq!(t.reader.party, Party::default());
    std::fs::remove_dir_all(&dir).unwrap();
}
