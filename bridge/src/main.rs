use keyring::Entry;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{self, Read, Write};
use std::net::TcpStream;
use std::path::PathBuf;
use std::process::Command;
use url::Url;

const MAX_MSG_BYTES: usize = 4096;

#[derive(Deserialize)]
struct IncomingMsg {
    url: String,
}

#[derive(Deserialize)]
struct IpcConfig {
    port: u16,
}

#[derive(Serialize)]
struct OutgoingMsg {
    ok: bool,
    queued: Option<u32>,
    error: Option<String>,
}

fn read_native_message() -> io::Result<Vec<u8>> {
    let mut len_buf = [0u8; 4];
    io::stdin().read_exact(&mut len_buf)?;
    let len = u32::from_le_bytes(len_buf) as usize;
    if len == 0 || len > MAX_MSG_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Message exceeds 4 KB limit or is empty",
        ));
    }
    let mut buf = vec![0u8; len];
    io::stdin().read_exact(&mut buf)?;
    Ok(buf)
}

fn write_native_message(msg: &OutgoingMsg) {
    let json = serde_json::to_vec(msg).unwrap_or_else(|_| b"{}".to_vec());
    let len = (json.len() as u32).to_le_bytes();
    let mut out = io::stdout();
    let _ = out.write_all(&len);
    let _ = out.write_all(&json);
    let _ = out.flush();
}

fn is_supported_url(raw: &str) -> bool {
    let Ok(u) = Url::parse(raw.trim()) else {
        return false;
    };
    let host = u.host_str().unwrap_or("").to_lowercase();
    let host = host.strip_prefix("www.").unwrap_or(&host);
    matches!(host, "youtu.be" | "youtube.com" | "m.youtube.com" | "instagram.com")
}

fn app_data_dir() -> PathBuf {
    dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("VideoTranscriber")
}

fn main() {
    let Ok(raw_bytes) = read_native_message() else {
        write_native_message(&OutgoingMsg {
            ok: false,
            queued: None,
            error: Some("Invalid message size".to_string()),
        });
        return;
    };

    let Ok(msg) = serde_json::from_slice::<IncomingMsg>(&raw_bytes) else {
        write_native_message(&OutgoingMsg {
            ok: false,
            queued: None,
            error: Some("Invalid JSON".to_string()),
        });
        return;
    };

    if !is_supported_url(&msg.url) {
        write_native_message(&OutgoingMsg {
            ok: false,
            queued: None,
            error: Some("Unsupported URL".to_string()),
        });
        return;
    }

    let ipc_path = app_data_dir().join("ipc.json");
    let secret = Entry::new("VideoTranscriber", "ipc_shared_secret")
        .ok()
        .and_then(|e| e.get_password().ok())
        .unwrap_or_default();

    if let Ok(cfg_str) = fs::read_to_string(&ipc_path) {
        if let Ok(cfg) = serde_json::from_str::<IpcConfig>(&cfg_str) {
            if let Ok(mut stream) = TcpStream::connect(("127.0.0.1", cfg.port)) {
                let payload = serde_json::json!({
                    "secret": secret,
                    "url": msg.url
                });
                if stream.write_all(payload.to_string().as_bytes()).is_ok() {
                    let mut resp = [0u8; 512];
                    if let Ok(n) = stream.read(&mut resp) {
                        if String::from_utf8_lossy(&resp[..n]).contains("\"ok\":true") {
                            write_native_message(&OutgoingMsg {
                                ok: true,
                                queued: Some(1),
                                error: None,
                            });
                            return;
                        }
                    }
                }
            }
        }
    }

    // App is closed: launch desktop app with --add-link <url>
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let app_exe = dir.join("Video Transcriber.exe");
            if app_exe.exists() && Command::new(app_exe).args(["--add-link", &msg.url]).spawn().is_ok() {
                write_native_message(&OutgoingMsg {
                    ok: true,
                    queued: Some(1),
                    error: None,
                });
                return;
            }
        }
    }

    write_native_message(&OutgoingMsg {
        ok: false,
        queued: None,
        error: Some("Desktop app not running".to_string()),
    });
}
