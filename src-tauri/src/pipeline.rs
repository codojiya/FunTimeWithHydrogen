use crate::db::{cleanup_job_temp_files, load_settings, regenerate_job_outputs, DbState, Job};
use crate::ipc::load_hf_token;
use crate::logger::log_event;
use crate::models::models_base_dir;
use chrono::Utc;
use rusqlite::params;
use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use uuid::Uuid;

pub type CancelMap = Arc<Mutex<HashMap<String, Arc<AtomicBool>>>>;
pub type ActivePids = Arc<Mutex<HashMap<String, u32>>>;

/// Terminate a specific child process and its Windows subtree (e.g. python + ffmpeg).
pub fn kill_process_tree(pid: u32) {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let _ = Command::new("taskkill")
            .args(["/PID", &pid.to_string(), "/T", "/F"])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .creation_flags(0x08000000)
            .status();
    }
}

static SIDECAR_CMD_CACHE: std::sync::OnceLock<(String, Vec<String>)> = std::sync::OnceLock::new();

fn resolve_sidecar_command() -> (String, Vec<String>) {
    SIDECAR_CMD_CACHE.get_or_init(probe_sidecar_command).clone()
}

fn probe_sidecar_command() -> (String, Vec<String>) {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            for candidate in [
                dir.join("sidecar-engine.exe"),
                dir.join("resources").join("sidecar-engine.exe"),
            ] {
                if candidate.exists() {
                    return (candidate.to_string_lossy().to_string(), vec![]);
                }
            }
        }
    }

    if let Some(managed_py) = crate::runtime::managed_engine_python_path() {
        return (
            managed_py.to_string_lossy().to_string(),
            vec!["-m".to_string(), "engine".to_string()],
        );
    }

    let mut python_candidates: Vec<(String, Vec<String>)> = vec![
        ("python".to_string(), vec!["-m".to_string(), "engine".to_string()]),
        ("py".to_string(), vec!["-3".to_string(), "-m".to_string(), "engine".to_string()]),
    ];

    if let Some(local_app) = dirs::data_local_dir() {
        for ver in ["Python311", "Python310", "Python312"] {
            let p = local_app.join("Programs").join("Python").join(ver).join("python.exe");
            if p.exists() {
                python_candidates.push((p.to_string_lossy().to_string(), vec!["-m".to_string(), "engine".to_string()]));
            }
        }
    }
    for base in [r"C:\Program Files\Python311", r"C:\Program Files\Python310", r"C:\Program Files\Python312"] {
        let p = PathBuf::from(base).join("python.exe");
        if p.exists() {
            python_candidates.push((p.to_string_lossy().to_string(), vec!["-m".to_string(), "engine".to_string()]));
        }
    }

    for (bin, args) in &python_candidates {
        let mut check = Command::new(bin);
        if bin == "py" {
            check.arg("-3");
        }
        check
            .args(["-c", "import faster_whisper, yt_dlp"])
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            check.creation_flags(0x08000000);
        }
        if let Ok(status) = check.status() {
            if status.success() {
                return (bin.clone(), args.clone());
            }
        }
    }

    for (bin, args) in python_candidates {
        let mut check = Command::new(&bin);
        if bin == "py" {
            check.arg("-3");
        }
        check.arg("--version").stdout(Stdio::null()).stderr(Stdio::null());
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            check.creation_flags(0x08000000);
        }
        if let Ok(status) = check.status() {
            if status.success() {
                return (bin, args);
            }
        }
    }

    ("python".to_string(), vec!["-m".to_string(), "engine".to_string()])
}

fn resolve_sidecar_cwd() -> Option<PathBuf> {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            for candidate in [
                dir.join("sidecar-py"),
                dir.join("resources").join("sidecar-py"),
            ] {
                if candidate.join("engine").exists() {
                    return Some(candidate);
                }
            }
        }
    }
    let candidate = PathBuf::from("sidecar-py");
    if candidate.exists() {
        return Some(candidate);
    }
    let parent_candidate = PathBuf::from("../sidecar-py");
    if parent_candidate.exists() {
        return Some(parent_candidate);
    }
    None
}

/// Async version of ensure_ollama_running safe to call inside Tokio tasks.
pub async fn ensure_ollama_running_async() -> bool {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(1))
        .build()
        .ok();
    if let Some(ref c) = client {
        if let Ok(resp) = c.get("http://127.0.0.1:11434/api/tags").send().await {
            if resp.status().is_success() {
                return true;
            }
        }
    }

    let mut ollama_bins = vec![PathBuf::from("ollama")];
    if let Some(local_app) = dirs::data_local_dir() {
        ollama_bins.push(local_app.join("Programs").join("Ollama").join("ollama.exe"));
    }

    let mut started = false;
    for bin in ollama_bins {
        let mut cmd = Command::new(&bin);
        cmd.arg("serve")
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000);
        }
        if cmd.spawn().is_ok() {
            started = true;
            break;
        }
    }

    if !started {
        return false;
    }

    if let Some(c) = client {
        for _ in 0..12 {
            tokio::time::sleep(Duration::from_millis(500)).await;
            if let Ok(resp) = c.get("http://127.0.0.1:11434/api/tags").send().await {
                if resp.status().is_success() {
                    return true;
                }
            }
        }
    }
    false
}

/// Blocking wrapper for non-Tokio worker threads.
pub fn ensure_ollama_running() -> bool {
    let Ok(rt) = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
    else {
        return false;
    };
    rt.block_on(ensure_ollama_running_async())
}

pub fn create_job_record(
    db: &DbState,
    url: &str,
    canonical_id: &str,
    platform: &str,
) -> Result<Job, String> {
    let conn = db.0.lock().unwrap();
    let settings = load_settings(&conn);
    let job_id = Uuid::new_v4().to_string();
    let created_at = Utc::now().to_rfc3339();
    let folder_path = PathBuf::from(&settings.output_folder)
        .join(format!("{}_{}", platform, canonical_id))
        .to_string_lossy()
        .to_string();

    let _ = fs::create_dir_all(&folder_path);

    let models_used = serde_json::json!({
        "speech": settings.speech_model,
        "summary": if settings.summary_enabled { settings.summary_model.clone() } else { "none".to_string() },
        "diarization": settings.diarization_enabled
    })
    .to_string();

    let job = Job {
        id: job_id.clone(),
        canonical_id: canonical_id.to_string(),
        url: url.to_string(),
        platform: platform.to_string(),
        title: format!("{} ({})", platform.to_uppercase(), canonical_id),
        created_at,
        duration_seconds: 0.0,
        language: settings.language.clone(),
        speaker_count: 1,
        status: "running".to_string(),
        stage: "download".to_string(),
        error_message: None,
        folder_path,
        models_used,
        summary_status: if settings.summary_enabled {
            "pending".to_string()
        } else {
            "skipped".to_string()
        },
    };

    conn.execute(
        "INSERT INTO jobs (id, canonical_id, url, platform, title, created_at, duration_seconds,
                           language, speaker_count, status, stage, error_message, folder_path, models_used, summary_status)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
        params![
            job.id,
            job.canonical_id,
            job.url,
            job.platform,
            job.title,
            job.created_at,
            job.duration_seconds,
            job.language,
            job.speaker_count,
            job.status,
            job.stage,
            job.error_message,
            job.folder_path,
            job.models_used,
            job.summary_status
        ],
    )
    .map_err(|e| e.to_string())?;

    Ok(job)
}

pub fn run_job_pipeline(
    app: AppHandle,
    db: Arc<DbState>,
    cancels: CancelMap,
    active_pids: ActivePids,
    job: Job,
) {
    let cancel_flag = Arc::new(AtomicBool::new(false));
    {
        let mut map = cancels.lock().unwrap();
        map.insert(job.id.clone(), cancel_flag.clone());
    }

    let settings = {
        let conn = db.0.lock().unwrap();
        load_settings(&conn)
    };

    let (bin, args) = resolve_sidecar_command();
    let mut cmd = Command::new(&bin);
    cmd.args(&args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    if let Some(cwd) = resolve_sidecar_cwd() {
        cmd.current_dir(cwd);
    }
    if let Some(ff) = crate::runtime::managed_ffmpeg_path() {
        cmd.env("VT_FFMPEG_PATH", ff);
    }
    let gpu_dir = crate::runtime::managed_gpu_dir();
    if gpu_dir.is_dir() {
        cmd.env("VT_GPU_RUNTIME_DIR", gpu_dir);
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }

    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => {
            let msg = if bin.to_lowercase().contains("python") || bin == "py" {
                format!(
                    "Python runtime not found or failed to launch ({}): {}. Install Python 3.10+ with sidecar-py/requirements.txt or use the standalone installer.",
                    bin, e
                )
            } else {
                format!("Failed to launch speech engine ({}): {}", bin, e)
            };
            log_event("ERROR", "pipeline", &msg);
            mark_job_failed(&app, &db, &job.id, &msg);
            return;
        }
    };

    let child_pid = child.id();
    {
        let mut pids = active_pids.lock().unwrap();
        pids.insert(job.id.clone(), child_pid);
    }

    let model_dir = models_base_dir(&db).join(&settings.speech_model);
    let hf_token = load_hf_token().unwrap_or_default();

    let payload = serde_json::json!({
        "id": job.id,
        "cmd": "process_job",
        "url": job.url,
        "platform": job.platform,
        "output_dir": job.folder_path,
        "model_id": settings.speech_model,
        "model_dir": model_dir.to_string_lossy(),
        "language": settings.language,
        "device": settings.compute_device,
        "diarize": settings.diarization_enabled,
        "hf_token": hf_token,
        "cookie_source": settings.instagram_cookie_source,
        "cookies_file": settings.instagram_cookies_file,
        "keep_originals": settings.keep_originals,
        "vad": true
    });

    if let Some(mut stdin) = child.stdin.take() {
        let _ = writeln!(stdin, "{}", payload);
        let _ = stdin.flush();
    }

    // Read stderr on a background thread to avoid pipe deadlock and capture crash details
    let stderr_handle = child.stderr.take().map(|mut err_pipe| {
        std::thread::spawn(move || {
            let mut buf = String::new();
            let _ = err_pipe.read_to_string(&mut buf);
            buf
        })
    });

    let mut saw_done = false;
    let mut saw_error = false;
    let mut segment_count: usize = 0;

    if let Some(stdout) = child.stdout.take() {
        let reader = BufReader::new(stdout);
        for line in reader.lines().map_while(Result::ok) {
            if cancel_flag.load(Ordering::Relaxed) {
                kill_process_tree(child_pid);
                let _ = child.kill();
                active_pids.lock().unwrap().remove(&job.id);
                mark_job_cancelled(&app, &db, &job.id);
                return;
            }
            let Ok(ev) = serde_json::from_str::<serde_json::Value>(&line) else {
                continue;
            };
            let event_type = ev.get("event").and_then(|v| v.as_str()).unwrap_or("");
            match event_type {
                "progress" => {
                    let stage = ev.get("stage").and_then(|v| v.as_str()).unwrap_or("transcribe");
                    let percent = ev.get("percent").and_then(|v| v.as_f64()).unwrap_or(0.0);
                    let eta_s = ev.get("eta_s").and_then(|v| v.as_u64());
                    {
                        let conn = db.0.lock().unwrap();
                        let _ = conn.execute(
                            "UPDATE jobs SET stage = ?1 WHERE id = ?2",
                            params![stage, job.id],
                        );
                    }
                    let _ = app.emit(
                        "job-progress",
                        serde_json::json!({
                            "job_id": job.id,
                            "stage": stage,
                            "percent": percent,
                            "eta_s": eta_s,
                        }),
                    );
                }
                "metadata" => {
                    let title = ev.get("title").and_then(|v| v.as_str()).unwrap_or(&job.title);
                    let duration = ev.get("duration").and_then(|v| v.as_f64()).unwrap_or(0.0);
                    let lang = ev.get("language").and_then(|v| v.as_str()).unwrap_or(&job.language);
                    let conn = db.0.lock().unwrap();
                    let _ = conn.execute(
                        "UPDATE jobs SET title = ?1, duration_seconds = ?2, language = ?3 WHERE id = ?4",
                        params![title, duration, lang, job.id],
                    );
                }
                "segment" => {
                    let start = ev.get("start").and_then(|v| v.as_f64()).unwrap_or(0.0);
                    let end = ev.get("end").and_then(|v| v.as_f64()).unwrap_or(0.0);
                    let text = ev.get("text").and_then(|v| v.as_str()).unwrap_or("").trim();
                    let speaker_label = ev
                        .get("speaker")
                        .and_then(|v| v.as_str())
                        .unwrap_or("Person A");
                    if !text.is_empty() {
                        segment_count += 1;
                        let speaker_id = ensure_speaker(&db, &job.id, speaker_label);
                        {
                            let conn = db.0.lock().unwrap();
                            let _ = conn.execute(
                                "INSERT INTO segments (job_id, start_seconds, end_seconds, speaker_id, speaker_label, text)
                                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                                params![job.id, start, end, speaker_id, speaker_label, text],
                            );
                        }
                        let _ = app.emit(
                            "job-segment",
                            serde_json::json!({
                                "id": segment_count,
                                "job_id": job.id,
                                "start_seconds": start,
                                "end_seconds": end,
                                "speaker_id": speaker_id,
                                "speaker_label": speaker_label,
                                "text": text,
                            }),
                        );
                    }
                }
                "warning" => {
                    let msg = ev.get("message").and_then(|v| v.as_str()).unwrap_or("");
                    if !msg.is_empty() {
                        log_event("WARN", "pipeline", msg);
                        let _ = app.emit("job-warning", serde_json::json!({ "job_id": job.id, "message": msg }));
                    }
                }
                "error" => {
                    saw_error = true;
                    let code = ev.get("code").and_then(|v| v.as_str()).unwrap_or("ERROR");
                    let msg = ev
                        .get("message")
                        .and_then(|v| v.as_str())
                        .unwrap_or("Unknown processing error");
                    log_event("ERROR", "pipeline", &format!("[{}] {}", code, msg));
                    mark_job_failed(&app, &db, &job.id, msg);
                    break;
                }
                "done" => {
                    saw_done = true;
                    break;
                }
                _ => {}
            }
        }
    }

    let exit_status = child.wait();
    active_pids.lock().unwrap().remove(&job.id);
    // Parent-owned fallback cleanup (guarantees temp files are removed even on forced kill)
    cleanup_job_temp_files(&job.folder_path);
    if cancel_flag.load(Ordering::Relaxed) {
        mark_job_cancelled(&app, &db, &job.id);
        cancels.lock().unwrap().remove(&job.id);
        return;
    }
    let stderr_text = stderr_handle
        .and_then(|h| h.join().ok())
        .unwrap_or_default()
        .trim()
        .to_string();

    if saw_error {
        let mut map = cancels.lock().unwrap();
        map.remove(&job.id);
        return;
    }

    let exited_ok = exit_status.as_ref().map(|s| s.success()).unwrap_or(false);
    if !exited_ok || !saw_done {
        let detail = if !stderr_text.is_empty() {
            stderr_text.lines().last().unwrap_or(&stderr_text).to_string()
        } else {
            format!(
                "Speech engine exited unexpectedly (status: {:?})",
                exit_status.map(|s| s.code())
            )
        };
        log_event("ERROR", "pipeline", &format!("Sidecar failed: {}", detail));
        mark_job_failed(&app, &db, &job.id, &detail);
        let mut map = cancels.lock().unwrap();
        map.remove(&job.id);
        return;
    }

    // If audio had no detected speech, record a clear placeholder segment
    if segment_count == 0 {
        let speaker_id = ensure_speaker(&db, &job.id, "Person A");
        let conn = db.0.lock().unwrap();
        let _ = conn.execute(
            "INSERT INTO segments (job_id, start_seconds, end_seconds, speaker_id, speaker_label, text)
             VALUES (?1, 0.0, 0.0, ?2, 'Person A', '(No speech detected in this video)')",
            params![job.id, speaker_id],
        );
    }

    // Update speaker count
    {
        let conn = db.0.lock().unwrap();
        let count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM speakers WHERE job_id = ?1",
                params![job.id],
                |r| r.get(0),
            )
            .unwrap_or(1)
            .max(1);
        let _ = conn.execute(
            "UPDATE jobs SET speaker_count = ?1, stage = 'summary' WHERE id = ?2",
            params![count, job.id],
        );
    }

    // Generate summary: Ollama if enabled & running, otherwise fast built-in extractive summary
    if settings.summary_enabled {
        let _ = app.emit(
            "job-progress",
            serde_json::json!({
                "job_id": job.id,
                "stage": "summary",
                "percent": 85.0,
                "eta_s": 10,
            }),
        );
        let summary_ok = run_ollama_summary(&db, &job.id, &settings.summary_model, &settings.summary_prompt);
        if !summary_ok {
            generate_extractive_summary(&db, &job.id);
        }
        let conn = db.0.lock().unwrap();
        let _ = conn.execute(
            "UPDATE jobs SET summary_status = ?1 WHERE id = ?2",
            params![if summary_ok { "done" } else { "pending" }, job.id],
        );
    } else {
        generate_extractive_summary(&db, &job.id);
        let conn = db.0.lock().unwrap();
        let _ = conn.execute(
            "UPDATE jobs SET summary_status = 'done' WHERE id = ?1",
            params![job.id],
        );
    }

    // Save & export all files
    {
        let conn = db.0.lock().unwrap();
        let _ = regenerate_job_outputs(&conn, &job.id);
        let _ = conn.execute(
            "UPDATE jobs SET status = 'done', stage = 'save' WHERE id = ?1",
            params![job.id],
        );
    }

    {
        let mut map = cancels.lock().unwrap();
        map.remove(&job.id);
    }

    let _ = app.emit(
        "job-progress",
        serde_json::json!({
            "job_id": job.id,
            "stage": "save",
            "percent": 100.0,
            "eta_s": 0,
        }),
    );
    let _ = app.emit("job-done", &job.id);
}

fn ensure_speaker(db: &DbState, job_id: &str, label: &str) -> String {
    let conn = db.0.lock().unwrap();
    if let Ok(existing) = conn.query_row(
        "SELECT id FROM speakers WHERE job_id = ?1 AND label = ?2",
        params![job_id, label],
        |r| r.get::<_, String>(0),
    ) {
        return existing;
    }
    let id = Uuid::new_v4().to_string();
    let _ = conn.execute(
        "INSERT INTO speakers (id, job_id, label, display_name) VALUES (?1, ?2, ?3, ?3)",
        params![id, job_id, label],
    );
    id
}

fn mark_job_failed(app: &AppHandle, db: &DbState, job_id: &str, msg: &str) {
    let conn = db.0.lock().unwrap();
    let _ = conn.execute(
        "UPDATE jobs SET status = 'failed', error_message = ?1 WHERE id = ?2",
        params![msg, job_id],
    );
    let _ = app.emit("job-failed", serde_json::json!({ "job_id": job_id, "error": msg }));
}

fn mark_job_cancelled(app: &AppHandle, db: &DbState, job_id: &str) {
    let conn = db.0.lock().unwrap();
    let _ = conn.execute(
        "UPDATE jobs SET status = 'cancelled' WHERE id = ?1",
        params![job_id],
    );
    let _ = app.emit("job-cancelled", job_id);
}

pub fn run_ollama_summary(db: &DbState, job_id: &str, model: &str, prompt: &str) -> bool {
    let (folder_path, transcript_text) = {
        let conn = db.0.lock().unwrap();
        let Ok(folder): Result<String, _> = conn.query_row(
            "SELECT folder_path FROM jobs WHERE id = ?1",
            params![job_id],
            |r| r.get(0),
        ) else {
            return false;
        };
        let mut stmt = conn
            .prepare(
                "SELECT speaker_label, text FROM segments WHERE job_id = ?1 ORDER BY start_seconds ASC",
            )
            .ok();
        let lines: Vec<String> = stmt
            .as_mut()
            .and_then(|s| {
                s.query_map(params![job_id], |r| {
                    Ok(format!("{}: {}", r.get::<_, String>(0)?, r.get::<_, String>(1)?))
                })
                .ok()
            })
            .map(|rows| rows.filter_map(|r| r.ok()).collect())
            .unwrap_or_default();
        (folder, lines.join("\n"))
    };

    if transcript_text.trim().is_empty() {
        return false;
    }

    if !ensure_ollama_running() {
        log_event("WARN", "summary", "Ollama unavailable; summary marked pending.");
        return false;
    }

    let chunks: Vec<&str> = transcript_text
        .as_bytes()
        .chunks(12000)
        .map(|b| std::str::from_utf8(b).unwrap_or(""))
        .collect();

    let rt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build();
    let Ok(rt) = rt else { return false };

    let summary_result = rt.block_on(async {
        let client = reqwest::Client::new();
        let mut partials = Vec::new();
        for chunk in chunks {
            let full_prompt = format!("{}\n\nTranscript:\n{}", prompt, chunk);
            let resp = client
                .post("http://127.0.0.1:11434/api/generate")
                .json(&serde_json::json!({
                    "model": model,
                    "prompt": full_prompt,
                    "stream": false
                }))
                .send()
                .await
                .ok()?;
            if !resp.status().is_success() {
                return None;
            }
            let json = resp.json::<serde_json::Value>().await.ok()?;
            let text = json.get("response").and_then(|v| v.as_str())?.to_string();
            partials.push(text);
        }

        if partials.len() == 1 {
            Some(partials.into_iter().next().unwrap_or_default())
        } else {
            let merge_prompt = format!(
                "{}\n\nMerge these section summaries into one cohesive summary:\n{}",
                prompt,
                partials.join("\n---\n")
            );
            let resp = client
                .post("http://127.0.0.1:11434/api/generate")
                .json(&serde_json::json!({
                    "model": model,
                    "prompt": merge_prompt,
                    "stream": false
                }))
                .send()
                .await
                .ok()?;
            let json = resp.json::<serde_json::Value>().await.ok()?;
            json.get("response").and_then(|v| v.as_str()).map(|s| s.to_string())
        }
    });

    if let Some(summary) = summary_result {
        let _ = fs::write(Path::new(&folder_path).join("summary.md"), &summary);
        true
    } else {
        log_event("WARN", "summary", "Ollama generation failed; summary marked pending.");
        false
    }
}

/// Fast, zero-dependency extractive summary so Summary & AI-Ready tabs are always populated without Ollama.
pub fn generate_extractive_summary(db: &DbState, job_id: &str) {
    let Ok(detail) = crate::db::get_job_detail(&db.0.lock().unwrap(), job_id) else {
        return;
    };
    if detail.segments.is_empty() {
        return;
    }

    let word_count: usize = detail
        .segments
        .iter()
        .map(|s| s.text.split_whitespace().count())
        .sum();
    let mins = (detail.job.duration_seconds / 60.0).max(0.1);

    let mut lines = vec![
        format!("## Overview"),
        format!(
            "Transcript of **{}** ({:.1} min, {} words, {} speaker(s)).",
            detail.job.title,
            mins,
            word_count,
            detail.speakers.len().max(1)
        ),
        String::new(),
        "## Key Highlights".to_string(),
    ];

    let step = (detail.segments.len() / 5).max(1);
    for seg in detail.segments.iter().step_by(step).take(5) {
        lines.push(format!("- **{}:** {}", seg.speaker_label, seg.text));
    }

    if !detail.speakers.is_empty() {
        lines.push(String::new());
        lines.push("## Speakers".to_string());
        for sp in &detail.speakers {
            lines.push(format!(
                "- **{}:** {} segments ({:.0}s)",
                sp.display_name, sp.segment_count, sp.talk_seconds
            ));
        }
    }

    let _ = fs::write(
        Path::new(&detail.job.folder_path).join("summary.md"),
        lines.join("\n"),
    );
}
