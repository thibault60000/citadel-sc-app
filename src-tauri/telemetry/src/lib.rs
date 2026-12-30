//! Client for Star Citizen's local telemetry, a gRPC service of the game on 127.0.0.1:2942.
//!
//! The service came with 5.0. It is off by default, and protected by a passphrase since December 2026.
pub mod client;
pub mod diagnosis;
#[cfg(feature = "mock")]
pub mod mock;
pub mod policy;
pub mod schema;
pub mod supervisor;

pub use client::{
    normalize_passphrase, Client, GameAction, PassphraseError, TriggerOutcome, DEFAULT_ADDR,
    PASSPHRASE_MAX,
};
pub use schema::{Schema, SchemaError, SchemaInfo};
pub use supervisor::{Config, Handle, Phase, Report, Sink};
