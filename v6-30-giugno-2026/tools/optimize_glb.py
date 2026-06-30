"""Batch optimize .glb files in public/db using gltfpack -cc (meshopt).

Processa in place con file temporaneo + rename atomico.
Skippa file < 500 KB (non vale la pena comprimere).
Se il file ottimizzato non e' piu' piccolo, mantiene l'originale.
"""
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB = ROOT / "public" / "db"
LOG = ROOT / "tools" / "glb_optimize_log.txt"
MIN_SIZE = 500 * 1024  # 500 KB
TIMEOUT = 600  # 10 min per file
GLTFPACK = shutil.which("gltfpack") or "gltfpack"

def fmt(n):
    for u in ("B", "KB", "MB", "GB"):
        if n < 1024:
            return f"{n:.1f}{u}"
        n /= 1024
    return f"{n:.1f}TB"

def main():
    if not DB.exists():
        print(f"Cartella non trovata: {DB}")
        sys.exit(1)

    # Pulizia file .tmp.glb eventualmente lasciati da run precedenti interrotti
    for orphan in DB.rglob("*.tmp.glb"):
        orphan.unlink()

    glbs = sorted(
        (p for p in DB.rglob("*.glb") if not p.name.endswith(".tmp.glb")),
        key=lambda p: p.stat().st_size, reverse=True,
    )
    total = len(glbs)
    print(f"Trovati {total} file .glb")

    before_sum = after_sum = 0
    ok = skip_small = skip_noop = err = 0
    t_start = time.time()

    with LOG.open("w", encoding="utf-8") as log:
        for i, glb in enumerate(glbs, 1):
            before = glb.stat().st_size
            if before < MIN_SIZE:
                skip_small += 1
                continue

            tmp = glb.parent / (glb.stem + ".tmp.glb")
            t0 = time.time()
            try:
                result = subprocess.run(
                    [GLTFPACK, "-i", str(glb), "-o", str(tmp), "-cc"],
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
                msg = f"[{i}/{total}] ERR {glb.relative_to(DB)}: {result.stderr.strip()[:200]}"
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
        f"Skip (troppo piccoli): {skip_small}\n"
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
