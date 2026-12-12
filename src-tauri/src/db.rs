use crate::logger::app_data_dir;
use chrono::Utc;
use rusqlite::{params, Connection, Result};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub struct DbState(pub Mutex<Connection>);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Job {
    pub id: String,
    pub canonical_id: String,
    pub url: String,
    pub platform: String,
    pub title: String,
    pub created_at: String,
    pub duration_seconds: f64,
    pub language: String,
    pub speaker_count: i64,
    pub status: String,
    pub stage: String,
    pub error_message: Option<String>,
    pub folder_path: String,
    pub models_used: String,
    pub summary_status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Speaker {
    pub id: String,
    pub job_id: String,
    pub label: String,
    pub display_name: String,
    pub segment_count: i64,
    pub talk_seconds: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Segment {
    pub id: i64,
    pub job_id: String,
    pub start_seconds: f64,
    pub end_seconds: f64,
    pub speaker_id: Option<String>,
    pub speaker_label: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JobDetail {
    pub job: Job,
    pub speakers: Vec<Speaker>,
    pub segments: Vec<Segment>,
    pub summary_md: String,
    pub ai_ready_txt: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StackItem {
    pub id: String,
    pub url: String,
    pub canonical_id: String,
    pub platform: String,
    pub title: Option<String>,
    pub position: i64,
    pub status: String,
    pub source: String,
    pub error_message: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CalendarDaySummary {
    pub date: String,
    pub youtube_count: i64,
    pub instagram_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub speech_model: String,
    pub speed_profile: String,
    pub compute_device: String,
    pub language: String,
    pub diarization_enabled: bool,
    pub summary_enabled: bool,
    pub summary_model: String,
    pub summary_prompt: String,
    pub output_folder: String,
    #[serde(default = "default_models_folder")]
    pub models_folder: String,
    pub instagram_cookie_source: String,
    #[serde(default)]
    pub instagram_cookies_file: String,
    pub theme: String,
    pub reduce_motion: bool,
    pub keep_originals: bool,
    pub clipboard_watcher: bool,
    pub check_updates: bool,
    pub onboarding_done: bool,
}

pub fn default_models_folder() -> String {
    app_data_dir()
        .join("models")
        .to_string_lossy()
        .to_string()
}

impl Default for AppSettings {
    fn default() -> Self {
        let default_output = dirs::document_dir()
            .unwrap_or_else(app_data_dir)
            .join("VideoTranscriber")
            .to_string_lossy()
            .to_string();

        Self {
            speech_model: "whisper-small".to_string(),
            speed_profile: "balanced".to_string(),
            compute_device: "auto".to_string(),
            language: "auto".to_string(),
            diarization_enabled: true,
            summary_enabled: false,
            summary_model: "qwen2.5:3b".to_string(),
            summary_prompt: "You are summarizing a transcript. Speakers are labeled Person A, Person B, and so on. Respond in the transcript's language (English, Hindi, or Hinglish). Provide: (1) a 3 to 5 sentence overall summary, (2) key points as bullets, (3) for each speaker, a short paragraph on what they said or argued, (4) action items or decisions if any. Do not invent facts that are not in the transcript. Do not try to identify speakers by name unless the transcript states the name.".to_string(),
            output_folder: default_output,
            models_folder: default_models_folder(),
            instagram_cookie_source: "none".to_string(),
            instagram_cookies_file: String::new(),
            theme: "dark".to_string(),
            reduce_motion: false,
            keep_originals: false,
            clipboard_watcher: false,
            check_updates: true,
            onboarding_done: false,
        }
    }
}

pub fn init_db() -> Result<Connection> {
    let db_path = app_data_dir().join("transcriber.db");
    let conn = Connection::open(db_path)?;
    conn.execute_batch(
        "
        PRAGMA journal_mode=WAL;
        PRAGMA foreign_keys=ON;

        CREATE TABLE IF NOT EXISTS jobs (
            id TEXT PRIMARY KEY,
            canonical_id TEXT NOT NULL,
            url TEXT NOT NULL,
            platform TEXT NOT NULL,
            title TEXT NOT NULL,
            created_at TEXT NOT NULL,
            duration_seconds REAL NOT NULL DEFAULT 0,
            language TEXT NOT NULL DEFAULT 'auto',
            speaker_count INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL,
            stage TEXT NOT NULL DEFAULT 'download',
            error_message TEXT,
            folder_path TEXT NOT NULL,
            models_used TEXT NOT NULL DEFAULT '{}',
            summary_status TEXT NOT NULL DEFAULT 'pending'
        );

        CREATE TABLE IF NOT EXISTS speakers (
            id TEXT PRIMARY KEY,
            job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
            label TEXT NOT NULL,
            display_name TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS segments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
            start_seconds REAL NOT NULL,
            end_seconds REAL NOT NULL,
            speaker_id TEXT REFERENCES speakers(id) ON DELETE SET NULL,
            speaker_label TEXT NOT NULL DEFAULT 'Person A',
            text TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS stack_items (
            id TEXT PRIMARY KEY,
            url TEXT NOT NULL,
            canonical_id TEXT NOT NULL,
            platform TEXT NOT NULL,
            title TEXT,
            position INTEGER NOT NULL,
            status TEXT NOT NULL,
            source TEXT NOT NULL,
            error_message TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS models (
            id TEXT PRIMARY KEY,
            category TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'not_installed',
            path TEXT NOT NULL DEFAULT '',
            bytes_downloaded INTEGER NOT NULL DEFAULT 0,
            sha_verified INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_jobs_created_at ON jobs(created_at);
        CREATE INDEX IF NOT EXISTS idx_jobs_platform ON jobs(platform);
        CREATE INDEX IF NOT EXISTS idx_jobs_canonical_id ON jobs(canonical_id);
        CREATE INDEX IF NOT EXISTS idx_stack_position ON stack_items(position);
        CREATE INDEX IF NOT EXISTS idx_segments_job_id ON segments(job_id);
        CREATE INDEX IF NOT EXISTS idx_speakers_job_id ON speakers(job_id);
        ",
    )?;
    reconcile_interrupted_state(&conn);
    Ok(conn)
}

/// Clean temporary files inside a job folder without touching completed transcripts or stage.json.
pub fn cleanup_job_temp_files(folder_path: &str) {
    let dir = Path::new(folder_path);
    if !dir.is_dir() {
        return;
    }
    let wav = dir.join("audio_16k.wav");
    if wav.exists() {
        let _ = fs::remove_file(wav);
    }
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.ends_with(".part") || name.ends_with(".ytdl") {
                let _ = fs::remove_file(entry.path());
            }
        }
    }
}

/// On startup, reconcile jobs stuck in 'running' and models stuck in 'downloading'.
pub fn reconcile_interrupted_state(conn: &Connection) {
    if let Ok(mut stmt) = conn.prepare("SELECT id, folder_path FROM jobs WHERE status = 'running'") {
        if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))) {
            for (id, folder) in rows.flatten() {
                cleanup_job_temp_files(&folder);
                let _ = conn.execute(
                    "UPDATE jobs SET status = 'failed', error_message = 'Interrupted by unexpected app shutdown. Retry to resume.' WHERE id = ?1",
                    params![id],
                );
            }
        }
    }
    let _ = conn.execute(
        "UPDATE models SET status = 'not_installed' WHERE status = 'downloading'",
        [],
    );
}

pub fn load_settings(conn: &Connection) -> AppSettings {
    let defaults = AppSettings::default();
    let Ok(mut stmt) = conn.prepare("SELECT value FROM settings WHERE key = 'app_settings'") else {
        return defaults;
    };
    let res: Result<String> = stmt.query_row([], |row| row.get(0));
    match res {
        Ok(json) => serde_json::from_str(&json).unwrap_or(defaults),
        Err(_) => defaults,
    }
}

pub fn save_settings(conn: &Connection, settings: &AppSettings) -> Result<()> {
    let json = serde_json::to_string(settings).unwrap_or_else(|_| "{}".to_string());
    conn.execute(
        "INSERT INTO settings (key, value) VALUES ('app_settings', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![json],
    )?;
    Ok(())
}

pub fn get_stack_items(conn: &Connection) -> Result<Vec<StackItem>> {
    let mut stmt = conn.prepare(
        "SELECT id, url, canonical_id, platform, title, position, status, source, error_message, created_at
         FROM stack_items ORDER BY position ASC",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(StackItem {
            id: row.get(0)?,
            url: row.get(1)?,
            canonical_id: row.get(2)?,
            platform: row.get(3)?,
            title: row.get(4)?,
            position: row.get(5)?,
            status: row.get(6)?,
            source: row.get(7)?,
            error_message: row.get(8)?,
            created_at: row.get(9)?,
        })
    })?;
    Ok(rows.filter_map(|r| r.ok()).collect())
}

pub fn get_jobs(
    conn: &Connection,
    search: Option<&str>,
    platform: Option<&str>,
    language: Option<&str>,
    sort: Option<&str>,
) -> Result<Vec<Job>> {
    let order = match sort {
        Some("oldest") => "created_at ASC",
        Some("duration") => "duration_seconds DESC",
        Some("title") => "title ASC",
        _ => "created_at DESC",
    };

    let sql = format!(
        "SELECT id, canonical_id, url, platform, title, created_at, duration_seconds, language,
                speaker_count, status, stage, error_message, folder_path, models_used, summary_status
         FROM jobs
         WHERE (?1 IS NULL OR title LIKE '%' || ?1 || '%' OR canonical_id LIKE '%' || ?1 || '%')
           AND (?2 IS NULL OR platform = ?2)
           AND (?3 IS NULL OR language = ?3)
         ORDER BY {}",
        order
    );

    let mut stmt = conn.prepare(&sql)?;
    let search_param = search.filter(|s| !s.trim().is_empty());
    let platform_param = platform.filter(|s| !s.is_empty() && *s != "all");
    let lang_param = language.filter(|s| !s.is_empty() && *s != "all");

    let rows = stmt.query_map(params![search_param, platform_param, lang_param], |row| {
        Ok(Job {
            id: row.get(0)?,
            canonical_id: row.get(1)?,
            url: row.get(2)?,
            platform: row.get(3)?,
            title: row.get(4)?,
            created_at: row.get(5)?,
            duration_seconds: row.get(6)?,
            language: row.get(7)?,
            speaker_count: row.get(8)?,
            status: row.get(9)?,
            stage: row.get(10)?,
            error_message: row.get(11)?,
            folder_path: row.get(12)?,
            models_used: row.get(13)?,
            summary_status: row.get(14)?,
        })
    })?;

    Ok(rows.filter_map(|r| r.ok()).collect())
}

pub fn get_job_detail(conn: &Connection, job_id: &str) -> Result<JobDetail> {
    let job: Job = conn.query_row(
        "SELECT id, canonical_id, url, platform, title, created_at, duration_seconds, language,
                speaker_count, status, stage, error_message, folder_path, models_used, summary_status
         FROM jobs WHERE id = ?1",
        params![job_id],
        |row| {
            Ok(Job {
                id: row.get(0)?,
                canonical_id: row.get(1)?,
                url: row.get(2)?,
                platform: row.get(3)?,
                title: row.get(4)?,
                created_at: row.get(5)?,
                duration_seconds: row.get(6)?,
                language: row.get(7)?,
                speaker_count: row.get(8)?,
                status: row.get(9)?,
                stage: row.get(10)?,
                error_message: row.get(11)?,
                folder_path: row.get(12)?,
                models_used: row.get(13)?,
                summary_status: row.get(14)?,
            })
        },
    )?;

    let mut sp_stmt = conn.prepare(
        "SELECT s.id, s.job_id, s.label, s.display_name,
                COUNT(seg.id) as seg_count,
                COALESCE(SUM(seg.end_seconds - seg.start_seconds), 0.0) as talk_sec
         FROM speakers s
         LEFT JOIN segments seg ON seg.speaker_id = s.id
         WHERE s.job_id = ?1
         GROUP BY s.id
         ORDER BY s.label ASC",
    )?;

    let speakers: Vec<Speaker> = sp_stmt
        .query_map(params![job_id], |row| {
            Ok(Speaker {
                id: row.get(0)?,
                job_id: row.get(1)?,
                label: row.get(2)?,
                display_name: row.get(3)?,
                segment_count: row.get(4)?,
                talk_seconds: row.get(5)?,
            })
        })?
        .filter_map(|r| r.ok())
        .collect();

    let mut seg_stmt = conn.prepare(
        "SELECT seg.id, seg.job_id, seg.start_seconds, seg.end_seconds, seg.speaker_id,
                COALESCE(sp.display_name, seg.speaker_label) as sp_name, seg.text
         FROM segments seg
         LEFT JOIN speakers sp ON sp.id = seg.speaker_id
         WHERE seg.job_id = ?1
         ORDER BY seg.start_seconds ASC, seg.id ASC",
    )?;

    let segments: Vec<Segment> = seg_stmt
        .query_map(params![job_id], |row| {
            Ok(Segment {
                id: row.get(0)?,
                job_id: row.get(1)?,
                start_seconds: row.get(2)?,
                end_seconds: row.get(3)?,
                speaker_id: row.get(4)?,
                speaker_label: row.get(5)?,
                text: row.get(6)?,
            })
        })?
        .filter_map(|r| r.ok())
        .collect();

    let folder = PathBuf::from(&job.folder_path);
    let summary_md = fs::read_to_string(folder.join("summary.md")).unwrap_or_default();
    let ai_ready_txt = fs::read_to_string(folder.join("ai_ready.txt")).unwrap_or_default();

    Ok(JobDetail {
        job,
        speakers,
        segments,
        summary_md,
        ai_ready_txt,
    })
}

pub fn get_calendar_summary(
    conn: &Connection,
    year: i32,
    month: u32,
) -> Result<Vec<CalendarDaySummary>> {
    let prefix = format!("{:04}-{:02}-", year, month);
    let mut stmt = conn.prepare(
        "SELECT date(created_at, 'localtime') as d,
                SUM(CASE WHEN platform = 'youtube' THEN 1 ELSE 0 END) as yt,
                SUM(CASE WHEN platform = 'instagram' THEN 1 ELSE 0 END) as ig
         FROM jobs
         WHERE date(created_at, 'localtime') LIKE ?1 || '%'
         GROUP BY d
         ORDER BY d ASC",
    )?;
    let rows = stmt.query_map(params![prefix], |row| {
        Ok(CalendarDaySummary {
            date: row.get(0)?,
            youtube_count: row.get(1)?,
            instagram_count: row.get(2)?,
        })
    })?;
    Ok(rows.filter_map(|r| r.ok()).collect())
}

fn format_ts_txt(sec: f64) -> String {
    let total = sec.max(0.0) as u64;
    let h = total / 3600;
    let m = (total % 3600) / 60;
    let s = total % 60;
    format!("{:02}:{:02}:{:02}", h, m, s)
}

fn format_ts_srt(sec: f64) -> String {
    let total_ms = (sec.max(0.0) * 1000.0).round() as u64;
    let ms = total_ms % 1000;
    let total_s = total_ms / 1000;
    let h = total_s / 3600;
    let m = (total_s % 3600) / 60;
    let s = total_s % 60;
    format!("{:02}:{:02}:{:02},{:03}", h, m, s, ms)
}

/// Regenerate transcript.txt, transcript.md, transcript.srt, ai_ready.txt, and meta.json
/// whenever speakers are renamed/merged or a job finishes.
pub fn regenerate_job_outputs(conn: &Connection, job_id: &str) -> Result<()> {
    let detail = get_job_detail(conn, job_id)?;
    let folder = Path::new(&detail.job.folder_path);
    let _ = fs::create_dir_all(folder);

    let mut txt_lines = Vec::with_capacity(detail.segments.len());
    let mut md_lines = vec![
        format!("# {}", detail.job.title),
        String::new(),
        format!(
            "- **Platform:** {} | **Language:** {} | **Duration:** {}",
            detail.job.platform,
            detail.job.language,
            format_ts_txt(detail.job.duration_seconds)
        ),
        String::new(),
    ];
    let mut srt_lines = Vec::with_capacity(detail.segments.len() * 4);

    for (idx, seg) in detail.segments.iter().enumerate() {
        let ts = format_ts_txt(seg.start_seconds);
        txt_lines.push(format!("[{}] {}: {}", ts, seg.speaker_label, seg.text));
        md_lines.push(format!("**[{}] {}:** {}", ts, seg.speaker_label, seg.text));
        md_lines.push(String::new());

        srt_lines.push(format!("{}", idx + 1));
        srt_lines.push(format!(
            "{} --> {}",
            format_ts_srt(seg.start_seconds),
            format_ts_srt(seg.end_seconds)
        ));
        srt_lines.push(format!("{}: {}", seg.speaker_label, seg.text));
        srt_lines.push(String::new());
    }

    let txt_content = txt_lines.join("\n");
    let _ = fs::write(folder.join("transcript.txt"), &txt_content);
    let _ = fs::write(folder.join("transcript.md"), md_lines.join("\n"));
    let _ = fs::write(folder.join("transcript.srt"), srt_lines.join("\n"));

    let summary_md = fs::read_to_string(folder.join("summary.md")).unwrap_or_default();
    let ai_ready = format!(
        "Analyze the following video transcript and summary.\nSource: {} ({})\n\n=== SUMMARY ===\n{}\n\n=== TRANSCRIPT ===\n{}\n",
        detail.job.title,
        detail.job.url,
        if summary_md.trim().is_empty() {
            "(Summary not generated)"
        } else {
            summary_md.trim()
        },
        txt_content
    );
    let _ = fs::write(folder.join("ai_ready.txt"), ai_ready);

    let meta = serde_json::json!({
        "url": detail.job.url,
        "canonical_id": detail.job.canonical_id,
        "platform": detail.job.platform,
        "title": detail.job.title,
        "duration_seconds": detail.job.duration_seconds,
        "created_at": detail.job.created_at,
        "updated_at": Utc::now().to_rfc3339(),
        "models_used": serde_json::from_str::<serde_json::Value>(&detail.job.models_used).unwrap_or(serde_json::json!({})),
        "speaker_count": detail.speakers.len(),
        "language": detail.job.language,
    });
    let _ = fs::write(
        folder.join("meta.json"),
        serde_json::to_string_pretty(&meta).unwrap_or_default(),
    );

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_reconcile_interrupted_state_and_preserve_completed_outputs() {
        let dir = std::env::temp_dir().join("vt_crash_recovery_test");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let wav = dir.join("audio_16k.wav");
        let part = dir.join("source.webm.part");
        let transcript = dir.join("transcript.txt");
        fs::write(&wav, b"wav").unwrap();
        fs::write(&part, b"part").unwrap();
        fs::write(&transcript, b"completed transcript").unwrap();

        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE jobs (id TEXT PRIMARY KEY, status TEXT NOT NULL, error_message TEXT, folder_path TEXT NOT NULL);
             CREATE TABLE models (id TEXT PRIMARY KEY, status TEXT NOT NULL);",
        )
        .unwrap();
        conn.execute(
            "INSERT INTO jobs (id, status, error_message, folder_path) VALUES ('j1', 'running', NULL, ?1)",
            params![dir.to_string_lossy().to_string()],
        )
        .unwrap();
        conn.execute("INSERT INTO models (id, status) VALUES ('m1', 'downloading')", [])
            .unwrap();

        reconcile_interrupted_state(&conn);

        let status: String = conn
            .query_row("SELECT status FROM jobs WHERE id = 'j1'", [], |r| r.get(0))
            .unwrap();
        let m_status: String = conn
            .query_row("SELECT status FROM models WHERE id = 'm1'", [], |r| r.get(0))
            .unwrap();

        assert_eq!(status, "failed");
        assert_eq!(m_status, "not_installed");
        assert!(!wav.exists());
        assert!(!part.exists());
        assert!(transcript.exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_calendar_summary_uses_localtime() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE jobs (id TEXT PRIMARY KEY, platform TEXT NOT NULL, created_at TEXT NOT NULL);",
        )
        .unwrap();
        let now_utc = Utc::now();
        let expected_local = chrono::Local::now().format("%Y-%m-%d").to_string();
        let year: i32 = expected_local[0..4].parse().unwrap();
        let month: u32 = expected_local[5..7].parse().unwrap();
        conn.execute(
            "INSERT INTO jobs (id, platform, created_at) VALUES ('j1', 'youtube', ?1)",
            params![now_utc.to_rfc3339()],
        )
        .unwrap();

        let summary = get_calendar_summary(&conn, year, month).unwrap();
        assert_eq!(summary.len(), 1);
        assert_eq!(summary[0].date, expected_local);
        assert_eq!(summary[0].youtube_count, 1);
    }
}
