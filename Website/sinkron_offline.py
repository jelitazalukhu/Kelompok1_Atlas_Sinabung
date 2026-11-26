"""Sinkronkan data mode file lokal setelah mengubah GeoJSON."""
from pathlib import Path
import json
root = Path(__file__).resolve().parent
folder = root / "offline"
folder.mkdir(exist_ok=True)
for file in sorted((root / "data").glob("*json")):
    value = json.loads(file.read_text(encoding="utf-8"))
    key = "data/" + file.name
    target = folder / (file.name + ".js")
    target.write_text("localFiles[" + json.dumps(key) + "]=" + json.dumps(value, ensure_ascii=False, separators=(",", ":")) + ";", encoding="utf-8")
