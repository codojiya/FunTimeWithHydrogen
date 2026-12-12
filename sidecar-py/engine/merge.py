"""Merge transcript segments with diarization turns into Person A/B/C labels."""

from typing import Any, Dict, List


def _overlap(a_start: float, a_end: float, b_start: float, b_end: float) -> float:
    return max(0.0, min(a_end, b_end) - max(a_start, b_start))


def _person_label(index: int) -> str:
    """0 -> Person A, 1 -> Person B, ..., 25 -> Person Z, 26 -> Person AA."""
    if index < 26:
        return f"Person {chr(65 + index)}"
    return f"Person {index + 1}"


def merge_speakers(
    segments: List[Dict[str, Any]],
    turns: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Assign Person A/B/C in order of first appearance by maximum time overlap."""
    if not turns:
        return [
            {
                "start": s["start"],
                "end": s["end"],
                "text": s["text"],
                "speaker": "Person A",
            }
            for s in segments
        ]

    raw_to_person: Dict[str, str] = {}
    merged: List[Dict[str, Any]] = []

    for seg in segments:
        s_start = float(seg["start"])
        s_end = float(seg["end"])
        best_raw = None
        best_overlap = 0.0

        for t in turns:
            ov = _overlap(s_start, s_end, float(t["start"]), float(t["end"]))
            if ov > best_overlap:
                best_overlap = ov
                best_raw = str(t["speaker"])

        if best_raw is None:
            label = "Person A"
        else:
            if best_raw not in raw_to_person:
                raw_to_person[best_raw] = _person_label(len(raw_to_person))
            label = raw_to_person[best_raw]

        merged.append({
            "start": s_start,
            "end": s_end,
            "text": seg["text"],
            "speaker": label,
        })

    return merged
