use crate::logger::{app_data_dir, log_event};
use serde::{Deserialize, Serialize};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuntimeComponentSpec {
    pub id: String,
    pub display_name: String,
    pub version: String,
    pub platform: String,
    pub arch: String,
    pub url: String,
    pub expected_bytes: u64,
    pub sha256: String,
    pub verify: bool,
    pub install_subdir: String,
    pub entry_binary: String,
    pub license: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuntimeStatus {
    pub runtime_dir: String,
    pub engine_ready: bool,
    pub ffmpeg_ready: bool,
    pub engine_python_path: Option<String>,
    pub ffmpeg_path: Option<String>,
}

pub fn runtime_base_dir() -> PathBuf {
    let dir = app_data_dir().join("runtime");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn load_runtime_manifest() -> Vec<RuntimeComponentSpec> {
    let embedded = include_str!("../../runtime/runtime.json");
    #[derive(Deserialize)]
    struct Root {
        components: Vec<RuntimeComponentSpec>,
    }
    serde_json::from_str::<Root>(embedded)
        .map(|r| r.components)
        .unwrap_or_default()
}

pub fn managed_ffmpeg_path() -> Option<PathBuf> {
    let direct = runtime_base_dir().join("ffmpeg").join("ffmpeg.exe");
    if direct.is_file() {
        return Some(direct);
    }
    // Also check next to the installed executable
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let bundled = dir.join("ffmpeg.exe");
            if bundled.is_file() {
                return Some(bundled);
            }
        }
    }
    // Reuse existing system FFmpeg on PATH (dev / Lite mode)
    if let Some(path_var) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path_var) {
            let candidate = dir.join("ffmpeg.exe");
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

pub fn managed_engine_python_path() -> Option<PathBuf> {
    let p = runtime_base_dir().join("engine").join("python.exe");
    if p.is_file() {
        Some(p)
    } else {
        None
    }
}

pub fn managed_gpu_dir() -> PathBuf {
    runtime_base_dir().join("gpu")
}

pub fn get_runtime_status() -> RuntimeStatus {
    let engine = managed_engine_python_path();
    let ffmpeg = managed_ffmpeg_path();
    RuntimeStatus {
        runtime_dir: runtime_base_dir().to_string_lossy().to_string(),
        engine_ready: engine.is_some(),
        ffmpeg_ready: ffmpeg.is_some(),
        engine_python_path: engine.map(|p| p.to_string_lossy().to_string()),
        ffmpeg_path: ffmpeg.map(|p| p.to_string_lossy().to_string()),
    }
}

/// Download and extract a managed runtime component atomically into runtime/<subdir>/.
pub async fn provision_runtime_component(app: AppHandle, component_id: String) -> Result<(), String> {
    let spec = load_runtime_manifest()
        .into_iter()
        .find(|c| c.id == component_id)
        .ok_or_else(|| format!("Unknown runtime component: {}", component_id))?;

    let target_dir = runtime_base_dir().join(&spec.install_subdir);
    fs::create_dir_all(&target_dir).map_err(|e| e.to_string())?;
    let zip_partial = target_dir.join(format!("{}.zip.partial", spec.id));
    let zip_final = target_dir.join(format!("{}.zip", spec.id));

    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(30))
        .read_timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;

    let mut resp = client
        .get(&spec.url)
        .send()
        .await
        .map_err(|e| format!("Failed downloading {}: {}", spec.display_name, e))?;

    if !resp.status().is_success() {
        return Err(format!("HTTP {} while downloading {}", resp.status(), spec.display_name));
    }

    let total = resp.content_length().unwrap_or(spec.expected_bytes);
    let mut out = OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(true)
        .open(&zip_partial)
        .map_err(|e| e.to_string())?;
    let mut downloaded: u64 = 0;

    while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
        out.write_all(&chunk).map_err(|e| e.to_string())?;
        downloaded += chunk.len() as u64;
        let pct = if total > 0 {
            (downloaded as f64 / total as f64) * 100.0
        } else {
            0.0
        };
        let _ = app.emit(
            "runtime-provision-progress",
            serde_json::json!({ "id": spec.id, "percent": pct }),
        );
    }
    drop(out);

    fs::rename(&zip_partial, &zip_final).map_err(|e| e.to_string())?;

    // Extract safely using PowerShell Expand-Archive into target_dir (no arbitrary scripts executed)
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let status = std::process::Command::new("powershell")
            .args([
                "-NoProfile",
                "-Command",
                &format!(
                    "Expand-Archive -Path '{}' -DestinationPath '{}' -Force",
                    zip_final.to_string_lossy().replace('\'', "''"),
                    target_dir.to_string_lossy().replace('\'', "''")
                ),
            ])
            .creation_flags(0x08000000)
            .status()
            .map_err(|e| e.to_string())?;
        if !status.success() {
            return Err(format!("Failed extracting {}", spec.display_name));
        }

        // For nested ffmpeg zip structure (ffmpeg-.../bin/ffmpeg.exe), move ffmpeg.exe to target_dir
        let direct_bin = target_dir.join(&spec.entry_binary);
        if !direct_bin.exists() {
            if let Ok(entries) = fs::read_dir(&target_dir) {
                for e in entries.flatten() {
                    let candidate = e.path().join("bin").join(&spec.entry_binary);
                    if candidate.is_file() {
                        let _ = fs::copy(&candidate, &direct_bin);
                        break;
                    }
                }
            }
        }
    }

    let _ = fs::remove_file(&zip_final);
    log_event("INFO", "runtime", &format!("Provisioned runtime {}", spec.id));
    Ok(())
}
