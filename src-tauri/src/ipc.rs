use crate::links::parse_single_link;
use crate::logger::{app_data_dir, log_event};
use keyring::Entry;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

const CRED_SERVICE: &str = "VideoTranscriber";
const CRED_IPC_USER: &str = "ipc_shared_secret";
const CRED_HF_USER: &str = "huggingface_token";
const HOST_NAME: &str = "com.videotranscriber.bridge";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BrowserStatus {
    pub browser: String,
    pub connected: bool,
    pub registry_path: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct IpcConfig {
    port: u16,
}

pub fn get_or_create_ipc_secret() -> String {
    if let Ok(entry) = Entry::new(CRED_SERVICE, CRED_IPC_USER) {
        if let Ok(secret) = entry.get_password() {
            if !secret.is_empty() {
                return secret;
            }
        }
        let mut bytes = [0u8; 32];
        rand::thread_rng().fill_bytes(&mut bytes);
        let secret = hex::encode(bytes);
        let _ = entry.set_password(&secret);
        return secret;
    }
    "fallback-local-secret".to_string()
}

pub fn save_hf_token(token: &str) -> Result<(), String> {
    let entry = Entry::new(CRED_SERVICE, CRED_HF_USER).map_err(|e| e.to_string())?;
    entry.set_password(token.trim()).map_err(|e| e.to_string())
}

pub fn load_hf_token() -> Option<String> {
    let entry = Entry::new(CRED_SERVICE, CRED_HF_USER).ok()?;
    entry.get_password().ok().filter(|s| !s.is_empty())
}

pub fn clear_hf_token() -> Result<(), String> {
    let entry = Entry::new(CRED_SERVICE, CRED_HF_USER).map_err(|e| e.to_string())?;
    let _ = entry.delete_credential();
    Ok(())
}

/// Start localhost IPC server on 127.0.0.1:0 and write port to %APPDATA%\VideoTranscriber\ipc.json.
pub fn spawn_ipc_server(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let secret = get_or_create_ipc_secret();
        let Ok(listener) = TcpListener::bind("127.0.0.1:0").await else {
            log_event("ERROR", "ipc", "Failed to bind localhost IPC listener");
            return;
        };
        let Ok(addr) = listener.local_addr() else { return };
        let cfg = IpcConfig { port: addr.port() };
        let cfg_path = app_data_dir().join("ipc.json");
        if let Ok(json) = serde_json::to_string(&cfg) {
            let _ = fs::write(cfg_path, json);
        }
        log_event("INFO", "ipc", &format!("Listening on 127.0.0.1:{}", addr.port()));

        loop {
            let Ok((mut socket, _)) = listener.accept().await else { continue };
            let secret_clone = secret.clone();
            let app_clone = app.clone();
            tokio::spawn(async move {
                let mut buf = vec![0u8; 4096];
                let Ok(n) = socket.read(&mut buf).await else { return };
                if n == 0 || n >= 4096 {
                    let _ = socket
                        .write_all(br#"{"ok":false,"error":"Payload too large or empty"}"#)
                        .await;
                    return;
                }
                let text = String::from_utf8_lossy(&buf[..n]);
                let Ok(val) = serde_json::from_str::<serde_json::Value>(&text) else {
                    let _ = socket
                        .write_all(br#"{"ok":false,"error":"Invalid JSON"}"#)
                        .await;
                    return;
                };

                let req_secret = val.get("secret").and_then(|s| s.as_str()).unwrap_or("");
                if req_secret != secret_clone {
                    let _ = socket
                        .write_all(br#"{"ok":false,"error":"Unauthorized"}"#)
                        .await;
                    return;
                }

                let raw_url = val.get("url").and_then(|s| s.as_str()).unwrap_or("");
                let parsed = parse_single_link(raw_url);
                if !parsed.valid {
                    let _ = socket
                        .write_all(br#"{"ok":false,"error":"Unsupported URL"}"#)
                        .await;
                    return;
                }

                if let Some(norm) = parsed.normalized {
                    let _ = app_clone.emit("external-link", norm);
                    let _ = socket.write_all(br#"{"ok":true,"queued":1}"#).await;
                }
            });
        }
    });
}

fn registry_key_for_browser(browser: &str) -> Result<String, String> {
    match browser {
        "chrome" => Ok(format!(
            "Software\\Google\\Chrome\\NativeMessagingHosts\\{}",
            HOST_NAME
        )),
        "edge" => Ok(format!(
            "Software\\Microsoft\\Edge\\NativeMessagingHosts\\{}",
            HOST_NAME
        )),
        "brave" => Ok(format!(
            "Software\\BraveSoftware\\Brave-Browser\\NativeMessagingHosts\\{}",
            HOST_NAME
        )),
        _ => Err(format!("Unsupported browser: {}", browser)),
    }
}

fn manifest_path_for_browser(browser: &str) -> PathBuf {
    app_data_dir().join(format!("{}.{}.json", HOST_NAME, browser))
}

pub fn get_browser_statuses() -> Vec<BrowserStatus> {
    ["chrome", "edge", "brave"]
        .iter()
        .map(|b| {
            let reg_path = registry_key_for_browser(b).unwrap_or_default();
            #[cfg(target_os = "windows")]
            let connected = {
                use winreg::enums::HKEY_CURRENT_USER;
                use winreg::RegKey;
                let hkcu = RegKey::predef(HKEY_CURRENT_USER);
                hkcu.open_subkey(&reg_path).is_ok()
            };
            #[cfg(not(target_os = "windows"))]
            let connected = false;

            BrowserStatus {
                browser: (*b).to_string(),
                connected,
                registry_path: format!("HKCU\\{}", reg_path),
            }
        })
        .collect()
}

pub fn connect_browser(browser: &str, extension_id: &str) -> Result<(), String> {
    let reg_path = registry_key_for_browser(browser)?;
    let manifest_path = manifest_path_for_browser(browser);

    // Locate bridge binary next to app executable or in workspace target
    let current_exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_dir = current_exe.parent().unwrap_or_else(|| std::path::Path::new("."));
    let bridge_exe = exe_dir.join("videotranscriber-bridge.exe");

    let origin = if extension_id.trim().is_empty() {
        "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/".to_string()
    } else {
        format!("chrome-extension://{}/", extension_id.trim())
    };

    let manifest = serde_json::json!({
        "name": HOST_NAME,
        "description": "Video Transcriber Native Messaging Bridge",
        "path": bridge_exe.to_string_lossy(),
        "type": "stdio",
        "allowed_origins": [origin]
    });

    fs::write(
        &manifest_path,
        serde_json::to_string_pretty(&manifest).unwrap_or_default(),
    )
    .map_err(|e| e.to_string())?;

    #[cfg(target_os = "windows")]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let (key, _) = hkcu.create_subkey(&reg_path).map_err(|e| e.to_string())?;
        key.set_value("", &manifest_path.to_string_lossy().to_string())
            .map_err(|e| e.to_string())?;
    }

    log_event("INFO", "browser", &format!("Connected native host for {}", browser));
    Ok(())
}

pub fn disconnect_browser(browser: &str) -> Result<(), String> {
    let reg_path = registry_key_for_browser(browser)?;
    let manifest_path = manifest_path_for_browser(browser);
    let _ = fs::remove_file(manifest_path);

    #[cfg(target_os = "windows")]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let _ = hkcu.delete_subkey_all(&reg_path);
    }

    log_event("INFO", "browser", &format!("Disconnected native host for {}", browser));
    Ok(())
}
