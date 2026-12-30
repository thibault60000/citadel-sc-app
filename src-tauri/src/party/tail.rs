use super::reader::Reader;
use crate::wounds::translated_parts;
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

/// Follows a log as it grows. Each game session starts a new file under the same name.
#[derive(Default)]
pub(super) struct Tail {
    path: PathBuf,
    pos: u64,
    /// The first bytes hold the creation time, which tells one session's file from the next.
    head: Vec<u8>,
    pub(super) reader: Reader,
}

impl Tail {
    pub(super) fn read(&mut self, path: &Path) -> std::io::Result<()> {
        let mut file = std::fs::File::open(path)?;
        let len = file.metadata()?.len();
        let mut head = vec![0u8; 128.min(len as usize)];
        file.read_exact(&mut head)?;
        if self.path != path || len < self.pos || !head.starts_with(&self.head) {
            *self = Tail {
                path: path.to_path_buf(),
                ..Tail::default()
            };
            if let Some(dir) = path.parent() {
                self.reader.wounds.learn(translated_parts(dir));
            }
        }
        self.head = head;
        if len == self.pos {
            return Ok(());
        }
        file.seek(SeekFrom::Start(self.pos))?;
        let mut lines = BufReader::with_capacity(256 * 1024, file);
        let mut buf = Vec::new();
        loop {
            buf.clear();
            let n = lines.read_until(b'\n', &mut buf)?;
            // A line still being written is read again, whole, on the next pass.
            if buf.last() != Some(&b'\n') {
                return Ok(());
            }
            self.pos += n as u64;
            self.reader.line(String::from_utf8_lossy(&buf).trim_end());
        }
    }
}
