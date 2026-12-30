use super::actions::ACTIONS;
use super::Mock;
use crate::client::RawCodec;
use crate::schema::{LIST, STREAM, TRIGGER};
use serde_json::{json, Value};
use std::convert::Infallible;
use std::pin::Pin;
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::task::{Context, Poll};
use std::time::Duration;
use tokio_stream::Stream;
use tonic::body::Body;
use tonic::codegen::http;
use tonic::server::{Grpc, NamedService, ServerStreamingService, UnaryService};
use tonic::{Request, Response, Status};

type BoxFut<T> = Pin<Box<dyn std::future::Future<Output = T> + Send>>;
type FrameStream = Pin<Box<dyn Stream<Item = Result<Vec<u8>, Status>> + Send>>;

#[derive(Clone)]
pub struct MockService(pub Arc<Mock>);

impl NamedService for MockService {
    const NAME: &'static str = crate::schema::SERVICE;
}

struct StreamSvc(Arc<Mock>);

impl ServerStreamingService<Vec<u8>> for StreamSvc {
    type Response = Vec<u8>;
    type ResponseStream = FrameStream;
    type Future = BoxFut<Result<Response<FrameStream>, Status>>;

    fn call(&mut self, _req: Request<Vec<u8>>) -> Self::Future {
        let mock = self.0.clone();
        Box::pin(async move {
            let (tx, rx) = tokio::sync::mpsc::channel::<Result<Vec<u8>, Status>>(32);
            tokio::spawn(async move {
                let mut tick =
                    tokio::time::interval(Duration::from_secs_f64(1.0 / mock.options.fps.max(0.5)));
                let mut seq = 0u64;
                loop {
                    tick.tick().await;
                    if mock.closed.load(Ordering::Relaxed) {
                        let _ = tx.send(Err(Status::unavailable("game closed"))).await;
                        return;
                    }
                    let bytes = match mock
                        .schema
                        .encode("TelemetryStreamResponse", &mock.frame(seq, mock.elapsed()))
                    {
                        Ok(b) => b,
                        Err(e) => {
                            let _ = tx.send(Err(Status::internal(e))).await;
                            return;
                        }
                    };
                    if tx.send(Ok(bytes)).await.is_err() {
                        return;
                    }
                    seq += 1;
                }
            });
            Ok(Response::new(
                Box::pin(tokio_stream::wrappers::ReceiverStream::new(rx)) as FrameStream,
            ))
        })
    }
}

struct UnarySvc(Arc<Mock>, &'static str);

impl UnaryService<Vec<u8>> for UnarySvc {
    type Response = Vec<u8>;
    type Future = BoxFut<Result<Response<Vec<u8>>, Status>>;

    fn call(&mut self, req: Request<Vec<u8>>) -> Self::Future {
        let mock = self.0.clone();
        let method = self.1;
        Box::pin(async move {
            if !mock.options.actions {
                return Err(Status::unimplemented(""));
            }
            let s = &mock.schema;
            let answer = if method == LIST {
                let actions: Vec<Value> = ACTIONS
                    .iter()
                    .map(|(n, c)| json!({ "action_name": n, "category": c, "holdable": *n == "v_invoke_ping" }))
                    .collect();
                s.encode(
                    "ListTriggerableActionsResponse",
                    &json!({ "actions": actions }),
                )
            } else {
                let (v, _) = s
                    .decode("TriggerGameActionRequest", req.get_ref())
                    .map_err(Status::invalid_argument)?;
                let (status, message) = mock.apply(v["action_name"].as_str().unwrap_or_default());
                s.encode(
                    "TriggerGameActionResponse",
                    &json!({ "status": status, "message": message }),
                )
            };
            answer.map(Response::new).map_err(Status::internal)
        })
    }
}

impl tower_service::Service<http::Request<Body>> for MockService {
    type Response = http::Response<Body>;
    type Error = Infallible;
    type Future = BoxFut<Result<http::Response<Body>, Infallible>>;

    fn poll_ready(&mut self, _cx: &mut Context<'_>) -> Poll<Result<(), Infallible>> {
        Poll::Ready(Ok(()))
    }

    fn call(&mut self, req: http::Request<Body>) -> Self::Future {
        let mock = self.0.clone();
        let path = req
            .uri()
            .path()
            .rsplit('/')
            .next()
            .unwrap_or_default()
            .to_string();
        let sent = req
            .headers()
            .get("authorization")
            .and_then(|v| v.to_str().ok())
            .map(String::from);
        Box::pin(async move {
            if let Some(p) = &mock.options.passphrase {
                if sent.as_deref() != Some(format!("Bearer {p}").as_str()) {
                    return Ok(Status::unauthenticated("passphrase").into_http());
                }
            }
            let mut grpc = Grpc::new(RawCodec);
            Ok(match path.as_str() {
                STREAM => grpc.server_streaming(StreamSvc(mock), req).await,
                LIST => grpc.unary(UnarySvc(mock, LIST), req).await,
                TRIGGER => grpc.unary(UnarySvc(mock, TRIGGER), req).await,
                _ => Status::unimplemented("").into_http(),
            })
        })
    }
}

/// Serves until the task is dropped.
pub async fn serve(listener: tokio::net::TcpListener, mock: Arc<Mock>) -> Result<(), String> {
    tonic::transport::Server::builder()
        .add_service(MockService(mock))
        .serve_with_incoming(tokio_stream::wrappers::TcpListenerStream::new(listener))
        .await
        .map_err(|e| e.to_string())
}
