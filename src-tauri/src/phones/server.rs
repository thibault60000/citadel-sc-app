//! The HTTP server the devices talk to.
use super::network::{host_allowed, is_local, origin_allowed};
use super::pairing::{hex, random, redeem};
use super::{clean_name, Device, Phones, Room};
use crate::party::Watch;
use crate::session::{Edit, Journal};
use crate::store;
use crate::telemetry::Telemetry;
use axum::extract::{ConnectInfo, DefaultBodyLimit, Path, Query, Request, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode, Uri};
use axum::middleware::{from_fn, Next};
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use citadel_telemetry::policy;
use citadel_telemetry::supervisor::now_ms;
use serde::Deserialize;
use serde_json::{json, Value};
use std::convert::Infallible;
use std::net::{IpAddr, SocketAddr};
use tauri::{AppHandle, Manager};
use tokio::net::TcpListener;
use tokio::sync::oneshot;
use tokio_stream::wrappers::BroadcastStream;
use tokio_stream::StreamExt;

const KEY_HEADER: &str = "x-citadel-key";
const MAX_BODY: usize = 256 * 1024;
/// Screen sizes a device may report, in CSS pixels.
const ROOM_RANGE: std::ops::RangeInclusive<u32> = 160..=4000;

pub(super) async fn serve(app: AppHandle, listener: TcpListener, stopped: oneshot::Receiver<()>) {
    let service = router(app).into_make_service_with_connect_info::<SocketAddr>();
    let _ = axum::serve(listener, service)
        .with_graceful_shutdown(async {
            let _ = stopped.await;
        })
        .await;
}

fn router(app: AppHandle) -> Router {
    Router::new()
        .route("/api/pair", post(pair))
        .route("/api/hello", get(hello))
        .route("/api/layout", post(layout))
        .route("/api/room", post(room))
        .route("/api/party", get(party))
        .route("/api/actions", get(actions))
        .route("/api/trigger", post(trigger))
        .route("/api/stream", get(stream))
        .route("/api/session", get(session).post(session_edit))
        .route("/api/cache/{name}", get(cache))
        .route("/api/{*rest}", get(|| async { StatusCode::NOT_FOUND }))
        .fallback(get(asset))
        .layer(DefaultBodyLimit::max(MAX_BODY))
        .layer(from_fn(guard))
        .with_state(app)
}

fn is_trusted(peer: IpAddr, h: &HeaderMap) -> bool {
    let text = |name| {
        h.get(name)
            .map(|v: &HeaderValue| v.to_str().unwrap_or_default())
    };
    is_local(peer)
        && text(header::HOST).is_some_and(host_allowed)
        && text(header::ORIGIN).is_none_or(origin_allowed)
}

async fn guard(ConnectInfo(peer): ConnectInfo<SocketAddr>, req: Request, next: Next) -> Response {
    if !is_trusted(peer.ip(), req.headers()) {
        return StatusCode::FORBIDDEN.into_response();
    }
    let mut res = next.run(req).await;
    let h = res.headers_mut();
    h.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    h.insert(header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY"));
    h.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    res
}

/// The stream takes the key in its address, because EventSource cannot send headers.
#[derive(Deserialize)]
struct StreamAuth {
    k: Option<String>,
}

fn refused() -> Response {
    (
        StatusCode::UNAUTHORIZED,
        Json(json!({ "error": "UNKNOWN_DEVICE" })),
    )
        .into_response()
}

fn known(app: &AppHandle, h: &HeaderMap) -> Option<Device> {
    let key = h.get(KEY_HEADER)?.to_str().ok()?;
    app.state::<Phones>().device(key)
}

#[derive(Deserialize)]
struct PairBody {
    code: String,
    name: String,
}

async fn pair(State(app): State<AppHandle>, h: HeaderMap, Json(b): Json<PairBody>) -> Response {
    let me = app.state::<Phones>();
    let no = |e: &str| (StatusCode::FORBIDDEN, Json(json!({ "error": e }))).into_response();
    let good = redeem(&mut me.pairing.lock().unwrap(), &b.code, now_ms());
    if !good {
        // Too many wrong attempts may have ended the pairing.
        me.changed(&app);
        return no("BAD_CODE");
    }
    // A device that is already paired keeps its key.
    if let (Some(_), Some(key)) = (known(&app, &h), h.get(KEY_HEADER)) {
        me.cfg.lock().unwrap().enabled = true;
        me.save();
        me.changed(&app);
        return Json(json!({ "key": key.to_str().unwrap_or_default() })).into_response();
    }
    let (Ok(id), Ok(key)) = (random::<6>(), random::<24>()) else {
        return no("NO_RANDOM");
    };
    let name = clean_name(&b.name);
    // A browser forgets the key when the PC changes address. A device with the same name gets its pages back.
    let before = me
        .cfg
        .lock()
        .unwrap()
        .devices
        .iter()
        .filter(|d| d.name == name && !d.obs)
        .max_by_key(|d| d.seen)
        .cloned();
    let d = Device {
        id: hex(&id),
        name,
        key: hex(&key),
        seen: now_ms(),
        tall: before.as_ref().and_then(|d| d.tall),
        wide: before.as_ref().and_then(|d| d.wide),
        obs: false,
        layout: before.map_or(Value::Null, |d| d.layout),
    };
    let answer = json!({ "key": format!("{}.{}", d.id, d.key) });
    {
        let mut cfg = me.cfg.lock().unwrap();
        cfg.devices.push(d);
        cfg.enabled = true;
    }
    me.save();
    me.changed(&app);
    Json(answer).into_response()
}

fn settings(app: &AppHandle) -> Value {
    store::read_all(app)
        .get("cit.settings")
        .and_then(|t| serde_json::from_str(t).ok())
        .unwrap_or(json!({}))
}

fn may_press(app: &AppHandle, s: &Value) -> bool {
    let phones = app.state::<Phones>().cfg.lock().unwrap().commands;
    phones && s.get("commands").and_then(Value::as_bool).unwrap_or(false)
}

async fn hello(State(app): State<AppHandle>, h: HeaderMap) -> Response {
    let Some(d) = known(&app, &h) else {
        return refused();
    };
    let s = settings(&app);
    Json(json!({
        "version": app.package_info().version.to_string(),
        "lang": s.get("lang"),
        "commands": may_press(&app, &s),
        "name": d.name,
        "layout": d.layout,
    }))
    .into_response()
}

async fn layout(State(app): State<AppHandle>, h: HeaderMap, Json(v): Json<Value>) -> Response {
    let Some(d) = known(&app, &h) else {
        return refused();
    };
    let me = app.state::<Phones>();
    me.edit(&d.id, |x| x.layout = v);
    me.emit_pages(&app, &d.id);
    StatusCode::NO_CONTENT.into_response()
}

async fn room(State(app): State<AppHandle>, h: HeaderMap, Json(r): Json<Room>) -> Response {
    let Some(d) = known(&app, &h) else {
        return refused();
    };
    if !ROOM_RANGE.contains(&r.w) || !ROOM_RANGE.contains(&r.h) {
        return StatusCode::BAD_REQUEST.into_response();
    }
    let me = app.state::<Phones>();
    let wide = r.w > r.h;
    if (if wide { d.wide } else { d.tall }) != Some(r) {
        me.edit(&d.id, |x| {
            if wide {
                x.wide = Some(r);
            } else {
                x.tall = Some(r);
            }
        });
        me.emit_pages(&app, &d.id);
    }
    StatusCode::NO_CONTENT.into_response()
}

async fn party(State(app): State<AppHandle>, h: HeaderMap) -> Response {
    if known(&app, &h).is_none() {
        return refused();
    }
    Json(app.state::<Watch>().now()).into_response()
}

async fn session(State(app): State<AppHandle>, h: HeaderMap) -> Response {
    if known(&app, &h).is_none() {
        return refused();
    }
    Json(app.state::<Journal>().now()).into_response()
}

async fn session_edit(
    State(app): State<AppHandle>,
    h: HeaderMap,
    Json(edit): Json<Edit>,
) -> Response {
    // The history is only erased from the PC.
    match known(&app, &h) {
        Some(d) if !d.obs && !matches!(edit, Edit::Forget) => {
            Json(app.state::<Journal>().edit(edit)).into_response()
        }
        _ => refused(),
    }
}

async fn actions(State(app): State<AppHandle>, h: HeaderMap) -> Response {
    if known(&app, &h).is_none() {
        return refused();
    }
    match app.state::<Telemetry>().actions(false).await {
        Ok(cat) => Json(cat).into_response(),
        Err(e) => (StatusCode::SERVICE_UNAVAILABLE, Json(json!({ "error": e }))).into_response(),
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct TriggerBody {
    name: String,
    hold_ms: Option<u32>,
}

async fn trigger(
    State(app): State<AppHandle>,
    h: HeaderMap,
    Json(b): Json<TriggerBody>,
) -> Response {
    let Some(d) = known(&app, &h) else {
        return refused();
    };
    let no = |status: &str| {
        Json(json!({ "ok": false, "status": status, "message": "" })).into_response()
    };
    if d.obs || !may_press(&app, &settings(&app)) {
        return no("BLOCKED");
    }
    // Sensitive actions stay on the PC, whatever its settings allow there.
    if policy::is_sensitive(&b.name) {
        return no("SENSITIVE_DISABLED");
    }
    let t = app.state::<Telemetry>();
    Json(t.trigger(&b.name, b.hold_ms, false, &d.name).await).into_response()
}

/// Counts the device as connected for as long as its stream lives.
struct Counted(AppHandle, String);

impl Drop for Counted {
    fn drop(&mut self) {
        Phones::count_stream(&self.0, &self.1, false);
    }
}

async fn stream(State(app): State<AppHandle>, Query(q): Query<StreamAuth>) -> Response {
    let me = app.state::<Phones>();
    let Some(d) = q.k.as_deref().and_then(|k| me.device(k)) else {
        return refused();
    };
    let rx = me.hub.0.subscribe();
    Phones::count_stream(&app, &d.id, true);
    let guard = Counted(app.clone(), d.id);
    let event =
        |name: &str, data: String| Ok::<Event, Infallible>(Event::default().event(name).data(data));
    let report =
        serde_json::to_string(&app.state::<Telemetry>().handle.report()).unwrap_or_default();
    let head = tokio_stream::once(event("telemetry-status", report));
    let rest = BroadcastStream::new(rx)
        // Once the device is revoked or the server stopped, the next event ends the stream.
        .take_while(move |_| guard.0.state::<Phones>().served(&guard.1))
        // A device that cannot keep up skips frames instead of being cut off.
        .filter_map(move |m| m.ok().map(|(name, data)| event(name, data)));
    Sse::new(head.chain(rest))
        .keep_alive(KeepAlive::default())
        .into_response()
}

/// Game data comes from the PC's copy, so the device never contacts the web site.
async fn cache(State(app): State<AppHandle>, Path(name): Path<String>, h: HeaderMap) -> Response {
    if known(&app, &h).is_none() {
        return refused();
    }
    match store::cache_read(&app, &name) {
        Some(text) => ([(header::CONTENT_TYPE, "application/json")], text).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

async fn asset(State(app): State<AppHandle>, uri: Uri) -> Response {
    let path = match uri.path().trim_start_matches('/') {
        "" => "index.html",
        p => p,
    };
    let Some(a) = app.asset_resolver().get(path.to_string()) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    // Vite puts a hash in the name of these files, so they never change.
    let keep = if path.starts_with("assets/") {
        "public, max-age=31536000, immutable"
    } else {
        "no-cache"
    };
    let headers = [
        (header::CONTENT_TYPE, a.mime_type),
        (header::CACHE_CONTROL, keep.to_string()),
    ];
    (headers, a.bytes).into_response()
}
