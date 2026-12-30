//! USB protocol of the Trofeo Vision panels (Thermalright, 9.16 and 11.3 inches).
//!
//! They show the JPEG pictures they receive, and go back to their logo two or three seconds after the last one.
//! The protocol was worked out by thermalright-trcc-linux (Lexonight1); no code comes from it.
use std::future::Future;

/// Product ids of the two versions of the protocol.
pub const LY: u16 = 0x5408;
pub const LY1: u16 = 0x5409;

const CHUNK: usize = 512;
const HEAD: usize = 16;
const DATA: usize = CHUNK - HEAD;
const WRITE_SIZE: usize = 4096;

/// The USB pipes, behind a trait so the protocol can be tested without a panel.
pub trait Pipe {
    fn write(&self, data: Vec<u8>) -> impl Future<Output = Result<(), String>> + Send;
    fn read(&self) -> impl Future<Output = Result<Vec<u8>, String>> + Send;
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Model {
    pub w: u32,
    pub h: u32,
    /// Mounted upside down.
    pub turned: bool,
}

fn hello(product: u16) -> Vec<u8> {
    let mut out = vec![0; if product == LY { 2048 } else { CHUNK }];
    out[0] = 0x02;
    out[1] = 0xff;
    out[8] = 0x01;
    out
}

fn model(product: u16, r: &[u8]) -> Result<Model, String> {
    if r.len() < 23 || r[0] != 3 || r[1] != 0xff || r[8] != 1 {
        return Err("reply".into());
    }
    let (kind, sub) = if product == LY {
        (
            64 + if r[20] <= 3 { 1 } else { r[20] as u16 },
            r[22] as u16 + 1,
        )
    } else {
        (49 + r[20] as u16, r[22] as u16)
    };
    let (w, h) = match kind {
        65 | 66 => (1920, 462),
        68 => (1280, 480),
        69 => (1920, 440),
        _ => return Err(format!("model {kind}/{sub}")),
    };
    Ok(Model {
        w,
        h,
        turned: kind != 68 && !(2..=4).contains(&sub),
    })
}

/// Cuts a picture in 512-byte blocks, each with its own header.
fn blocks(product: u16, jpeg: &[u8]) -> Vec<u8> {
    let count = jpeg.len() / DATA + 1;
    let whole = if product == LY {
        count.next_multiple_of(4)
    } else {
        count
    };
    let mut out = vec![0; whole * CHUNK];
    for (i, block) in out.chunks_mut(CHUNK).take(count).enumerate() {
        let from = i * DATA;
        let part = &jpeg[from..jpeg.len().min(from + DATA)];
        block[0] = 0x01;
        block[1] = 0xff;
        block[2..6].copy_from_slice(&(jpeg.len() as u32).to_le_bytes());
        block[6..8].copy_from_slice(&(part.len() as u16).to_le_bytes());
        block[8] = if product == LY { 1 } else { 2 };
        block[9..11].copy_from_slice(&(count as u16).to_le_bytes());
        block[11..13].copy_from_slice(&(i as u16).to_le_bytes());
        block[HEAD..HEAD + part.len()].copy_from_slice(part);
    }
    out
}

/// Width and height from a JPEG's frame header.
pub fn jpeg_size(jpeg: &[u8]) -> Option<(u32, u32)> {
    let mut i = 2;
    while i + 9 <= jpeg.len() && jpeg[i] == 0xff {
        let two = |at: usize| u16::from_be_bytes([jpeg[at], jpeg[at + 1]]) as usize;
        // Every marker from C0 to CF starts a frame, except C4, C8 and CC.
        if matches!(jpeg[i + 1], 0xc0..=0xcf) && !matches!(jpeg[i + 1], 0xc4 | 0xc8 | 0xcc) {
            return Some((two(i + 7) as u32, two(i + 5) as u32));
        }
        i += 2 + two(i + 2);
    }
    None
}

pub async fn handshake(pipe: &impl Pipe, product: u16) -> Result<Model, String> {
    pipe.write(hello(product)).await?;
    model(product, &pipe.read().await?)
}

/// Sends a picture and waits for the panel to acknowledge it.
pub async fn send_picture(pipe: &impl Pipe, product: u16, jpeg: &[u8]) -> Result<(), String> {
    for part in blocks(product, jpeg).chunks(WRITE_SIZE) {
        pipe.write(part.to_vec()).await?;
    }
    pipe.read().await.map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    fn reply(a: u8, b: u8) -> Vec<u8> {
        let mut r = vec![0; 512];
        (r[0], r[1], r[8], r[20], r[22]) = (3, 0xff, 1, a, b);
        r
    }

    #[test]
    fn recognizes_the_models() {
        let wide = Model {
            w: 1920,
            h: 440,
            turned: false,
        };
        assert_eq!(model(LY, &reply(5, 1)), Ok(wide));
        assert_eq!(model(LY1, &reply(20, 2)), Ok(wide));
        // The 9.16-inch panel, upside down.
        let small = model(LY, &reply(1, 4)).unwrap();
        assert_eq!((small.w, small.h, small.turned), (1920, 462, true));
        assert!(model(LY, &reply(40, 1)).is_err());
        assert!(model(LY, &[3, 0xff]).is_err());
    }

    #[test]
    fn cuts_a_picture_in_blocks() {
        let jpeg: Vec<u8> = (0..1000).map(|i| i as u8).collect();
        let b = blocks(LY, &jpeg);
        // Three blocks, padded to four.
        assert_eq!(b.len(), 4 * 512);
        assert_eq!(&b[..13], &[1, 0xff, 0xe8, 3, 0, 0, 0xf0, 1, 1, 3, 0, 0, 0]);
        assert_eq!(
            &b[1024..1037],
            &[1, 0xff, 0xe8, 3, 0, 0, 8, 0, 1, 3, 0, 2, 0]
        );
        assert_eq!(&b[16..512], &jpeg[..496]);
        assert!(b[3 * 512..].iter().all(|x| *x == 0));
        assert_eq!(blocks(LY1, &jpeg).len(), 3 * 512);
        assert_eq!(blocks(LY1, &jpeg)[8], 2);
        // A full last block is followed by an empty one, as the vendor's program does.
        assert_eq!(blocks(LY1, &jpeg[..496]).len(), 2 * 512);
    }

    #[test]
    fn reads_the_size_of_a_picture() {
        let mut j = vec![0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8];
        j.extend([1, 184, 7, 128, 3]);
        assert_eq!(jpeg_size(&j), Some((1920, 440)));
        assert_eq!(jpeg_size(&j[..12]), None);
        assert_eq!(jpeg_size(b"nothing"), None);
    }

    struct Fake(Mutex<Vec<usize>>);
    impl Pipe for Fake {
        async fn write(&self, d: Vec<u8>) -> Result<(), String> {
            self.0.lock().unwrap().push(d.len());
            Ok(())
        }
        async fn read(&self) -> Result<Vec<u8>, String> {
            Ok(reply(5, 1))
        }
    }

    #[test]
    fn greets_the_panel_and_sends_a_picture() {
        let p = Fake(Mutex::new(Vec::new()));
        tauri::async_runtime::block_on(async {
            assert_eq!(handshake(&p, LY).await.unwrap().h, 440);
            send_picture(&p, LY, &[7; 5000]).await.unwrap();
        });
        // Eleven blocks, padded to twelve.
        assert_eq!(*p.0.lock().unwrap(), [2048, 4096, 2048]);
    }
}
