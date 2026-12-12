use chrono::Utc;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

const MAX_LOG_BYTES: u64 = 2 * 1024 * 1024; // 2 MB rotation threshold
const TAIL_READ_BYTES: i64 = 64 * 1024; // Read at most last 64 KB for UI

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogEntry {
    pub timestamp: String,
    pub level: String,
    pub stage: String,
    pub message: String,
}

pub fn app_data_dir() -> PathBuf {
    let base = dirs::config_dir().unwrap_or_else(|| PathBuf::from("."));
    let dir = base.join("VideoTranscriber");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn logs_dir() -> PathBuf {
    let dir = app_data_dir().join("logs");
    let _ = fs::create_dir_all(&dir);
    dir
}

fn redact_secrets(msg: &str) -> String {
    static HF_RE: OnceLock<Regex> = OnceLock::new();
    let re = HF_RE.get_or_init(|| Regex::new(r"hf_[A-Za-z0-9]{10,}").unwrap());
    re.replace_all(msg, "hf_[REDACTED]").to_string()
}

fn write_raw_entry(path: &PathBuf, entry: &LogEntry) {
    if let Ok(meta) = fs::metadata(path) {
        if meta.len() >= MAX_LOG_BYTES {
            let rotated = path.with_file_name("app.jsonl.1");
            let _ = fs::rename(path, rotated);
        }
    }
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
        if let Ok(line) = serde_json::to_string(entry) {
            let _ = writeln!(file, "{}", line);
        }
    }
}

pub fn log_event(level: &str, stage: &str, message: &str) {
    static WRITE_LOCK: OnceLock<Mutex<(String, String, String, u64)>> = OnceLock::new();
    let sanitized = redact_secrets(message);
    let dedup_key = format!("{}:{}:{}", level, stage, sanitized);
    let path = logs_dir().join("app.jsonl");

    let lock = WRITE_LOCK.get_or_init(|| Mutex::new((String::new(), String::new(), String::new(), 0)));
    let Ok(mut state) = lock.lock() else {
        return;
    };

    if state.0 == dedup_key {
        state.3 += 1;
        // Periodically flush repeat summary every 50 occurrences
        if state.3 % 50 == 0 {
            let summary = LogEntry {
                timestamp: Utc::now().to_rfc3339(),
                level: state.1.clone(),
                stage: state.2.clone(),
                message: format!("(Previous message repeated {} times)", state.3),
            };
            write_raw_entry(&path, &summary);
        }
        return;
    }

    // Flush any pending suppressed count from the previous distinct message
    if state.3 > 0 {
        let summary = LogEntry {
            timestamp: Utc::now().to_rfc3339(),
            level: state.1.clone(),
            stage: state.2.clone(),
            message: format!("(Previous message repeated {} times)", state.3),
        };
        write_raw_entry(&path, &summary);
    }

    *state = (dedup_key, level.to_string(), stage.to_string(), 0);
    let entry = LogEntry {
        timestamp: Utc::now().to_rfc3339(),
        level: level.to_string(),
        stage: stage.to_string(),
        message: sanitized,
    };
    write_raw_entry(&path, &entry);
}

pub fn read_recent_logs_from(path: &PathBuf, limit: usize) -> Vec<LogEntry> {
    let Ok(mut file) = File::open(path) else {
        return Vec::new();
    };
    let len = file.metadata().map(|m| m.len() as i64).unwrap_or(0);
    let seeked = len > TAIL_READ_BYTES;
    if seeked {
        let _ = file.seek(SeekFrom::End(-TAIL_READ_BYTES));
    }
    let mut buf = Vec::new();
    if file.read_to_end(&mut buf).is_err() {
        return Vec::new();
    }
    let lossy = String::from_utf8_lossy(&buf);
    let slice = if seeked {
        // Drop partial first line when seeking into the middle of the file
        lossy.split_once('\n').map(|x| x.1).unwrap_or("")
    } else {
        lossy.as_ref()
    };

    let mut entries: Vec<LogEntry> = slice
        .lines()
        .rev()
        .take(limit)
        .filter_map(|line| serde_json::from_str::<LogEntry>(line).ok())
        .collect();
    entries.shrink_to_fit();
    entries
}

pub fn read_recent_logs(limit: usize) -> Vec<LogEntry> {
    read_recent_logs_from(&logs_dir().join("app.jsonl"), limit)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_redact_hf_token() {
        let input = "Auth failed for hf_AbCdEfGhIjKlMnOpQrStUvWxYz";
        let out = redact_secrets(input);
        assert!(!out.contains("hf_AbCd"));
        assert!(out.contains("hf_[REDACTED]"));
    }

    #[test]
    fn test_tail_read_with_unicode_and_partial_first_line() {
        let dir = std::env::temp_dir().join("vt_log_test");
        let _ = fs::create_dir_all(&dir);
        let path = dir.join("test_tail.jsonl");
        let mut f = File::create(&path).unwrap();
        // Write > 64 KB so SeekFrom::End(-TAIL_READ_BYTES) triggers
        for i in 0..1200 {
            let entry = LogEntry {
                timestamp: "2026-12-12T00:00:00Z".to_string(),
                level: "INFO".to_string(),
                stage: "test".to_string(),
                message: format!("Entry {} हिन्दी परीक्षण", i),
            };
            writeln!(f, "{}", serde_json::to_string(&entry).unwrap()).unwrap();
        }
        drop(f);

        let logs = read_recent_logs_from(&path, 10);
        assert_eq!(logs.len(), 10);
        assert!(logs[0].message.contains("1199"));
        assert!(logs[0].message.contains("हिन्दी"));
        let _ = fs::remove_dir_all(&dir);
    }
}
