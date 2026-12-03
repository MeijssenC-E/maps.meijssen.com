#!/usr/bin/env python3
"""
Downloadt alle 197 SVG-vlaggen uit hampusborgos/country-flags (Public Domain),
optimaliseert ze met SVGO zonder kwaliteitsverlies en slaat ze op in assets/flags/{iso2}.svg.
"""

import concurrent.futures
import json
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT_DIR / "scripts" / "world_countries_config.json"
FLAGS_DIR = ROOT_DIR / "assets" / "flags"
BASE_URL = "https://raw.githubusercontent.com/hampusborgos/country-flags/main/svg/{iso2}.svg"


def download_flag(iso2: str, dest_dir: Path) -> tuple[str, int]:
    url = BASE_URL.format(iso2=iso2)
    req = urllib.request.Request(url, headers={"User-Agent": "TopografieTrainer/1.0 (https://maps.meijssen.com)"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = resp.read()
    out = dest_dir / f"{iso2}.svg"
    out.write_bytes(data)
    return iso2, len(data)


def main():
    config = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    iso2_list = config["iso2_list"]
    print(f"Stap 1: Downloaden van {len(iso2_list)} vlaggen uit hampusborgos/country-flags...")

    FLAGS_DIR.mkdir(parents=True, exist_ok=True)
    # Verwijder eventuele oude vlaggen buiten de 197-lijst
    valid_names = {f"{code}.svg" for code in iso2_list}
    for existing in FLAGS_DIR.glob("*.svg"):
        if existing.name not in valid_names:
            existing.unlink()

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        raw_total = 0
        failed = []

        with concurrent.futures.ThreadPoolExecutor(max_workers=16) as ex:
            futures = {ex.submit(download_flag, code, tmp_dir): code for code in iso2_list}
            for fut in concurrent.futures.as_completed(futures):
                code = futures[fut]
                try:
                    _, size = fut.result()
                    raw_total += size
                except Exception as e:
                    failed.append((code, str(e)))

        if failed:
            print(f"FOUT: {len(failed)} vlaggen konden niet worden gedownload: {failed}", file=sys.stderr)
            sys.exit(1)

        print(f"  {len(iso2_list)} vlaggen gedownload ({raw_total / 1024:.1f} KB ongeoptimaliseerd).")
        print("Stap 2: Optimaliseren met SVGO (batch)...")
        cmd = [
            "npx",
            "--yes",
            "svgo",
            "--folder",
            str(tmp_dir),
            "--output",
            str(FLAGS_DIR),
            "--multipass",
            "--quiet",
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            print(f"Fout bij SVGO:\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}", file=sys.stderr)
            sys.exit(res.returncode)

    opt_total = sum((FLAGS_DIR / f"{code}.svg").stat().st_size for code in iso2_list)
    saved_pct = (1.0 - opt_total / raw_total) * 100.0 if raw_total else 0.0
    print(
        f"  Gereed! {len(iso2_list)} vlaggen opgeslagen in {FLAGS_DIR} "
        f"({opt_total / 1024:.1f} KB geoptimaliseerd, -{saved_pct:.1f}%)."
    )


if __name__ == "__main__":
    main()
