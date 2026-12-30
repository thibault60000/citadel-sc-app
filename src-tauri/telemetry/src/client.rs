//! Client of the game's gRPC service. The schema is read at run time, so messages travel as raw bytes and are turned
//! into JSON with it. Since December 2026 every call carries the player's passphrase as a bearer token.
use crate::schema::{Schema, LIST, STREAM, TRIGGER};
use bytes::{Buf, BufMut};
use serde::Serialize;
use serde_json::{json, Value};
use std::sync::Arc;
use std::time::Duration;
use tonic::client::Grpc;
use tonic::codec::{Codec, DecodeBuf, Decoder, EncodeBuf, Encoder};
use tonic::codegen::http::uri::PathAndQuery;
use tonic::metadata::{Ascii, MetadataValue};
use tonic::transport::{Channel, Endpoint};
use tonic::{Code, Request, Status, Streaming};

pub const DEFAULT_ADDR: &str = "127.0.0.1:2942";
const CONNECT_TIMEOUT: Duration = Duration::from_secs(2);
/// Limit set by the game.
pub const PASSPHRASE_MAX: usize = 128;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum PassphraseError {
    Empty,
    TooLong,
    /// The passphrase travels in a header, which only holds visible ASCII.
    Characters,
}

/// Cleans a pasted passphrase, which can come with spaces, a line break or quotes around it.
pub fn normalize_passphrase(raw: &str) -> Result<String, PassphraseError> {
    let p = raw
        .trim()
        .trim_matches(|c| c == '"' || c == '\'' || c == '“' || c == '”')
        .trim();
    if p.is_empty() {
        return Err(PassphraseError::Empty);
    }
    if p.chars().count() > PASSPHRASE_MAX {
        return Err(PassphraseError::TooLong);
    }
    if !p.chars().all(|c| (' '..='~').contains(&c)) {
        return Err(PassphraseError::Characters);
    }
    Ok(p.to_string())
}

/// Whether the game refused the passphrase: missing, wrong, or replaced since.
pub fn is_auth_refusal(s: &Status) -> bool {
    matches!(s.code(), Code::Unauthenticated | Code::PermissionDenied)
}

/// Passes messages through as bytes.
#[derive(Debug, Clone, Copy, Default)]
pub struct RawCodec;

#[derive(Debug, Clone, Copy, Default)]
pub struct RawEncoder;

#[derive(Debug, Clone, Copy, Default)]
pub struct RawDecoder;

impl Encoder for RawEncoder {
    type Item = Vec<u8>;
    type Error = Status;
    fn encode(&mut self, item: Vec<u8>, dst: &mut EncodeBuf<'_>) -> Result<(), Status> {
        dst.put_slice(&item);
        Ok(())
    }
}

impl Decoder for RawDecoder {
    type Item = Vec<u8>;
    type Error = Status;
    fn decode(&mut self, src: &mut DecodeBuf<'_>) -> Result<Option<Vec<u8>>, Status> {
        let mut out = vec![0; src.remaining()];
        src.copy_to_slice(&mut out);
        Ok(Some(out))
    }
}

impl Codec for RawCodec {
    type Encode = Vec<u8>;
    type Decode = Vec<u8>;
    type Encoder = RawEncoder;
    type Decoder = RawDecoder;
    fn encoder(&mut self) -> RawEncoder {
        RawEncoder
    }
    fn decoder(&mut self) -> RawDecoder {
        RawDecoder
    }
}

/// An action the game can run at the moment.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct GameAction {
    pub name: String,
    pub category: String,
    pub holdable: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TriggerOutcome {
    pub ok: bool,
    /// Status name given by the game, or the gRPC code when the call failed.
    pub status: String,
    pub message: String,
}

#[derive(Clone)]
pub struct Client {
    channel: Channel,
    pub schema: Arc<Schema>,
    auth: Option<MetadataValue<Ascii>>,
}

pub fn grpc_code(s: &Status) -> String {
    format!("{:?}", s.code()).to_ascii_uppercase()
}

impl Client {
    /// Connects on the first call.
    pub fn new(addr: &str, schema: Arc<Schema>, passphrase: Option<&str>) -> Result<Self, String> {
        let auth = match passphrase {
            Some(p) => {
                let p = normalize_passphrase(p).map_err(|e| format!("passphrase: {e:?}"))?;
                Some(MetadataValue::try_from(format!("Bearer {p}")).map_err(|e| e.to_string())?)
            }
            None => None,
        };
        let channel = Endpoint::from_shared(format!("http://{addr}"))
            .map_err(|e| e.to_string())?
            .connect_timeout(CONNECT_TIMEOUT)
            .tcp_nodelay(true)
            .connect_lazy();
        Ok(Client {
            channel,
            schema,
            auth,
        })
    }

    async fn prepare(&self, method: &str) -> Result<(Grpc<Channel>, PathAndQuery), Status> {
        let mut grpc = Grpc::new(self.channel.clone());
        grpc.ready()
            .await
            .map_err(|e| Status::unavailable(e.to_string()))?;
        let path = PathAndQuery::try_from(self.schema.method_path(method))
            .map_err(|e| Status::internal(e.to_string()))?;
        Ok((grpc, path))
    }

    fn request(&self, body: Vec<u8>) -> Request<Vec<u8>> {
        let mut req = Request::new(body);
        if let Some(a) = &self.auth {
            req.metadata_mut().insert("authorization", a.clone());
        }
        req
    }

    async fn unary(
        &self,
        method: &str,
        request: &Value,
        timeout: Duration,
    ) -> Result<Value, Status> {
        let body = self
            .schema
            .encode(&format!("{method}Request"), request)
            .map_err(Status::internal)?;
        let (mut grpc, path) = self.prepare(method).await?;
        let mut req = self.request(body);
        req.set_timeout(timeout);
        let call = grpc.unary(req, path, RawCodec);
        let res = tokio::time::timeout(timeout, call)
            .await
            .map_err(|_| Status::deadline_exceeded("timeout"))??;
        self.schema
            .decode_full(&format!("{method}Response"), res.get_ref())
            .map_err(Status::internal)
    }

    pub async fn list_actions(&self, timeout: Duration) -> Result<Vec<GameAction>, Status> {
        let v = self.unary(LIST, &json!({}), timeout).await?;
        Ok(v["actions"]
            .as_array()
            .map(|a| {
                a.iter()
                    .filter_map(|x| {
                        Some(GameAction {
                            name: x["action_name"].as_str()?.to_string(),
                            category: x["category"].as_str().unwrap_or_default().to_string(),
                            holdable: x["holdable"].as_bool().unwrap_or(false),
                        })
                    })
                    .collect()
            })
            .unwrap_or_default())
    }

    /// A refusal by the game and a failed call both come back as an outcome.
    pub async fn trigger(
        &self,
        name: &str,
        hold_ms: Option<u32>,
        timeout: Duration,
    ) -> TriggerOutcome {
        let mut req = json!({ "action_name": name });
        if let Some(h) = hold_ms {
            req["hold_ms"] = json!(h);
        }
        match self.unary(TRIGGER, &req, timeout).await {
            Ok(v) => {
                let status = v["status"]
                    .as_str()
                    .map(String::from)
                    .unwrap_or_else(|| format!("STATUS_{}", v["status"]));
                TriggerOutcome {
                    ok: status == "TRIGGER_GAME_ACTION_STATUS_OK",
                    status,
                    message: v["message"].as_str().unwrap_or_default().to_string(),
                }
            }
            Err(s) => TriggerOutcome {
                ok: false,
                status: grpc_code(&s),
                message: s.message().to_string(),
            },
        }
    }

    /// Opens the stream of telemetry frames, still encoded.
    pub async fn stream(&self) -> Result<Streaming<Vec<u8>>, Status> {
        let body = self
            .schema
            .encode("TelemetryStreamRequest", &json!({}))
            .map_err(Status::internal)?;
        let (mut grpc, path) = self.prepare(STREAM).await?;
        Ok(grpc
            .server_streaming(self.request(body), path, RawCodec)
            .await?
            .into_inner())
    }
}

/// Whether anything listens on the address.
pub async fn probe(addr: &str, timeout: Duration) -> bool {
    let connection = tokio::net::TcpStream::connect(addr);
    matches!(tokio::time::timeout(timeout, connection).await, Ok(Ok(_)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pasted_passphrase_is_cleaned_and_checked() {
        assert_eq!(
            normalize_passphrase("  amber-falcon-drift\r\n"),
            Ok("amber-falcon-drift".into())
        );
        assert_eq!(
            normalize_passphrase("\"amber-falcon-drift\""),
            Ok("amber-falcon-drift".into())
        );
        assert_eq!(
            normalize_passphrase("my own pass 42!"),
            Ok("my own pass 42!".into())
        );
        assert_eq!(normalize_passphrase("   "), Err(PassphraseError::Empty));
        assert_eq!(
            normalize_passphrase(&"a".repeat(129)),
            Err(PassphraseError::TooLong)
        );
        assert_eq!(
            normalize_passphrase(&"a".repeat(128)).map(|p| p.len()),
            Ok(128)
        );
        assert_eq!(
            normalize_passphrase("café-crème"),
            Err(PassphraseError::Characters)
        );
    }
}
