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
    let dir = std::env::temp_dir().join(format!("citadel-party-{}", std::process::id()));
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

const GAME: &str = r#"<2026-12-20T09:37:39.941Z> BackupNameAttachment=" Build(1)"
<2026-12-20T09:37:50.000Z> [Notice] <AccountLoginCharacterStatus_Character> Character: createdAt 1 - updatedAt 2 - geid 100 - accountId 9 - name The_Player - state STATE_CURRENT
<2026-12-20T09:37:54.987Z> Requesting game mode Frontend_Main/SC_Frontend
<2026-12-20T09:37:56.755Z> Loading screen for Frontend_Main : SC_Frontend closed after 1.71 seconds
"#;
const ENTER: &str = r#"<2026-12-20T09:41:25.848Z> [Notice] <Join PU> address[1.2.3.4] port[64318] shard[pub_euw1b_12345_230] locationId[1] [Team_GameServices][GIM][Matchmaking]
"#;
const LOADED: &str = r#"<2026-12-20T09:42:10.928Z> Loading screen for Nyx : SC_Frontend closed after 45.04 seconds
"#;

#[test]
fn tells_the_menu_from_the_loading_screen_and_the_game() {
    use super::Stage;
    let mut r = Reader::default();
    assert_eq!(Party::default().stage, Stage::Off);
    let p = read(&mut r, GAME);
    assert_eq!((p.stage, p.playing), (Stage::Menu, false));
    assert_eq!(read(&mut r, ENTER).stage, Stage::Loading);
    assert_eq!(r.now(r.last_at + 6 * 60_000, 0).stage, Stage::Playing);
    assert_eq!(read(&mut r, LOADED).stage, Stage::Playing);
    let p = read(
        &mut r,
        "<2026-12-20T11:00:00.000Z> Requesting game mode Frontend_Main/SC_Frontend",
    );
    assert_eq!((p.stage, p.playing), (Stage::Menu, false));
    // The log stays quiet in the menu, unlike in the game.
    assert_eq!(r.now(r.last_at + SILENT_MS + 1, 0).stage, Stage::Menu);
    let quit = "<2026-12-20T11:01:00.000Z> [Notice] <SystemQuit> CSystem::Quit invoked";
    assert_eq!(read(&mut r, quit).stage, Stage::Off);
}

#[test]
fn a_group_made_in_the_menu_outlives_the_way_in_and_out_of_the_game() {
    let mut r = Reader::default();
    read(&mut r, GAME);
    let made = r#"<2026-12-20T09:38:30.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "You have created
<2026-12-20T09:38:30.000Z> party: " [0] to queue. New queue size: 1, MissionId: [0], ObjectiveId: [] [Missions]
"#;
    assert!(read(&mut r, made).grouped);
    let back = r#"<2026-12-20T09:50:00.000Z> [Notice] <CPartyMarkerComponent RWES> Streamed in party marker id 1. TrackedEntityId: 100 [Team_GameServices]
<2026-12-20T09:55:00.000Z> Requesting game mode Frontend_Main/SC_Frontend
<2026-12-20T09:55:01.000Z> [Notice] <CPartyMarkerComponent UFES> Streaming out party marker id 1. TrackedEntityId: 100 [Team_GameServices]
"#;
    assert!(read(&mut r, back).grouped);
    let gone = r#"<2026-12-20T09:56:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "Party Disbanded
<2026-12-20T09:56:00.000Z> The party has been disbanded.: " [1] to queue. New queue size: 1, MissionId: [0] [Missions]
"#;
    assert!(!read(&mut r, gone).grouped);
}

#[test]
fn crew_and_zone_come_from_the_notices() {
    let mut r = Reader::default();
    read(&mut r, GAME);
    let p = read(
        &mut r,
        r#"<2026-12-20T10:00:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "New Member Joined
<2026-12-20T10:00:00.000Z>  Some_Friend has joined the channel 'RSI Galaxy : The_Player'.: " [3] to queue. [Missions]
<2026-12-20T10:00:05.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "Entered Monitored Space: " [4] to queue. [Missions]
<2026-12-20T10:00:06.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "Entering Private Property: " [5] to queue. [Missions]
"#,
    );
    assert_eq!(p.crew, ["Some_Friend"]);
    assert_eq!((p.monitored, p.private), (Some(true), true));
    let p = read(
        &mut r,
        r#"<2026-12-20T10:01:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "Member Left
<2026-12-20T10:01:00.000Z>  Some_Friend has left the channel 'RSI Galaxy : The_Player'.: " [6] to queue. [Missions]
"#,
    );
    assert!(p.crew.is_empty());
}

#[test]
fn reports_each_fact_once_to_the_journal() {
    use crate::session::{Trade, What};
    let mut r = Reader::default();
    read(&mut r, GAME);
    let log = r#"<2026-12-20T10:00:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Accepted: Test Hunt: " [1] to queue. MissionId: [11111111-2222-3333-4444-555555555555]
<2026-12-20T10:28:52.353Z> [Notice] <Vehicle Destroyed> Vehicle 'AEGS_Test_AI_1' [1] class 'AEGS_Test_AI' (owner player [0], driver [0]) destroyed: reason [Combat] level [0] -> [2] flags [4066] killer 'The_Player' [100] authority [0] [Team_CGP4][Vehicle]
<2026-12-20T10:28:52.400Z> [Notice] <Vehicle Destroyed> Vehicle 'AEGS_Test_AI_1' [1] class 'AEGS_Test_AI' (owner player [0], driver [0]) destroyed: reason [Combat] level [0] -> [2] flags [4066] killer 'The_Player' [100] authority [0] [Team_CGP4][Vehicle]
<2026-12-20T10:28:53.000Z> [Notice] <Vehicle Destroyed> Vehicle 'DRAK_Test_2' [2] class 'DRAK_Test' (owner player [555], driver [0]) destroyed: reason [Combat] level [0] -> [2] flags [1] killer 'Someone_Else' [7] authority [0] [Team_CGP4][Vehicle]
<2026-12-20T10:28:54.672Z> [Notice] <EndMission> Ending mission for player. MissionId[11111111-2222-3333-4444-555555555555] Player[The_Player] PlayerId[100] CompletionType[Complete] Reason[Mission Ended] [Team_MissionFeatures][Missions]
<2026-12-20T10:28:55.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Complete: Test Hunt: " [2] to queue. MissionId: [11111111-2222-3333-4444-555555555555]
<2026-12-20T10:30:00.000Z> [Notice] <Vehicle Destroyed> Vehicle 'RSI_Test_3' [3] class 'RSI_Test' (owner player [100], driver [0]) destroyed: reason [Collision] level [0] -> [2] flags [1] killer 'The_Player' [100] authority [0] [Team_CGP4][Vehicle]
<2026-12-20T10:31:00.000Z> [Notice] <CEntityComponentCommodityUIProvider::SendCommodityBuyRequest> Sending SShopCommodityBuyRequest - playerId[100] shopId[1] shopName[SCShop_Test] kioskId[2] price[86400.000000] shopPricePerCentiSCU[13.500000] resourceGUID[aa-1] autoLoading[0] quantity[6400.000000 cSCU] Cargo Box Data: boxSize[32.000000] | unitAmount[2] [Shops][UI]
<2026-12-20T10:32:00.000Z> [Notice] <CEntityComponentCommodityUIProvider::SendCommoditySellRequest> Sending SShopCommoditySellRequest - playerId[100] shopId[1] shopName[SCShop_Test] kioskId[2] amount[105600.000000] resourceGUID[aa-1] autoLoading[0] quantity[64] transactionMode[Location] Cargo Box Data:  [boxSize[32] | unitAmount[2]] [Shops][UI]
"#;
    let p = read(&mut r, log);
    assert!(p.contracts.is_empty());
    let trade = |buy, amount| {
        What::Trade(Trade {
            buy,
            amount,
            scu: 64,
        })
    };
    let facts: Vec<What> = std::mem::take(&mut r.facts)
        .into_iter()
        .map(|f| f.what)
        .collect();
    assert_eq!(
        facts,
        [
            What::Kill {
                class: "AEGS_Test_AI".into()
            },
            What::Contract {
                title: "Test Hunt".into(),
                outcome: "complete"
            },
            What::Lost {
                class: "RSI_Test".into()
            },
            trade(true, 86_400),
            trade(false, 105_600),
        ]
    );
}

#[test]
fn a_contract_keeps_objectives_given_together() {
    let mut r = Reader::default();
    let log = r#"<2026-12-20T15:04:21.850Z> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Accepted:  Test Delivery to System: " [3] to queue. New queue size: 1, MissionId: [11111111-2222-3333-4444-555555555555], ObjectiveId: [] [Team_CoreGameplayFeatures][Missions][Comms]
<2026-12-20T15:04:21.852Z> [Notice] <SHUDEvent_OnNotification> Added notification "New Objective: Need 0/1 of Test Water: " [4] to queue. New queue size: 2, MissionId: [11111111-2222-3333-4444-555555555555], ObjectiveId: [a] [Team_CoreGameplayFeatures][Missions][Comms]
<2026-12-20T15:04:21.852Z> [Notice] <SHUDEvent_OnNotification> Added notification "New Objective: Need 0/3 of Test Horn: " [5] to queue. New queue size: 3, MissionId: [11111111-2222-3333-4444-555555555555], ObjectiveId: [b] [Team_CoreGameplayFeatures][Missions][Comms]
"#;
    let p = read(&mut r, log);
    assert_eq!(p.contracts.len(), 1);
    assert_eq!(p.contracts[0].title, "Test Delivery to System");
    assert_eq!(
        p.contracts[0].objectives,
        ["Need 0/1 of Test Water", "Need 0/3 of Test Horn"]
    );
}
