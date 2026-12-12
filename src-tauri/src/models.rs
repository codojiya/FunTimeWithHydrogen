use crate::db::{load_settings, DbState};
use crate::hardware::detect_hardware_info;
use crate::logger::{app_data_dir, log_event};
use crate::pipeline::ensure_ollama_running_async;
use reqwest::header::RANGE;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use sysinfo::Disks;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelFile {
    pub name: String,
    pub url: String,
    pub bytes: u64,
    pub sha256: String,
    #[serde(default)]
    pub verify: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelSource {
    #[serde(rename = "type")]
    pub source_type: String,
    pub repo: Option<String>,
    pub model: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelManifestEntry {
    pub id: String,
    pub category: String,
    pub display_name: String,
    pub description: String,
    pub source: ModelSource,
    #[serde(default)]
    pub files: Vec<ModelFile>,
    #[serde(default)]
    pub requires_hf_token: Option<bool>,
    pub disk_size_mb: u64,
    pub min_ram_gb: u64,
    pub min_vram_gb: u64,
    pub languages: Vec<String>,
    pub speed_rating: u8,
    pub accuracy_rating: u8,
    pub tier: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelEntry {
    pub id: String,
    pub category: String,
    pub display_name: String,
    pub description: String,
    pub source: ModelSource,
    pub files: Vec<ModelFile>,
    pub requires_hf_token: bool,
    pub disk_size_mb: u64,
    pub min_ram_gb: u64,
    pub min_vram_gb: u64,
    pub languages: Vec<String>,
    pub speed_rating: u8,
    pub accuracy_rating: u8,
    pub tier: String,
    pub status: String,
    pub bytes_downloaded: u64,
    pub progress_percent: f64,
    pub speed_mbps: f64,
    pub eta_seconds: Option<u64>,
    pub error_message: Option<String>,
    pub recommended: bool,
    pub active: bool,
}

#[derive(Debug, Clone)]
pub struct DownloadControl {
    pub paused: bool,
    pub cancelled: bool,
    pub progress_percent: f64,
    pub speed_mbps: f64,
    pub eta_seconds: Option<u64>,
    pub bytes_downloaded: u64,
}

pub type DownloadMap = Arc<Mutex<HashMap<String, DownloadControl>>>;

pub fn models_base_dir(db: &DbState) -> PathBuf {
    let custom = {
        let conn = db.0.lock().unwrap();
        load_settings(&conn).models_folder
    };
    let dir = if custom.trim().is_empty() {
        app_data_dir().join("models")
    } else {
        PathBuf::from(custom)
    };
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn load_manifest() -> Vec<ModelManifestEntry> {
    let embedded = include_str!("../../models/models.json");
    #[derive(Deserialize)]
    struct Root {
        models: Vec<ModelManifestEntry>,
    }
    serde_json::from_str::<Root>(embedded)
        .map(|r| r.models)
        .unwrap_or_default()
}

pub fn list_models_with_state(
    db: &DbState,
    downloads: &DownloadMap,
    active_speech: &str,
    active_summary: &str,
) -> Vec<ModelEntry> {
    let manifest = load_manifest();
    let hw = detect_hardware_info();
    let base_dir = models_base_dir(db);
    let dl_guard = downloads.lock().unwrap();
    let conn = db.0.lock().unwrap();

    manifest
        .into_iter()
        .map(|m| {
            let db_row: Option<(String, u64)> = conn
                .query_row(
                    "SELECT status, bytes_downloaded FROM models WHERE id = ?1",
                    params![m.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .ok();

            let model_dir = base_dir.join(&m.id);
            let files_exist = if m.source.source_type == "huggingface" && !m.files.is_empty() {
                m.files.iter().all(|f| model_dir.join(&f.name).exists())
            } else {
                false
            };

            let mut status = db_row
                .as_ref()
                .map(|r| r.0.clone())
                .unwrap_or_else(|| "not_installed".to_string());

            if files_exist && status != "downloading" {
                status = "installed".to_string();
            }

            let mut progress_percent = if status == "installed" { 100.0 } else { 0.0 };
            let mut speed_mbps = 0.0;
            let mut eta_seconds = None;
            let mut bytes_downloaded = db_row.map(|r| r.1).unwrap_or(0);

            if let Some(ctrl) = dl_guard.get(&m.id) {
                if !ctrl.cancelled && !ctrl.paused {
                    status = "downloading".to_string();
                }
                progress_percent = ctrl.progress_percent;
                speed_mbps = ctrl.speed_mbps;
                eta_seconds = ctrl.eta_seconds;
                bytes_downloaded = ctrl.bytes_downloaded;
            }

            let recommended =
                m.id == hw.recommended_speech || m.id == hw.recommended_summary;
            let active = m.id == active_speech || m.id == active_summary;

            ModelEntry {
                id: m.id,
                category: m.category,
                display_name: m.display_name,
                description: m.description,
                source: m.source,
                files: m.files,
                requires_hf_token: m.requires_hf_token.unwrap_or(false),
                disk_size_mb: m.disk_size_mb,
                min_ram_gb: m.min_ram_gb,
                min_vram_gb: m.min_vram_gb,
                languages: m.languages,
                speed_rating: m.speed_rating,
                accuracy_rating: m.accuracy_rating,
                tier: m.tier,
                status,
                bytes_downloaded,
                progress_percent,
                speed_mbps,
                eta_seconds,
                error_message: None,
                recommended,
                active,
            }
        })
        .collect()
}

pub fn check_disk_space_mb(target_dir: &Path, needed_mb: u64) -> Result<(), String> {
    let disks = Disks::new_with_refreshed_list();
    let target_str = target_dir.to_string_lossy().to_lowercase();

    let matching_avail_mb = disks
        .iter()
        .filter(|d| {
            let mp = d.mount_point().to_string_lossy().to_lowercase();
            target_str.starts_with(&mp)
        })
        .max_by_key(|d| d.mount_point().to_string_lossy().len())
        .map(|d| d.available_space() / (1024 * 1024))
        .unwrap_or_else(|| {
            disks
                .iter()
                .map(|d| d.available_space() / (1024 * 1024))
                .max()
                .unwrap_or(0)
        });

    if matching_avail_mb < needed_mb + 2048 {
        return Err(format!(
            "Not enough free disk space on target drive. Need at least {} MB free (model + 2 GB buffer).",
            needed_mb + 2048
        ));
    }
    Ok(())
}

pub fn sha256_file(path: &Path) -> Result<String, String> {
    let mut file = File::open(path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = file.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

pub async fn start_model_download(
    app: AppHandle,
    db: Arc<DbState>,
    downloads: DownloadMap,
    model_id: String,
) -> Result<(), String> {
    let manifest = load_manifest();
    let model = manifest
        .into_iter()
        .find(|m| m.id == model_id)
        .ok_or_else(|| format!("Unknown model: {}", model_id))?;

    let base_dir = models_base_dir(&db);
    check_disk_space_mb(&base_dir, model.disk_size_mb)?;

    {
        let mut map = downloads.lock().unwrap();
        if map.contains_key(&model_id) {
            return Err(format!("Download already in progress for {}", model_id));
        }
        map.insert(
            model_id.clone(),
            DownloadControl {
                paused: false,
                cancelled: false,
                progress_percent: 0.0,
                speed_mbps: 0.0,
                eta_seconds: None,
                bytes_downloaded: 0,
            },
        );
    }

    if model.source.source_type == "ollama" {
        return pull_ollama_model(app, db, downloads, model).await;
    }

    let model_dir = base_dir.join(&model.id);
    fs::create_dir_all(&model_dir).map_err(|e| e.to_string())?;

    let total_bytes: u64 = model.files.iter().map(|f| f.bytes).sum();
    let mut completed_bytes: u64 = 0;

fn download_http_client() -> Result<&'static reqwest::Client, String> {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    if let Some(c) = CLIENT.get() {
        return Ok(c);
    }
    let built = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(30))
        .read_timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;
    Ok(CLIENT.get_or_init(|| built))
}

    let client = download_http_client()?;

    for file_spec in &model.files {
        let final_path = model_dir.join(&file_spec.name);
        if final_path.exists() {
            completed_bytes += file_spec.bytes;
            continue;
        }

        let partial_path = model_dir.join(format!("{}.partial", file_spec.name));
        let mut last_err = String::new();
        let mut file_done = false;

        for attempt in 1..=3 {
            let mut existing_len = partial_path.metadata().map(|m| m.len()).unwrap_or(0);
            let mut req = client.get(&file_spec.url);
            if existing_len > 0 {
                req = req.header(RANGE, format!("bytes={}-", existing_len));
            }

            let mut resp = match req.send().await {
                Ok(r) => r,
                Err(e) => {
                    last_err = format!("Network error (attempt {}/3): {}", attempt, e);
                    tokio::time::sleep(Duration::from_secs(2)).await;
                    continue;
                }
            };

            if resp.status().as_u16() == 416 {
                existing_len = 0;
                let _ = fs::remove_file(&partial_path);
                resp = match client.get(&file_spec.url).send().await {
                    Ok(r) => r,
                    Err(e) => {
                        last_err = e.to_string();
                        continue;
                    }
                };
            }

            if !resp.status().is_success() && resp.status().as_u16() != 206 {
                last_err = format!("HTTP {}", resp.status());
                tokio::time::sleep(Duration::from_secs(2)).await;
                continue;
            }

            let mut out = if existing_len > 0 && resp.status().as_u16() == 206 {
                OpenOptions::new()
                    .append(true)
                    .open(&partial_path)
                    .map_err(|e| e.to_string())?
            } else {
                existing_len = 0;
                File::create(&partial_path).map_err(|e| e.to_string())?
            };

            let start_time = Instant::now();
            let mut session_bytes: u64 = 0;
            let mut last_emit = Instant::now();
            let mut stream_err: Option<String> = None;

            loop {
                match resp.chunk().await {
                    Ok(Some(chunk)) => {
                        {
                            let map = downloads.lock().unwrap();
                            if let Some(ctrl) = map.get(&model_id) {
                                if ctrl.cancelled {
                                    let _ = fs::remove_file(&partial_path);
                                    return Ok(());
                                }
                                if ctrl.paused {
                                    return Ok(());
                                }
                            }
                        }

                        out.write_all(&chunk).map_err(|e| e.to_string())?;
                        existing_len += chunk.len() as u64;
                        session_bytes += chunk.len() as u64;

                        if last_emit.elapsed() >= Duration::from_millis(250) {
                            let elapsed = start_time.elapsed().as_secs_f64().max(0.1);
                            let speed_bps = session_bytes as f64 / elapsed;
                            let speed_mbps = (speed_bps * 8.0) / 1_000_000.0;
                            let current_total = completed_bytes + existing_len;
                            let pct = if total_bytes > 0 {
                                (current_total as f64 / total_bytes as f64) * 100.0
                            } else {
                                0.0
                            };
                            let remaining = total_bytes.saturating_sub(current_total);
                            let eta = if speed_bps > 1024.0 {
                                Some((remaining as f64 / speed_bps) as u64)
                            } else {
                                None
                            };

                            {
                                let mut map = downloads.lock().unwrap();
                                if let Some(ctrl) = map.get_mut(&model_id) {
                                    ctrl.progress_percent = pct;
                                    ctrl.speed_mbps = speed_mbps;
                                    ctrl.eta_seconds = eta;
                                    ctrl.bytes_downloaded = current_total;
                                }
                            }

                            let _ = app.emit(
                                "model-download-progress",
                                serde_json::json!({
                                    "model_id": model_id,
                                    "percent": pct,
                                    "speed_mbps": speed_mbps,
                                    "eta_seconds": eta,
                                }),
                            );
                            last_emit = Instant::now();
                        }
                    }
                    Ok(None) => {
                        break;
                    }
                    Err(e) => {
                        stream_err = Some(format!("Stream interrupted (attempt {}/3): {}", attempt, e));
                        break;
                    }
                }
            }

            drop(out);

            if let Some(err) = stream_err {
                last_err = err;
                log_event("WARN", "models", &last_err);
                tokio::time::sleep(Duration::from_secs(2)).await;
                continue;
            }

            file_done = true;
            break;
        }

        if !file_done {
            let conn = db.0.lock().unwrap();
            let _ = conn.execute(
                "INSERT INTO models (id, category, status, path, bytes_downloaded, sha_verified)
                 VALUES (?1, ?2, 'failed', '', 0, 0)
                 ON CONFLICT(id) DO UPDATE SET status='failed'",
                params![model.id, model.category],
            );
            return Err(format!("Failed downloading {}: {}", file_spec.name, last_err));
        }

        if file_spec.verify.unwrap_or(false) && !file_spec.sha256.is_empty() {
            let actual = sha256_file(&partial_path)?;
            if actual != file_spec.sha256 {
                let _ = fs::remove_file(&partial_path);
                return Err(format!(
                    "SHA-256 mismatch for {}. Expected {}, got {}",
                    file_spec.name, file_spec.sha256, actual
                ));
            }
        }

        fs::rename(&partial_path, &final_path).map_err(|e| e.to_string())?;
        completed_bytes += file_spec.bytes;
    }

    {
        let mut map = downloads.lock().unwrap();
        map.remove(&model_id);
    }

    {
        let conn = db.0.lock().unwrap();
        let _ = conn.execute(
            "INSERT INTO models (id, category, status, path, bytes_downloaded, sha_verified)
             VALUES (?1, ?2, 'installed', ?3, ?4, 1)
             ON CONFLICT(id) DO UPDATE SET status='installed', path=excluded.path, bytes_downloaded=excluded.bytes_downloaded",
            params![
                model.id,
                model.category,
                model_dir.to_string_lossy().to_string(),
                total_bytes as i64
            ],
        );
    }

    let _ = app.emit("model-download-done", &model_id);
    log_event("INFO", "models", &format!("Installed model {}", model_id));
    Ok(())
}

async fn pull_ollama_model(
    app: AppHandle,
    db: Arc<DbState>,
    downloads: DownloadMap,
    model: ModelManifestEntry,
) -> Result<(), String> {
    if !ensure_ollama_running_async().await {
        return Err("Ollama is not installed or could not be started. Install Ollama and retry.".to_string());
    }

    let ollama_name = model.source.model.clone().unwrap_or(model.id.clone());
    let client = reqwest::Client::new();
    let mut resp = client
        .post("http://127.0.0.1:11434/api/pull")
        .json(&serde_json::json!({ "name": ollama_name, "stream": true }))
        .send()
        .await
        .map_err(|_| "Ollama is not running. Start Ollama and retry.".to_string())?;

    if !resp.status().is_success() {
        return Err(format!("Ollama pull failed with status {}", resp.status()));
    }

    let mut buffer = String::new();
    let start_time = Instant::now();
    let mut last_emit = Instant::now();

    while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
        {
            let map = downloads.lock().unwrap();
            if let Some(ctrl) = map.get(&model.id) {
                if ctrl.cancelled || ctrl.paused {
                    return Ok(());
                }
            }
        }

        buffer.push_str(&String::from_utf8_lossy(&chunk));
        while let Some(idx) = buffer.find('\n') {
            let line = buffer[..idx].trim().to_string();
            buffer = buffer[idx + 1..].to_string();
            if line.is_empty() {
                continue;
            }
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&line) {
                if let Some(err_msg) = val.get("error").and_then(|v| v.as_str()) {
                    return Err(format!("Ollama pull error: {}", err_msg));
                }
                let total = val.get("total").and_then(|v| v.as_f64()).unwrap_or(0.0);
                let completed = val.get("completed").and_then(|v| v.as_f64()).unwrap_or(0.0);
                let pct = if total > 0.0 {
                    (completed / total) * 100.0
                } else {
                    0.0
                };
                let elapsed = start_time.elapsed().as_secs_f64().max(0.1);
                let speed_bps = completed / elapsed;
                let speed_mbps = (speed_bps * 8.0) / 1_000_000.0;
                let eta = if total > completed && speed_bps > 1024.0 {
                    Some(((total - completed) / speed_bps) as u64)
                } else {
                    None
                };

                {
                    let mut map = downloads.lock().unwrap();
                    if let Some(ctrl) = map.get_mut(&model.id) {
                        ctrl.progress_percent = pct;
                        ctrl.speed_mbps = speed_mbps;
                        ctrl.eta_seconds = eta;
                        ctrl.bytes_downloaded = completed as u64;
                    }
                }

                if last_emit.elapsed() >= Duration::from_millis(250) {
                    let _ = app.emit(
                        "model-download-progress",
                        serde_json::json!({
                            "model_id": model.id,
                            "percent": pct,
                            "speed_mbps": speed_mbps,
                            "eta_seconds": eta
                        }),
                    );
                    last_emit = Instant::now();
                }
            }
        }
    }

    {
        let mut map = downloads.lock().unwrap();
        map.remove(&model.id);
    }

    {
        let conn = db.0.lock().unwrap();
        let _ = conn.execute(
            "INSERT INTO models (id, category, status, path, bytes_downloaded, sha_verified)
             VALUES (?1, ?2, 'installed', 'ollama', 0, 1)
             ON CONFLICT(id) DO UPDATE SET status='installed'",
            params![model.id, model.category],
        );
    }

    let _ = app.emit("model-download-done", &model.id);
    Ok(())
}

pub async fn check_ollama() -> (bool, Vec<String>) {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(3))
        .build()
        .unwrap_or_default();
    let Ok(resp) = client.get("http://127.0.0.1:11434/api/tags").send().await else {
        return (false, Vec::new());
    };
    if !resp.status().is_success() {
        return (false, Vec::new());
    }
    let Ok(val) = resp.json::<serde_json::Value>().await else {
        return (true, Vec::new());
    };
    let models = val
        .get("models")
        .and_then(|m| m.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.get("name").and_then(|n| n.as_str()).map(|s| s.to_string()))
                .collect()
        })
        .unwrap_or_default();
    (true, models)
}
