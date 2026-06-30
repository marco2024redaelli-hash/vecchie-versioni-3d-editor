"""Ri-ottimizza i GLB Draco-compressed usando gltf-transform.

Legge il log precedente (glb_optimize_log.txt), estrae i file con "file requires Draco",
e applica gltf-transform optimize --compress meshopt --simplify false (per preservare la
geometria CAD 1:1).
"""
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB = ROOT / "public" / "db"
PREV_LOG = ROOT / "tools" / "glb_optimize_log.txt"
LOG = ROOT / "tools" / "glb_optimize_draco_log.txt"
TIMEOUT = 1200  # 20 min per file (alcuni sono grossi)
GLTF_TRANSFORM = shutil.which("gltf-transform") or "gltf-transform"

def fmt(n):
    for u in ("B", "KB", "MB", "GB"):
        if n < 1024:
            return f"{n:.1f}{u}"
        n /= 1024
    return f"{n:.1f}TB"

def main():
    if not PREV_LOG.exists():
        print(f"Log precedente non trovato: {PREV_LOG}")
        sys.exit(1)

    targets = []
    pattern = re.compile(r"ERR (.+?\.glb): Error loading .+ file requires Draco")
    with PREV_LOG.open("r", encoding="utf-8") as f:
        for line in f:
            m = pattern.search(line)
            if m:
                rel = m.group(1).replace("\\", "/")
                full = DB / rel
                if full.exists():
                    targets.append(full)

    targets.sort(key=lambda p: p.stat().st_size, reverse=True)
    total = len(targets)
    print(f"Trovati {total} file Draco da riprocessare")

    before_sum = after_sum = 0
    ok = skip_noop = err = 0
    t_start = time.time()

    with LOG.open("w", encoding="utf-8") as log:
        for i, glb in enumerate(targets, 1):
            before = glb.stat().st_size
            tmp = glb.parent / (glb.stem + ".tmp.glb")
            t0 = time.time()
            try:
                result = subprocess.run(
                    [GLTF_TRANSFORM, "optimize", str(glb), str(tmp),
                     "--compress", "meshopt",
                     "--texture-compress", "false",
                     "--simplify", "false"],
                    capture_output=True, text=True, timeout=TIMEOUT,
                    shell=False,
                )
            except subprocess.TimeoutExpired:
                err += 1
                msg = f"[{i}/{total}] TIMEOUT {glb.relative_to(DB)}"
                print(msg); log.write(msg + "\n"); log.flush()
                if tmp.exists(): tmp.unlink()
                continue

            if result.returncode != 0 or not tmp.exists():
                err += 1
                tail = (result.stderr or result.stdout).strip().split("\n")[-1][:200]
                msg = f"[{i}/{total}] ERR {glb.relative_to(DB)}: {tail}"
                print(msg); log.write(msg + "\n"); log.flush()
                if tmp.exists(): tmp.unlink()
                continue

            after = tmp.stat().st_size
            if after >= before:
                tmp.unlink()
                skip_noop += 1
                continue

            tmp.replace(glb)
            before_sum += before
            after_sum += after
            ok += 1
            dt = time.time() - t0
            ratio = after / before * 100
            msg = f"[{i}/{total}] OK {glb.relative_to(DB)} {fmt(before)}->{fmt(after)} ({ratio:.0f}%) {dt:.1f}s"
            print(msg); log.write(msg + "\n"); log.flush()

    elapsed = time.time() - t_start
    summary = (
        f"\n--- SUMMARY ---\n"
        f"Totale file: {total}\n"
        f"Ottimizzati: {ok}\n"
        f"Skip (no miglioramento): {skip_noop}\n"
        f"Errori: {err}\n"
        f"Before: {fmt(before_sum)}\n"
        f"After:  {fmt(after_sum)}\n"
        f"Risparmio: {fmt(before_sum - after_sum)} ({(1 - after_sum/before_sum)*100:.1f}%)\n"
        f"Tempo: {elapsed/60:.1f} min\n"
    )
    print(summary)
    with LOG.open("a", encoding="utf-8") as log:
        log.write(summary)

if __name__ == "__main__":
    main()
