"""Stage marker helpers for crash-safe job resume."""

import json
import os
from typing import Any, Dict


def write_stage_marker(output_dir: str, stage: str, data: Dict[str, Any]) -> None:
    os.makedirs(output_dir, exist_ok=True)
    path = os.path.join(output_dir, "stage.json")
    existing: Dict[str, Any] = {}
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                existing = json.load(f)
        except Exception:
            existing = {}
    existing[stage] = data
    with open(path, "w", encoding="utf-8") as f:
        json.dump(existing, f, ensure_ascii=False, indent=2)


def read_stage_markers(output_dir: str) -> Dict[str, Any]:
    path = os.path.join(output_dir, "stage.json")
    if not os.path.exists(path):
        return {}
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}
