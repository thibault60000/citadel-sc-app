//! Which peers and pages may talk to the server, and the addresses this computer is reachable at.
use std::net::{IpAddr, Ipv4Addr};

/// Private networks, this computer, and the shared range used by private tunnels (100.64.0.0/10).
pub(super) fn is_local(ip: IpAddr) -> bool {
    let v4 = match ip {
        IpAddr::V4(v) => v,
        IpAddr::V6(v) => match v.to_ipv4_mapped() {
            Some(v) => v,
            None => return v.is_loopback(),
        },
    };
    let octets = v4.octets();
    v4.is_loopback()
        || v4.is_private()
        || v4.is_link_local()
        || (octets[0] == 100 && (octets[1] & 0xc0) == 64)
}

/// The page must be requested by IP address. Refusing names blocks DNS rebinding, where a web site points its
/// own domain at this computer.
pub(super) fn host_allowed(host: &str) -> bool {
    let bare = host.split(':').next().unwrap_or_default();
    bare == "localhost" || bare.parse::<Ipv4Addr>().is_ok_and(|ip| is_local(ip.into()))
}

pub(super) fn origin_allowed(origin: &str) -> bool {
    origin.strip_prefix("http://").is_some_and(host_allowed)
}

fn is_virtual_adapter(name: &str) -> bool {
    const WORDS: [&str; 18] = [
        "vethernet",
        "wsl",
        "hyper-v",
        "virtual",
        "vmware",
        "vbox",
        "docker",
        "virbr",
        "br-",
        "veth",
        "tun",
        "tap",
        "wg",
        "zerotier",
        "tailscale",
        "vpn",
        "hamachi",
        "bluetooth",
    ];
    let name = name.to_lowercase();
    WORDS.iter().any(|x| name.contains(x))
}

/// This computer's addresses, the most likely one first and virtual adapters last.
pub(super) fn lan_ips() -> Vec<String> {
    // Connecting a UDP socket picks the outgoing interface without sending anything.
    let routed = std::net::UdpSocket::bind("0.0.0.0:0")
        .and_then(|s| s.connect("1.1.1.1:80").and_then(|_| s.local_addr()))
        .ok()
        .map(|a| a.ip());
    let mut ranked: Vec<(u8, String)> = if_addrs::get_if_addrs()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|i| match i.ip() {
            IpAddr::V4(ip) if is_local(ip.into()) && !ip.is_loopback() && !ip.is_link_local() => {
                let rank =
                    u8::from(is_virtual_adapter(&i.name)) * 2 + u8::from(routed != Some(ip.into()));
                Some((rank, ip.to_string()))
            }
            _ => None,
        })
        .collect();
    ranked.sort();
    ranked.dedup_by(|a, b| a.1 == b.1);
    ranked.into_iter().map(|x| x.1).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_local_network_is_answered() {
        for ip in [
            "192.168.1.20",
            "10.0.0.4",
            "172.20.1.1",
            "127.0.0.1",
            "100.100.4.2",
            "::ffff:192.168.1.9",
        ] {
            assert!(is_local(ip.parse().unwrap()), "{ip}");
        }
        for ip in ["8.8.8.8", "100.128.0.1", "172.32.0.1", "2001:db8::1"] {
            assert!(!is_local(ip.parse().unwrap()), "{ip}");
        }
    }

    #[test]
    fn requests_by_name_or_from_another_site_are_refused() {
        assert!(host_allowed("192.168.1.20:2946"));
        assert!(host_allowed("localhost:2946"));
        for h in ["evil.example:2946", "evil.example", "", "8.8.8.8:2946"] {
            assert!(!host_allowed(h), "{h}");
        }
        assert!(origin_allowed("http://192.168.1.20:2946"));
        assert!(!origin_allowed("https://evil.example") && !origin_allowed("null"));
    }
}
