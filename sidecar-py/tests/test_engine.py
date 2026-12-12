import os
import tempfile
from engine.merge import merge_speakers
from engine.export import read_stage_markers, write_stage_marker
from engine.diarize import diarize_audio
from engine.download_media import build_ydl_opts, _resolve_downloaded_file


def test_merge_speakers_fallback():
    segs = [{"start": 0.0, "end": 2.0, "text": "Hello"}]
    merged = merge_speakers(segs, [])
    assert len(merged) == 1
    assert merged[0]["speaker"] == "Person A"


def test_merge_speakers_three_speakers_order():
    segs = [
        {"start": 0.0, "end": 3.0, "text": "First speaker"},
        {"start": 3.0, "end": 6.0, "text": "Second speaker"},
        {"start": 6.0, "end": 9.0, "text": "Third speaker"},
        {"start": 9.0, "end": 12.0, "text": "First again"},
    ]
    turns = [
        {"start": 0.0, "end": 3.2, "speaker": "SPEAKER_02"},
        {"start": 3.1, "end": 6.0, "speaker": "SPEAKER_00"},
        {"start": 6.0, "end": 9.1, "speaker": "SPEAKER_01"},
        {"start": 9.0, "end": 12.0, "speaker": "SPEAKER_02"},
    ]
    merged = merge_speakers(segs, turns)
    assert [m["speaker"] for m in merged] == ["Person A", "Person B", "Person C", "Person A"]


def test_stage_markers_roundtrip():
    with tempfile.TemporaryDirectory() as tmp:
        write_stage_marker(tmp, "download", {"file": "source.webm", "title": "Test"})
        write_stage_marker(tmp, "audio", {"wav": "audio_16k.wav"})
        markers = read_stage_markers(tmp)
        assert markers["download"]["title"] == "Test"
        assert markers["audio"]["wav"] == "audio_16k.wav"


def test_diarize_safe_fallback_without_token_or_compatible_torch():
    assert diarize_audio("nonexistent.wav", "") == []
    assert diarize_audio("nonexistent.wav", "hf_dummy_token") == []


def test_cookie_isolation_youtube_vs_instagram():
    with tempfile.NamedTemporaryFile(suffix=".txt", delete=False) as tf:
        cookie_path = tf.name
    try:
        yt_opts = build_ydl_opts(
            "https://youtube.com/shorts/abc123",
            "out.%(ext)s",
            cookie_source="firefox",
            cookies_file=cookie_path,
        )
        assert "cookiefile" not in yt_opts
        assert "cookiesfrombrowser" not in yt_opts

        ig_opts = build_ydl_opts(
            "https://instagram.com/reel/DgxaZ2nyFFf",
            "out.%(ext)s",
            cookie_source="firefox",
            cookies_file=cookie_path,
        )
        assert ig_opts["cookiefile"] == cookie_path
    finally:
        os.remove(cookie_path)


def test_resolve_downloaded_file_extension_fallback():
    with tempfile.TemporaryDirectory() as tmp:
        actual = os.path.join(tmp, "source.mp4")
        with open(actual, "wb") as f:
            f.write(b"1234")
        resolved = _resolve_downloaded_file(os.path.join(tmp, "source.webm"), tmp)
        assert resolved == actual
