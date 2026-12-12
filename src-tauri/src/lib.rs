mod db;
mod hardware;
mod ipc;
mod links;
mod logger;
mod models;
mod pipeline;
mod runtime;

use crate::db::{
    get_calendar_summary as db_calendar, get_job_detail as db_job_detail, get_jobs as db_jobs,
    get_stack_items as db_stack, init_db, load_settings, regenerate_job_outputs,
    save_settings as db_save_settings, AppSettings, CalendarDaySummary, DbState, Job, JobDetail,
    StackItem,
};
use crate::hardware::{detect_hardware_info, HardwareInfo};
use crate::ipc::{
    clear_hf_token as ipc_clear_hf, connect_browser as ipc_connect_browser,
    disconnect_browser as ipc_disconnect_browser, get_browser_statuses as ipc_browser_statuses,
    load_hf_token, save_hf_token as ipc_save_hf, spawn_ipc_server, BrowserStatus,
};
use crate::links::{extract_and_parse_links, parse_single_link, ParsedLink};
use crate::logger::{app_data_dir, log_event, logs_dir, read_recent_logs, LogEntry};
use crate::models::{
    check_ollama, list_models_with_state, start_model_download, DownloadMap, ModelEntry,
};
use crate::pipeline::{
    create_job_record, kill_process_tree, run_job_pipeline, run_ollama_summary, ActivePids,
    CancelMap,
};
use chrono::Utc;
use rusqlite::params;
use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::sync::{atomic::Ordering, Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_clipboard_manager::ClipboardExt;
use uuid::Uuid;

pub struct AppState {
    pub db: Arc<DbState>,
    pub downloads: DownloadMap,
    pub cancels: CancelMap,
    pub active_pids: ActivePids,
    pub clipboard_enabled: Arc<std::sync::atomic::AtomicBool>,
}

#[derive(Serialize)]
pub struct AddStackResponse {
    pub added: Vec<StackItem>,
    pub duplicates: Vec<String>,
    pub invalid: Vec<ParsedLink>,
}

#[derive(Serialize)]
pub struct OllamaStatus {
    pub running: bool,
    pub models: Vec<String>,
}

#[tauri::command]
fn detect_hardware() -> HardwareInfo {
    detect_hardware_info()
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> AppSettings {
    let conn = state.db.0.lock().unwrap();
    load_settings(&conn)
}

#[tauri::command]
fn save_settings(state: State<'_, AppState>, settings: AppSettings) -> Result<(), String> {
    state
        .clipboard_enabled
        .store(settings.clipboard_watcher, Ordering::Relaxed);
    let conn = state.db.0.lock().unwrap();
    db_save_settings(&conn, &settings).map_err(|e| e.to_string())
}

#[tauri::command]
fn parse_links_from_text(text: String) -> Vec<ParsedLink> {
    extract_and_parse_links(&text)
}

#[tauri::command]
fn get_stack_items(state: State<'_, AppState>) -> Result<Vec<StackItem>, String> {
    let conn = state.db.0.lock().unwrap();
    db_stack(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
fn add_links_to_stack(
    state: State<'_, AppState>,
    text: String,
    source: String,
) -> Result<AddStackResponse, String> {
    let parsed = extract_and_parse_links(&text);
    let conn = state.db.0.lock().unwrap();
    let existing = db_stack(&conn).map_err(|e| e.to_string())?;
    let mut next_pos = existing.iter().map(|i| i.position).max().unwrap_or(0) + 1;

    let mut added = Vec::new();
    let mut duplicates = Vec::new();
    let mut invalid = Vec::new();

    for p in parsed {
        if !p.valid {
            let item = StackItem {
                id: Uuid::new_v4().to_string(),
                url: p.original.clone(),
                canonical_id: String::new(),
                platform: "youtube".to_string(),
                title: None,
                position: next_pos,
                status: "invalid".to_string(),
                source: source.clone(),
                error_message: p.error.clone(),
                created_at: Utc::now().to_rfc3339(),
            };
            next_pos += 1;
            let _ = conn.execute(
                "INSERT INTO stack_items (id, url, canonical_id, platform, title, position, status, source, error_message, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![
                    item.id, item.url, item.canonical_id, item.platform, item.title,
                    item.position, item.status, item.source, item.error_message, item.created_at
                ],
            );
            invalid.push(p);
            continue;
        }

        let cid = p.canonical_id.clone().unwrap_or_default();
        let norm = p.normalized.clone().unwrap_or_default();
        let plat = match p.platform {
            Some(crate::links::Platform::Instagram) => "instagram",
            _ => "youtube",
        };

        let in_stack = existing.iter().any(|e| e.canonical_id == cid)
            || added.iter().any(|e: &StackItem| e.canonical_id == cid);

        if in_stack {
            duplicates.push(cid);
            continue;
        }

        let in_library: bool = conn
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM jobs WHERE canonical_id = ?1 AND status = 'done')",
                params![cid],
                |r| r.get(0),
            )
            .unwrap_or(false);

        let item = StackItem {
            id: Uuid::new_v4().to_string(),
            url: norm,
            canonical_id: cid,
            platform: plat.to_string(),
            title: None,
            position: next_pos,
            status: if in_library {
                "duplicate".to_string()
            } else {
                "ready".to_string()
            },
            source: source.clone(),
            error_message: None,
            created_at: Utc::now().to_rfc3339(),
        };
        next_pos += 1;

        conn.execute(
            "INSERT INTO stack_items (id, url, canonical_id, platform, title, position, status, source, error_message, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                item.id, item.url, item.canonical_id, item.platform, item.title,
                item.position, item.status, item.source, item.error_message, item.created_at
            ],
        )
        .map_err(|e| e.to_string())?;
        added.push(item);
    }

    Ok(AddStackResponse {
        added,
        duplicates,
        invalid,
    })
}

#[tauri::command]
fn remove_stack_item(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let conn = state.db.0.lock().unwrap();
    conn.execute("DELETE FROM stack_items WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn reorder_stack_item(
    state: State<'_, AppState>,
    id: String,
    new_position: i64,
) -> Result<(), String> {
    let conn = state.db.0.lock().unwrap();
    conn.execute(
        "UPDATE stack_items SET position = ?1 WHERE id = ?2",
        params![new_position, id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn move_stack_item_to_front(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let conn = state.db.0.lock().unwrap();
    let min_pos: i64 = conn
        .query_row("SELECT COALESCE(MIN(position), 1) FROM stack_items", [], |r| r.get(0))
        .unwrap_or(1);
    conn.execute(
        "UPDATE stack_items SET position = ?1 WHERE id = ?2",
        params![min_pos - 1, id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn clear_stack(state: State<'_, AppState>) -> Result<(), String> {
    let conn = state.db.0.lock().unwrap();
    conn.execute("DELETE FROM stack_items", [])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn start_single_link(
    app: AppHandle,
    state: State<'_, AppState>,
    url: String,
) -> Result<Job, String> {
    let parsed = parse_single_link(&url);
    if !parsed.valid {
        return Err(parsed.error.unwrap_or_else(|| "Invalid URL".to_string()));
    }
    let norm = parsed.normalized.unwrap();
    let cid = parsed.canonical_id.unwrap();
    let plat = match parsed.platform {
        Some(crate::links::Platform::Instagram) => "instagram",
        _ => "youtube",
    };

    let job = create_job_record(&state.db, &norm, &cid, plat)?;
    let db_arc = state.db.clone();
    let cancels = state.cancels.clone();
    let active_pids = state.active_pids.clone();
    let job_clone = job.clone();

    std::thread::spawn(move || {
        run_job_pipeline(app, db_arc, cancels, active_pids, job_clone);
    });

    Ok(job)
}

#[tauri::command]
fn process_all_stack(app: AppHandle, state: State<'_, AppState>) -> Result<Vec<Job>, String> {
    let items = {
        let conn = state.db.0.lock().unwrap();
        db_stack(&conn).map_err(|e| e.to_string())?
    };

    let valid_items: Vec<StackItem> = items
        .into_iter()
        .filter(|i| i.status != "invalid")
        .collect();

    if valid_items.is_empty() {
        return Err("No valid links in stack.".to_string());
    }

    let mut created_jobs = Vec::new();
    for item in &valid_items {
        let job = create_job_record(&state.db, &item.url, &item.canonical_id, &item.platform)?;
        created_jobs.push(job);
    }

    {
        let conn = state.db.0.lock().unwrap();
        for item in &valid_items {
            let _ = conn.execute("DELETE FROM stack_items WHERE id = ?1", params![item.id]);
        }
    }

    let db_arc = state.db.clone();
    let cancels = state.cancels.clone();
    let active_pids = state.active_pids.clone();
    let jobs_to_run = created_jobs.clone();
    std::thread::spawn(move || {
        for job in jobs_to_run {
            run_job_pipeline(
                app.clone(),
                db_arc.clone(),
                cancels.clone(),
                active_pids.clone(),
                job,
            );
        }
    });

    Ok(created_jobs)
}

#[tauri::command]
fn cancel_job(
    state: State<'_, AppState>,
    job_id: String,
    _skip_only: bool,
) -> Result<(), String> {
    {
        let map = state.cancels.lock().unwrap();
        if let Some(flag) = map.get(&job_id) {
            flag.store(true, Ordering::Relaxed);
        }
    }
    // 2-phase cancellation: allow up to 1500ms for cooperative exit, then force-kill tree
    let active_pids = state.active_pids.clone();
    std::thread::spawn(move || {
        for _ in 0..15 {
            std::thread::sleep(std::time::Duration::from_millis(100));
            if !active_pids.lock().unwrap().contains_key(&job_id) {
                return;
            }
        }
        if let Some(pid) = active_pids.lock().unwrap().remove(&job_id) {
            kill_process_tree(pid);
        }
    });
    Ok(())
}

#[tauri::command]
fn retry_job_summary(state: State<'_, AppState>, job_id: String) -> Result<(), String> {
    let settings = {
        let conn = state.db.0.lock().unwrap();
        load_settings(&conn)
    };
    let ok = run_ollama_summary(
        &state.db,
        &job_id,
        &settings.summary_model,
        &settings.summary_prompt,
    );
    if !ok {
        return Err("Ollama is not running. Start Ollama and retry.".to_string());
    }
    let conn = state.db.0.lock().unwrap();
    let _ = conn.execute(
        "UPDATE jobs SET summary_status = 'done' WHERE id = ?1",
        params![job_id],
    );
    let _ = regenerate_job_outputs(&conn, &job_id);
    Ok(())
}

#[tauri::command]
fn get_jobs(
    state: State<'_, AppState>,
    search: Option<String>,
    platform: Option<String>,
    language: Option<String>,
    sort: Option<String>,
) -> Result<Vec<Job>, String> {
    let conn = state.db.0.lock().unwrap();
    db_jobs(
        &conn,
        search.as_deref(),
        platform.as_deref(),
        language.as_deref(),
        sort.as_deref(),
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_job_detail(state: State<'_, AppState>, job_id: String) -> Result<JobDetail, String> {
    let conn = state.db.0.lock().unwrap();
    db_job_detail(&conn, &job_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_jobs(
    state: State<'_, AppState>,
    job_ids: Vec<String>,
    delete_files: Option<bool>,
) -> Result<(), String> {
    let remove_files = delete_files.unwrap_or(true);
    let conn = state.db.0.lock().unwrap();
    let settings = load_settings(&conn);
    let allowed_output = std::path::PathBuf::from(&settings.output_folder);
    let allowed_app_data = crate::logger::app_data_dir();

    for id in job_ids {
        if remove_files {
            if let Ok(folder) = conn.query_row::<String, _, _>(
                "SELECT folder_path FROM jobs WHERE id = ?1",
                params![id],
                |r| r.get(0),
            ) {
                let trimmed = folder.trim();
                if !trimmed.is_empty() {
                    let p = std::path::PathBuf::from(trimmed);
                    if p.is_dir() {
                        let canon_p = fs::canonicalize(&p).unwrap_or_else(|_| p.clone());
                        let in_output = fs::canonicalize(&allowed_output)
                            .map(|base| canon_p.starts_with(&base) && canon_p != base)
                            .unwrap_or(false);
                        let in_app_data = fs::canonicalize(&allowed_app_data)
                            .map(|base| canon_p.starts_with(&base) && canon_p != base)
                            .unwrap_or(false);
                        if in_output || in_app_data {
                            let _ = fs::remove_dir_all(&p);
                        }
                    }
                }
            }
        }
        let _ = conn.execute("DELETE FROM jobs WHERE id = ?1", params![id]);
    }
    Ok(())
}

#[tauri::command]
fn rename_job(state: State<'_, AppState>, job_id: String, title: String) -> Result<(), String> {
    let trimmed = title.trim();
    if trimmed.is_empty() {
        return Err("Title cannot be empty.".to_string());
    }
    let conn = state.db.0.lock().unwrap();
    conn.execute(
        "UPDATE jobs SET title = ?1 WHERE id = ?2",
        params![trimmed, job_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn open_job_folder(folder_path: String) -> Result<(), String> {
    let p = std::path::Path::new(&folder_path);
    if !p.is_dir() {
        return Err("Folder does not exist.".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(p)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn get_calendar_summary(
    state: State<'_, AppState>,
    year: i32,
    month: u32,
) -> Result<Vec<CalendarDaySummary>, String> {
    let conn = state.db.0.lock().unwrap();
    db_calendar(&conn, year, month).map_err(|e| e.to_string())
}

#[tauri::command]
fn rename_speaker(
    state: State<'_, AppState>,
    job_id: String,
    speaker_id: String,
    display_name: String,
) -> Result<(), String> {
    let conn = state.db.0.lock().unwrap();
    let trimmed = display_name.trim();
    if trimmed.is_empty() {
        return Err("Speaker name cannot be empty.".to_string());
    }
    conn.execute(
        "UPDATE speakers SET display_name = ?1 WHERE id = ?2 AND job_id = ?3",
        params![trimmed, speaker_id, job_id],
    )
    .map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE segments SET speaker_label = ?1 WHERE speaker_id = ?2 AND job_id = ?3",
        params![trimmed, speaker_id, job_id],
    )
    .map_err(|e| e.to_string())?;
    regenerate_job_outputs(&conn, &job_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn merge_speakers(
    state: State<'_, AppState>,
    job_id: String,
    source_speaker_id: String,
    target_speaker_id: String,
) -> Result<(), String> {
    let conn = state.db.0.lock().unwrap();
    let target_name: String = conn
        .query_row(
            "SELECT display_name FROM speakers WHERE id = ?1",
            params![target_speaker_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE segments SET speaker_id = ?1, speaker_label = ?2 WHERE speaker_id = ?3 AND job_id = ?4",
        params![target_speaker_id, target_name, source_speaker_id, job_id],
    )
    .map_err(|e| e.to_string())?;
    conn.execute(
        "DELETE FROM speakers WHERE id = ?1 AND job_id = ?2",
        params![source_speaker_id, job_id],
    )
    .map_err(|e| e.to_string())?;
    regenerate_job_outputs(&conn, &job_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn reassign_segment_speaker(
    state: State<'_, AppState>,
    job_id: String,
    segment_id: i64,
    speaker_id: String,
) -> Result<(), String> {
    let conn = state.db.0.lock().unwrap();
    let target_name: String = conn
        .query_row(
            "SELECT display_name FROM speakers WHERE id = ?1",
            params![speaker_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE segments SET speaker_id = ?1, speaker_label = ?2 WHERE id = ?3 AND job_id = ?4",
        params![speaker_id, target_name, segment_id, job_id],
    )
    .map_err(|e| e.to_string())?;
    regenerate_job_outputs(&conn, &job_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_models(state: State<'_, AppState>) -> Vec<ModelEntry> {
    let settings = {
        let conn = state.db.0.lock().unwrap();
        load_settings(&conn)
    };
    list_models_with_state(
        &state.db,
        &state.downloads,
        &settings.speech_model,
        &settings.summary_model,
    )
}

#[tauri::command]
fn download_model(
    app: AppHandle,
    state: State<'_, AppState>,
    model_id: String,
) -> Result<(), String> {
    let db = state.db.clone();
    let downloads = state.downloads.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(err) = start_model_download(app.clone(), db, downloads.clone(), model_id.clone()).await {
            log_event("ERROR", "models", &err);
            let mut map = downloads.lock().unwrap();
            map.remove(&model_id);
            let _ = app.emit("model-download-error", serde_json::json!({ "model_id": model_id, "error": err }));
        }
    });
    Ok(())
}

#[tauri::command]
fn pause_model_download(state: State<'_, AppState>, model_id: String) {
    let mut map = state.downloads.lock().unwrap();
    if let Some(ctrl) = map.get_mut(&model_id) {
        ctrl.paused = true;
    }
}

#[tauri::command]
fn cancel_model_download(state: State<'_, AppState>, model_id: String) {
    let mut map = state.downloads.lock().unwrap();
    if let Some(ctrl) = map.get_mut(&model_id) {
        ctrl.cancelled = true;
    }
}

#[tauri::command]
fn set_active_model(state: State<'_, AppState>, model_id: String) -> Result<(), String> {
    let conn = state.db.0.lock().unwrap();
    let mut settings = load_settings(&conn);
    if model_id.starts_with("whisper-") {
        settings.speech_model = model_id;
    } else if model_id.starts_with("qwen") {
        settings.summary_model = model_id;
    }
    db_save_settings(&conn, &settings).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_model(state: State<'_, AppState>, model_id: String) -> Result<(), String> {
    let manifest = crate::models::load_manifest();
    let Some(entry) = manifest.into_iter().find(|m| m.id == model_id) else {
        return Err("Unknown model.".to_string());
    };
    if entry.source.source_type == "ollama" {
        return Err("Summary models are managed by Ollama.".to_string());
    }
    let settings = {
        let conn = state.db.0.lock().unwrap();
        load_settings(&conn)
    };
    if settings.speech_model == model_id {
        return Err("Switch to another speech model before removing the active model.".to_string());
    }
    let dir = crate::models::models_base_dir(&state.db).join(&model_id);
    if dir.is_dir() {
        fs::remove_dir_all(&dir).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
async fn check_ollama_status() -> OllamaStatus {
    let (running, models) = check_ollama().await;
    OllamaStatus { running, models }
}

#[tauri::command]
fn save_hf_token(token: String) -> Result<(), String> {
    ipc_save_hf(&token)
}

#[tauri::command]
fn has_hf_token() -> bool {
    load_hf_token().is_some()
}

#[tauri::command]
fn clear_hf_token() -> Result<(), String> {
    ipc_clear_hf()
}

#[tauri::command]
fn get_browser_statuses() -> Vec<BrowserStatus> {
    ipc_browser_statuses()
}

#[tauri::command]
fn connect_browser(browser: String, extension_id: String) -> Result<(), String> {
    ipc_connect_browser(&browser, &extension_id)
}

#[tauri::command]
fn disconnect_browser(browser: String) -> Result<(), String> {
    ipc_disconnect_browser(&browser)
}

#[tauri::command]
fn get_logs() -> Vec<LogEntry> {
    read_recent_logs(100)
}

#[tauri::command]
fn open_logs_folder() -> Result<(), String> {
    let dir = logs_dir();
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(dir)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn delete_all_data(state: State<'_, AppState>) -> Result<(), String> {
    let (output_folder, models_folder) = {
        let conn = state.db.0.lock().unwrap();
        let s = load_settings(&conn);
        let _ = conn.execute_batch(
            "DELETE FROM segments; DELETE FROM speakers; DELETE FROM jobs; DELETE FROM stack_items; DELETE FROM models; DELETE FROM settings;",
        );
        (s.output_folder, s.models_folder)
    };
    let _ = fs::remove_dir_all(output_folder);
    let _ = fs::remove_dir_all(models_folder);
    let _ = fs::remove_dir_all(app_data_dir().join("models"));
    log_event("INFO", "privacy", "User deleted all local data.");
    Ok(())
}

#[tauri::command]
fn get_runtime_status() -> runtime::RuntimeStatus {
    runtime::get_runtime_status()
}

#[tauri::command]
async fn provision_runtime(app: AppHandle, component_id: String) -> Result<(), String> {
    runtime::provision_runtime_component(app, component_id).await
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let parsed = url::Url::parse(url.trim()).map_err(|_| "Invalid URL".to_string())?;
    if parsed.scheme() != "https" {
        return Err("Only HTTPS URLs are allowed.".to_string());
    }
    let host = parsed.host_str().unwrap_or("").to_lowercase();
    let allowed = [
        "youtube.com",
        "youtu.be",
        "instagram.com",
        "chatgpt.com",
        "claude.ai",
        "grok.com",
        "github.com",
        "huggingface.co",
    ];
    if !allowed.iter().any(|d| host == *d || host.ends_with(&format!(".{}", d))) {
        return Err("URL domain is not allowlisted.".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", parsed.as_str()])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let conn = init_db().expect("Failed to initialize SQLite database");
    let initial_clip = load_settings(&conn).clipboard_watcher;
    let db = Arc::new(DbState(Mutex::new(conn)));
    let downloads: DownloadMap = Arc::new(Mutex::new(HashMap::new()));
    let cancels: CancelMap = Arc::new(Mutex::new(HashMap::new()));
    let active_pids: ActivePids = Arc::new(Mutex::new(HashMap::new()));
    let active_pids_for_exit = active_pids.clone();
    let clipboard_enabled = Arc::new(std::sync::atomic::AtomicBool::new(initial_clip));

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
            if let Some(idx) = args.iter().position(|a| a == "--add-link") {
                if let Some(url) = args.get(idx + 1) {
                    let _ = app.emit("external-link", url.clone());
                }
            }
        }))
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(AppState {
            db: db.clone(),
            downloads,
            cancels,
            active_pids,
            clipboard_enabled: clipboard_enabled.clone(),
        })
        .setup(move |app| {
            spawn_ipc_server(app.handle().clone());

            // Event-gated clipboard watcher: zero DB queries when disabled
            let app_handle = app.handle().clone();
            let clip_flag = clipboard_enabled.clone();
            std::thread::spawn(move || {
                let mut last_seen = String::new();
                loop {
                    if !clip_flag.load(Ordering::Relaxed) {
                        std::thread::sleep(std::time::Duration::from_millis(1500));
                        continue;
                    }
                    std::thread::sleep(std::time::Duration::from_millis(700));
                    if let Ok(text) = app_handle.clipboard().read_text() {
                        let trimmed = text.trim().to_string();
                        if !trimmed.is_empty() && trimmed != last_seen {
                            last_seen = trimmed.clone();
                            let parsed = parse_single_link(&trimmed);
                            if parsed.valid {
                                if let Some(norm) = parsed.normalized {
                                    let _ = app_handle.emit("clipboard-link", norm);
                                }
                            }
                        }
                    }
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            detect_hardware,
            get_settings,
            save_settings,
            parse_links_from_text,
            get_stack_items,
            add_links_to_stack,
            remove_stack_item,
            reorder_stack_item,
            move_stack_item_to_front,
            clear_stack,
            start_single_link,
            process_all_stack,
            cancel_job,
            retry_job_summary,
            get_jobs,
            get_job_detail,
            delete_jobs,
            rename_job,
            open_job_folder,
            get_calendar_summary,
            rename_speaker,
            merge_speakers,
            reassign_segment_speaker,
            get_models,
            download_model,
            pause_model_download,
            cancel_model_download,
            set_active_model,
            delete_model,
            check_ollama_status,
            save_hf_token,
            has_hf_token,
            clear_hf_token,
            get_browser_statuses,
            connect_browser,
            disconnect_browser,
            get_logs,
            open_logs_folder,
            delete_all_data,
            open_external_url,
            get_runtime_status,
            provision_runtime,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Video Transcriber")
        .run(move |_app, event| {
            if let tauri::RunEvent::Exit = event {
                let pids: Vec<u32> = active_pids_for_exit
                    .lock()
                    .unwrap()
                    .drain()
                    .map(|(_, pid)| pid)
                    .collect();
                for pid in pids {
                    kill_process_tree(pid);
                }
            }
        });
}
