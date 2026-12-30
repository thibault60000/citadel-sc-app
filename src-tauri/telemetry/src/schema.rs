//! The service's protobuf schema, read at run time from a FileDescriptorSet: the bundled copy, or a newer one the
//! player extracted after a patch. A patch that adds fields then only adds keys to the JSON.
use prost_reflect::{DescriptorPool, DynamicMessage, MessageDescriptor, SerializeOptions};
use serde::Serialize;
use serde_json::Value;

pub const PACKAGE: &str = "sc.game.telemetry.v1";
pub const SERVICE: &str = "sc.game.telemetry.v1.GameTelemetryService";
pub const STREAM: &str = "TelemetryStream";
pub const LIST: &str = "ListTriggerableActions";
pub const TRIGGER: &str = "TriggerGameAction";

pub const BUNDLED: &[u8] = include_bytes!("../schema/sc_telemetry.desc");
/// Game build the bundled schema was extracted from.
pub const BUNDLED_BUILD: &str = "5.0.202.35026 PTU (13273298)";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SchemaInfo {
    /// `bundled`, or the path of the file.
    pub source: String,
    pub build: String,
    /// Top-level fields of a frame, such as `vehicle` and `actor`.
    pub sections: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct Schema {
    pool: DescriptorPool,
    pub info: SchemaInfo,
}

#[derive(Debug, Clone, PartialEq)]
pub enum SchemaError {
    /// Not a FileDescriptorSet.
    Unreadable(String),
    /// Without the service, or a method or message the app needs.
    Incompatible(String),
}

impl std::fmt::Display for SchemaError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            SchemaError::Unreadable(e) => write!(f, "unreadable schema: {e}"),
            SchemaError::Incompatible(e) => write!(f, "incompatible schema: {e}"),
        }
    }
}

fn options() -> SerializeOptions {
    // proto3 does not send default values, so a missing field must stay missing rather than become 0 or false.
    SerializeOptions::new()
        .skip_default_fields(true)
        .use_proto_field_name(true)
        .stringify_64_bit_integers(false)
}

impl Schema {
    pub fn bundled() -> Self {
        Self::from_bytes(BUNDLED, "bundled", BUNDLED_BUILD).expect("the bundled schema is valid")
    }

    pub fn from_bytes(bytes: &[u8], source: &str, build: &str) -> Result<Self, SchemaError> {
        let pool =
            DescriptorPool::decode(bytes).map_err(|e| SchemaError::Unreadable(e.to_string()))?;
        let service = pool
            .get_service_by_name(SERVICE)
            .ok_or_else(|| SchemaError::Incompatible(format!("no {SERVICE}")))?;
        for m in [STREAM, LIST, TRIGGER] {
            if !service.methods().any(|x| x.name() == m) {
                return Err(SchemaError::Incompatible(format!("no method {m}")));
            }
        }
        let schema = Schema {
            pool,
            info: SchemaInfo {
                source: source.into(),
                build: build.into(),
                sections: vec![],
            },
        };
        let sections = schema
            .message("TelemetryStreamResponse")?
            .fields()
            .map(|f| f.name().to_string())
            .collect();
        Ok(Schema {
            info: SchemaInfo {
                sections,
                ..schema.info.clone()
            },
            ..schema
        })
    }

    pub fn message(&self, name: &str) -> Result<MessageDescriptor, SchemaError> {
        self.pool
            .get_message_by_name(&format!("{PACKAGE}.{name}"))
            .ok_or_else(|| SchemaError::Incompatible(format!("no message {name}")))
    }

    pub fn method_path(&self, method: &str) -> String {
        format!("/{SERVICE}/{method}")
    }

    /// Decodes a message to JSON and counts the fields newer than the schema.
    pub fn decode(&self, name: &str, bytes: &[u8]) -> Result<(Value, usize), String> {
        let desc = self.message(name).map_err(|e| e.to_string())?;
        let msg = DynamicMessage::decode(desc, bytes).map_err(|e| e.to_string())?;
        let unknown = count_unknown(&msg);
        let value = msg
            .serialize_with_options(serde_json::value::Serializer, &options())
            .map_err(|e| e.to_string())?;
        Ok((value, unknown))
    }

    /// Decodes with default values included, for answers where `status` matters even when it is 0.
    pub fn decode_full(&self, name: &str, bytes: &[u8]) -> Result<Value, String> {
        let desc = self.message(name).map_err(|e| e.to_string())?;
        let msg = DynamicMessage::decode(desc, bytes).map_err(|e| e.to_string())?;
        msg.serialize_with_options(
            serde_json::value::Serializer,
            &options().skip_default_fields(false),
        )
        .map_err(|e| e.to_string())
    }

    pub fn encode(&self, name: &str, value: &Value) -> Result<Vec<u8>, String> {
        use prost_reflect::prost::Message;
        let desc = self.message(name).map_err(|e| e.to_string())?;
        let msg = DynamicMessage::deserialize(desc, value).map_err(|e| e.to_string())?;
        Ok(msg.encode_to_vec())
    }
}

fn count_unknown(msg: &DynamicMessage) -> usize {
    use prost_reflect::Value as V;
    let mut n = msg.unknown_fields().count();
    for (_, v) in msg.fields() {
        n += match v {
            V::Message(m) => count_unknown(m),
            V::List(items) => items
                .iter()
                .filter_map(|x| x.as_message())
                .map(count_unknown)
                .sum(),
            _ => 0,
        };
    }
    n
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_bundled_schema_has_the_service_and_the_stream_sections() {
        let s = Schema::bundled();
        for x in ["vehicle", "actor", "weapons", "events", "game", "header"] {
            assert!(s.info.sections.iter().any(|y| y == x), "{x}");
        }
        assert_eq!(
            s.method_path(STREAM),
            "/sc.game.telemetry.v1.GameTelemetryService/TelemetryStream"
        );
    }

    #[test]
    fn a_frame_goes_and_comes_back_without_its_defaults() {
        let s = Schema::bundled();
        let frame = json!({
            "vehicle": { "state": { "name": "MISC_Prospector_1", "lights_enabled": false,
                "flight": { "state": { "is_landed": true, "gear": "VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYED" } } } },
            "actor": { "vitals": { "health": { "current": 100.0, "max": 100.0 } }, "state": { "uec_balance": 125000 } }
        });
        let bytes = s.encode("TelemetryStreamResponse", &frame).unwrap();
        let (back, unknown) = s.decode("TelemetryStreamResponse", &bytes).unwrap();
        assert_eq!(unknown, 0);
        assert_eq!(
            back["vehicle"]["state"]["flight"]["state"]["gear"],
            "VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYED"
        );
        // `false` is a default value.
        assert!(back["vehicle"]["state"].get("lights_enabled").is_none());
        assert_eq!(back["actor"]["state"]["uec_balance"], 125000);
        assert!(back.get("weapons").is_none());
    }

    #[test]
    fn fields_newer_than_the_schema_are_counted_not_fatal() {
        let s = Schema::bundled();
        // Field 99 is unknown to this schema.
        let mut bytes = s
            .encode(
                "TelemetryStreamResponse",
                &json!({ "turret": { "light_amplification": true } }),
            )
            .unwrap();
        bytes.extend_from_slice(&[0x98, 0x06, 0x01]);
        let (back, unknown) = s.decode("TelemetryStreamResponse", &bytes).unwrap();
        assert_eq!(unknown, 1);
        assert_eq!(back["turret"]["light_amplification"], true);
    }

    #[test]
    fn a_schema_without_the_service_is_incompatible() {
        assert!(matches!(
            Schema::from_bytes(b"\x01\x02", "x", "x"),
            Err(SchemaError::Unreadable(_))
        ));
        assert!(matches!(
            Schema::from_bytes(&[], "x", "x"),
            Err(SchemaError::Incompatible(_))
        ));
    }

    #[test]
    fn the_status_of_an_answer_is_read_even_when_it_is_zero() {
        let s = Schema::bundled();
        let v = s.decode_full("TriggerGameActionResponse", &[]).unwrap();
        assert_eq!(v["status"], "TRIGGER_GAME_ACTION_STATUS_UNSPECIFIED");
    }
}
