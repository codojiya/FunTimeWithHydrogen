use serde::{Deserialize, Serialize};
use std::process::Command;
use std::sync::OnceLock;
use sysinfo::{Disks, System};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HardwareInfo {
    pub cpu_name: String,
    pub ram_gb: f64,
    pub disk_free_gb: f64,
    pub gpu_name: Option<String>,
    pub vram_gb: f64,
    pub tier: String,
    pub recommended_speech: String,
    pub recommended_summary: String,
    pub recommendation_reason: String,
}

static HARDWARE_CACHE: OnceLock<HardwareInfo> = OnceLock::new();

pub fn detect_hardware_info() -> HardwareInfo {
    HARDWARE_CACHE.get_or_init(probe_hardware_info).clone()
}

fn probe_hardware_info() -> HardwareInfo {
    let mut sys = System::new_all();
    sys.refresh_memory();
    sys.refresh_cpu_all();

    let cpu_name = sys
        .cpus()
        .first()
        .map(|c| c.brand().trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "CPU".to_string());

    let ram_gb = (sys.total_memory() as f64 / (1024.0 * 1024.0 * 1024.0) * 10.0).round() / 10.0;

    let disks = Disks::new_with_refreshed_list();
    let disk_free_bytes = disks
        .iter()
        .map(|d| d.available_space())
        .max()
        .unwrap_or(0);
    let disk_free_gb =
        (disk_free_bytes as f64 / (1024.0 * 1024.0 * 1024.0) * 10.0).round() / 10.0;

    let (gpu_name, vram_gb) = detect_nvidia_gpu();
    let (tier, recommended_speech, recommended_summary, recommendation_reason) =
        compute_tier(gpu_name.as_deref(), vram_gb, ram_gb);

    HardwareInfo {
        cpu_name,
        ram_gb,
        disk_free_gb,
        gpu_name,
        vram_gb,
        tier,
        recommended_speech,
        recommended_summary,
        recommendation_reason,
    }
}

fn detect_nvidia_gpu() -> (Option<String>, f64) {
    #[cfg(target_os = "windows")]
    use std::os::windows::process::CommandExt;

    let mut cmd = Command::new("nvidia-smi");
    cmd.args(["--query-gpu=name,memory.total", "--format=csv,noheader,nounits"]);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW

    let Ok(output) = cmd.output() else {
        return (None, 0.0);
    };

    if !output.status.success() {
        return (None, 0.0);
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let line = stdout.lines().next().unwrap_or("").trim();
    if line.is_empty() {
        return (None, 0.0);
    }

    let parts: Vec<&str> = line.split(',').map(|s| s.trim()).collect();
    if parts.len() >= 2 {
        let name = parts[0].to_string();
        let vram_mb: f64 = parts[1].parse().unwrap_or(0.0);
        let vram_gb = (vram_mb / 1024.0 * 10.0).round() / 10.0;
        (Some(name), vram_gb)
    } else {
        (None, 0.0)
    }
}

pub fn compute_tier(
    gpu_name: Option<&str>,
    vram_gb: f64,
    ram_gb: f64,
) -> (String, String, String, String) {
    if gpu_name.is_none() || vram_gb < 3.0 || ram_gb < 6.0 {
        return (
            "cpu-low".to_string(),
            "whisper-small".to_string(),
            "qwen2.5:1.5b".to_string(),
            "Runs on CPU (int8) for reliable performance without a 4 GB+ NVIDIA GPU.".to_string(),
        );
    }

    if vram_gb < 7.0 {
        return (
            "gpu-4gb".to_string(),
            "whisper-medium".to_string(),
            "qwen2.5:3b".to_string(),
            format!("Fits in {:.1} GB VRAM with int8_float16.", vram_gb),
        );
    }

    let summary = if ram_gb >= 16.0 {
        "qwen2.5:7b"
    } else {
        "qwen2.5:3b"
    };

    (
        "gpu-8gb".to_string(),
        "whisper-large-v3-turbo".to_string(),
        summary.to_string(),
        format!("High VRAM ({:.1} GB) supports top-accuracy models.", vram_gb),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cpu_tier() {
        let (tier, speech, summary, _) = compute_tier(None, 0.0, 8.0);
        assert_eq!(tier, "cpu-low");
        assert_eq!(speech, "whisper-small");
        assert_eq!(summary, "qwen2.5:1.5b");
    }

    #[test]
    fn test_gpu_4gb_tier() {
        let (tier, speech, summary, _) = compute_tier(Some("NVIDIA GeForce RTX 3050"), 4.0, 16.0);
        assert_eq!(tier, "gpu-4gb");
        assert_eq!(speech, "whisper-medium");
        assert_eq!(summary, "qwen2.5:3b");
    }

    #[test]
    fn test_gpu_8gb_tier() {
        let (tier, speech, summary, _) = compute_tier(Some("NVIDIA GeForce GTX 1080"), 8.0, 16.0);
        assert_eq!(tier, "gpu-8gb");
        assert_eq!(speech, "whisper-large-v3-turbo");
        assert_eq!(summary, "qwen2.5:7b");
    }
}
