//! The client and the supervisor against the simulated game.
use citadelle_telemetry::mock::{serve, Mock, MockOptions};
use citadelle_telemetry::supervisor::{start, Config, Phase, Report, Sink};
use citadelle_telemetry::{Client, Schema};
use serde_json::Value;
use std::sync::{Arc, Mutex};
use std::time::Duration;

async fn game(options: MockOptions) -> (String, Arc<Mock>, tokio::task::JoinHandle<()>) {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap().to_string();
    let mock = Mock::new(Schema::bundled(), options);
    let m = mock.clone();
    let task = tokio::spawn(async move {
        let _ = serve(listener, m).await;
    });
    (addr, mock, task)
}

/// The address of a port nobody listens on.
fn closed_port() -> String {
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    listener.local_addr().unwrap().to_string()
}

#[derive(Default)]
struct Seen {
    phases: Mutex<Vec<Phase>>,
    frames: Mutex<Vec<Value>>,
}

impl Sink for Seen {
    fn report(&self, r: &Report) {
        let mut p = self.phases.lock().unwrap();
        if p.last() != Some(&r.phase) {
            p.push(r.phase);
        }
    }

    fn frames(&self, batch: Vec<Value>) {
        self.frames.lock().unwrap().extend(batch);
    }
}

async fn until(what: &str, mut f: impl FnMut() -> bool) {
    for _ in 0..100 {
        if f() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    panic!("timed out waiting for {what}");
}

fn fast(addr: &str) -> Config {
    Config {
        addr: addr.into(),
        batch: Duration::from_millis(30),
        retry_min: Duration::from_millis(100),
        retry_max: Duration::from_millis(300),
        ..Config::default()
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn reads_frames_lists_and_triggers_actions() {
    let (addr, mock, _task) = game(MockOptions {
        fps: 40.0,
        ..Default::default()
    })
    .await;
    let client = Client::new(&addr, Arc::new(Schema::bundled()), None).unwrap();
    let actions = client.list_actions(Duration::from_secs(2)).await.unwrap();
    assert!(actions
        .iter()
        .any(|a| a.name == "v_lights_on" && a.category == "lights_controller"));
    assert!(actions
        .iter()
        .any(|a| a.name == "v_invoke_ping" && a.holdable));

    let ok = client
        .trigger("v_lights_on", None, Duration::from_secs(2))
        .await;
    assert!(ok.ok, "{ok:?}");
    assert!(mock.ship.lock().unwrap().lights);
    let unknown = client.trigger("v_nope", None, Duration::from_secs(2)).await;
    assert_eq!(unknown.status, "TRIGGER_GAME_ACTION_STATUS_UNKNOWN_ACTION");
    let doors = client
        .trigger("v_open_all_doors", None, Duration::from_secs(2))
        .await;
    assert_eq!(doors.status, "TRIGGER_GAME_ACTION_STATUS_FAILED");

    let seen = Arc::new(Seen::default());
    let (handle, run) = start(fast(&addr), Schema::bundled(), true, seen.clone());
    tokio::spawn(run);
    until("frames", || seen.frames.lock().unwrap().len() > 5).await;
    assert_eq!(handle.report().phase, Phase::Streaming);
    let frames = seen.frames.lock().unwrap().clone();
    let last = &frames.last().unwrap()["frame"];
    // The lights were turned on above.
    assert_eq!(last["vehicle"]["state"]["lights_enabled"], true);
    assert_eq!(
        last["actor"]["state"]["locomotion"],
        "ACTOR_LOCOMOTION_STATE_SEATED"
    );
    assert!(frames.iter().all(|f| f["at"].as_u64().is_some()));
    assert!(handle.client().is_some());
    let p = seen.phases.lock().unwrap().clone();
    assert!(
        p.contains(&Phase::Checking) && p.contains(&Phase::Streaming),
        "{p:?}"
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn reports_a_closed_port_and_being_switched_off() {
    let addr = closed_port();
    let seen = Arc::new(Seen::default());
    let (handle, run) = start(fast(&addr), Schema::bundled(), true, seen.clone());
    tokio::spawn(run);
    until("unavailable", || {
        handle.report().phase == Phase::Unavailable
    })
    .await;
    assert!(handle.client().is_none());
    handle.set_enabled(false);
    until("disabled", || handle.report().phase == Phase::Disabled).await;
}

#[tokio::test(flavor = "multi_thread")]
async fn uses_the_first_address_that_answers() {
    let (addr, _mock, _task) = game(MockOptions {
        fps: 40.0,
        ..Default::default()
    })
    .await;
    let closed = closed_port();
    let seen = Arc::new(Seen::default());
    let (handle, run) = start(fast(&closed), Schema::bundled(), true, seen.clone());
    handle.set_addresses(vec![closed.clone(), addr.clone()]);
    tokio::spawn(run);
    until("streaming", || handle.report().phase == Phase::Streaming).await;
    assert_eq!(handle.report().address, addr);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_game_without_actions_streams_but_answers_unimplemented() {
    let (addr, _mock, _task) = game(MockOptions {
        actions: false,
        fps: 40.0,
        ..Default::default()
    })
    .await;
    let client = Client::new(&addr, Arc::new(Schema::bundled()), None).unwrap();
    let out = client
        .trigger("v_lights_on", None, Duration::from_secs(2))
        .await;
    assert!(!out.ok);
    assert_eq!(out.status, "UNIMPLEMENTED");
    assert!(client.list_actions(Duration::from_secs(2)).await.is_err());
}

#[tokio::test(flavor = "multi_thread")]
async fn the_stream_comes_back_after_the_game_restarts() {
    let (addr, first, task) = game(MockOptions {
        fps: 40.0,
        ..Default::default()
    })
    .await;
    let seen = Arc::new(Seen::default());
    let (handle, run) = start(fast(&addr), Schema::bundled(), true, seen.clone());
    tokio::spawn(run);
    until("streaming", || handle.report().phase == Phase::Streaming).await;
    first.close();
    task.abort();
    until("lost", || handle.report().phase != Phase::Streaming).await;
    // The port can stay busy for a moment after the server is dropped.
    let listener = loop {
        if let Ok(l) = tokio::net::TcpListener::bind(&addr).await {
            break l;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    };
    let mock = Mock::new(
        Schema::bundled(),
        MockOptions {
            fps: 40.0,
            ..Default::default()
        },
    );
    tokio::spawn(async move {
        let _ = serve(listener, mock).await;
    });
    until("streaming again", || {
        handle.report().phase == Phase::Streaming
    })
    .await;
    let p = seen.phases.lock().unwrap().clone();
    assert!(
        p.iter().filter(|x| **x == Phase::Streaming).count() >= 2,
        "{p:?}"
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn records_frames_to_a_file() {
    let (addr, _mock, _task) = game(MockOptions {
        fps: 40.0,
        ..Default::default()
    })
    .await;
    let seen = Arc::new(Seen::default());
    let (handle, run) = start(fast(&addr), Schema::bundled(), true, seen.clone());
    tokio::spawn(run);
    until("streaming", || handle.report().phase == Phase::Streaming).await;
    let path = std::env::temp_dir().join(format!("citadelle-capture-{}.jsonl", std::process::id()));
    handle.record_start(path.clone()).unwrap();
    let n = seen.frames.lock().unwrap().len();
    until("more frames", || seen.frames.lock().unwrap().len() > n + 5).await;
    handle.record_stop().unwrap();
    let text = std::fs::read_to_string(&path).unwrap();
    let mut lines = text.lines();
    let head: Value = serde_json::from_str(lines.next().unwrap()).unwrap();
    assert_eq!(head["kind"], "citadelle-telemetry-capture");
    assert!(lines.count() >= 5);
    let _ = std::fs::remove_file(path);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_new_passphrase_is_used_at_once() {
    let pass = "amber-falcon-drift";
    let (addr, _mock, _task) = game(MockOptions {
        fps: 40.0,
        passphrase: Some(pass.into()),
        ..Default::default()
    })
    .await;
    let none = Client::new(&addr, Arc::new(Schema::bundled()), None).unwrap();
    assert_eq!(
        none.trigger("v_lights_on", None, Duration::from_secs(2))
            .await
            .status,
        "UNAUTHENTICATED"
    );
    let old = Client::new(&addr, Arc::new(Schema::bundled()), Some("stale-word-pass")).unwrap();
    assert!(old.list_actions(Duration::from_secs(2)).await.is_err());
    let good = Client::new(
        &addr,
        Arc::new(Schema::bundled()),
        Some(&format!("  {pass}\n")),
    )
    .unwrap();
    assert!(
        good.trigger("v_lights_on", None, Duration::from_secs(2))
            .await
            .ok
    );

    let seen = Arc::new(Seen::default());
    // With a pause this long, only the new passphrase can wake the supervisor in time.
    let cfg = Config {
        retry_max: Duration::from_secs(30),
        ..fast(&addr)
    };
    let (handle, run) = start(cfg, Schema::bundled(), true, seen.clone());
    tokio::spawn(run);
    until("locked", || handle.report().phase == Phase::Locked).await;
    assert_eq!(handle.report().detail.as_deref(), Some("missing"));
    handle.set_passphrase(Some("stale-word-pass".into()));
    until("rejected", || {
        handle.report().detail.as_deref() == Some("rejected")
    })
    .await;
    assert!(handle.report().passphrase);
    handle.set_passphrase(Some(pass.into()));
    until("streaming", || handle.report().phase == Phase::Streaming).await;
    // The passphrase must never leak through the report.
    assert!(!serde_json::to_string(&handle.report())
        .unwrap()
        .contains(pass));
}

#[tokio::test(flavor = "multi_thread")]
async fn axis_actions_are_listed_but_refused_by_the_game() {
    let (addr, _mock, _task) = game(MockOptions {
        fps: 40.0,
        ..Default::default()
    })
    .await;
    let client = Client::new(&addr, Arc::new(Schema::bundled()), None).unwrap();
    let out = client
        .trigger("v_pitch", None, Duration::from_secs(2))
        .await;
    assert_eq!(out.status, "TRIGGER_GAME_ACTION_STATUS_FILTERED");
}
