//! Simulates the game's telemetry service on 127.0.0.1:2942, to run the app without the game.
//!
//! ```text
//! cargo run --example mock --features mock
//! cargo run --example mock --features mock -- 4.10                               # no actions, as in 4.10
//! cargo run --example mock --features mock -- --passphrase amber-falcon-drift
//! ```
use citadelle_telemetry::mock::{serve, Mock, MockOptions};
use citadelle_telemetry::{Schema, DEFAULT_ADDR};

#[tokio::main(flavor = "current_thread")]
async fn main() {
    let args: Vec<String> = std::env::args().collect();
    let actions = !args.iter().any(|a| a == "4.10");
    let addr = std::env::var("CITADELLE_TELEMETRY_ADDR").unwrap_or_else(|_| DEFAULT_ADDR.into());
    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .expect("the port is free");
    println!(
        "simulated telemetry on {addr} (actions {})",
        if actions { "on" } else { "off" }
    );
    let passphrase = args
        .iter()
        .position(|a| a == "--passphrase")
        .and_then(|i| args.get(i + 1))
        .cloned();
    if let Some(p) = &passphrase {
        println!("passphrase: {p}");
    }
    let mock = Mock::new(
        Schema::bundled(),
        MockOptions {
            actions,
            passphrase,
            ..Default::default()
        },
    );
    serve(listener, mock).await.expect("served");
}
