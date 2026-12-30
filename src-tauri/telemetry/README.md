# citadelle-telemetry

A client for the gRPC service Star Citizen opens on `127.0.0.1:2942`. It knows nothing about Tauri.

The service is not documented. The schema in `schema/` was read from the game's program by
[sc-telemetry-deck](https://github.com/Sokren/sc-telemetry-deck). It is loaded at run time, so a newer one can be tried
from the app without rebuilding.

## Simulated game

```sh
cargo run --example mock --features mock
cargo run --example mock --features mock -- 4.10
cargo run --example mock --features mock -- --passphrase amber-falcon-drift
```

The first one has everything, `4.10` is read-only, and the last one asks for the passphrase.

## What to know about the data

- A frame only carries the sections that changed. A missing section keeps its last value; inside a section that is
  present, a missing field has its default value.
- `altitude` is `3.4e38` when landed or far from any surface.
- Doors, deaths and respawns are never sent.
- The four values of `shields.faces` have no names, and their order is not confirmed.
- Axis actions are listed by the game but refused with `FILTERED`.
- The passphrase goes in the `authorization: Bearer` metadata of each call.

## After a game patch

Extract the new schema with [sc_make_proto](https://github.com/Purzifal/sc_make_proto), then build the descriptor:

```sh
python -m grpc_tools.protoc -I. --descriptor_set_out=sc_telemetry.desc sc_telemetry.proto
```

Load it from the app's Diagnostic panel first. If it works, replace the files in `schema/` and update `BUNDLED_BUILD` in
`src/schema.rs`.
