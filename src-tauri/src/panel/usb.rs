//! USB access to the panel through WinUSB, which allows one program at a time.
use super::wire::{handshake, Model, Pipe, LY, LY1};
use nusb::transfer::RequestBuffer;
use nusb::{DeviceInfo, Interface};
use std::future::Future;
use std::time::Duration;
use tokio::time::timeout;

const VENDOR: u16 = 0x0416;
const TIMEOUT: Duration = Duration::from_secs(2);

pub struct Usb {
    pub product: u16,
    interface: Interface,
    endpoint_out: u8,
    endpoint_in: u8,
}

pub fn plugged() -> Option<DeviceInfo> {
    nusb::list_devices()
        .ok()?
        .find(|d| d.vendor_id() == VENDOR && [LY, LY1].contains(&d.product_id()))
}

/// Fails with `absent` when the panel is not plugged in, and `busy` when another program holds it or its driver is
/// missing.
pub async fn open() -> Result<(Usb, Model), String> {
    let info = plugged().ok_or("absent")?;
    let product = info.product_id();
    let dev = info.open().map_err(|e| busy("open", e))?;
    let (number, endpoint_out, endpoint_in) = {
        let conf = dev
            .active_configuration()
            .map_err(|e| busy("configuration", e))?;
        let found = conf
            .interface_alt_settings()
            .filter(|alt| alt.alternate_setting() == 0)
            .find_map(|alt| {
                let endpoints: Vec<u8> = alt.endpoints().map(|e| e.address()).collect();
                // The high bit of an address marks an IN endpoint.
                let output = endpoints.iter().find(|a| **a < 0x80)?;
                let input = endpoints.iter().find(|a| **a >= 0x80)?;
                Some((alt.interface_number(), *output, *input))
            });
        found.ok_or("endpoints")?
    };
    let interface = dev.claim_interface(number).map_err(|e| busy("claim", e))?;
    let usb = Usb {
        product,
        interface,
        endpoint_out,
        endpoint_in,
    };
    let model = handshake(&usb, product).await?;
    Ok((usb, model))
}

fn busy(step: &str, e: impl std::fmt::Display) -> String {
    eprintln!("citadelle: panel {step}: {e}");
    "busy".into()
}

impl Pipe for Usb {
    fn write(&self, data: Vec<u8>) -> impl Future<Output = Result<(), String>> + Send {
        let sent = self.interface.bulk_out(self.endpoint_out, data);
        async {
            let done = timeout(TIMEOUT, sent).await.map_err(|_| "write timeout")?;
            done.status.map_err(|e| e.to_string())
        }
    }

    fn read(&self) -> impl Future<Output = Result<Vec<u8>, String>> + Send {
        let got = self
            .interface
            .bulk_in(self.endpoint_in, RequestBuffer::new(512));
        async {
            let done = timeout(TIMEOUT, got).await.map_err(|_| "read timeout")?;
            done.into_result().map_err(|e| e.to_string())
        }
    }
}
