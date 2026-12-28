"""
Packages the ENTIRE d:\\3D Live Wallpaper folder (all 11 3D templates, offline
Three.js, NASA Earth textures, Cyber Samurai, Portfolio Desk, Studio UI,
icons & Python/pywebview runtime) into ONE single standalone Windows .exe:

  d:\\3D\\PlushLiveWallpaper.exe
"""

from __future__ import annotations

from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
BUILD_ROOT = ROOT / "win-build"
DIST_DIR = BUILD_ROOT / "dist"
WORK_DIR = BUILD_ROOT / "work"
SPEC_DIR = BUILD_ROOT / "spec"
ICON_PATH = ROOT / "plush_icon.ico"
OUT_EXE = ROOT / "PlushLiveWallpaper.exe"

DATA_FILES = [
    "index.html",
    "studio.html",
    "gallery.html",
    "mobile.html",
    "style.css",
    "script.js",
    "manifest.webmanifest",
    "plush_icon.ico",
]
DATA_DIRS = [
    "templates",
    "vendor",
    "assets",
]


def main() -> None:
    if BUILD_ROOT.exists():
        shutil.rmtree(BUILD_ROOT, ignore_errors=True)
    for d in (DIST_DIR, WORK_DIR, SPEC_DIR):
        d.mkdir(parents=True, exist_ok=True)

    cmd = [
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onefile",
        "--noconsole",
        "--name",
        "PlushLiveWallpaper",
        "--icon",
        str(ICON_PATH),
        "--distpath",
        str(DIST_DIR),
        "--workpath",
        str(WORK_DIR),
        "--specpath",
        str(SPEC_DIR),
        "--collect-all",
        "webview",
        "--collect-all",
        "pythonnet",
        "--collect-all",
        "clr_loader",
        "--collect-all",
        "pystray",
        "--collect-all",
        "PIL",
        "--hidden-import",
        "webview.platforms.winforms",
        "--hidden-import",
        "webview.platforms.edgechromium",
        "--hidden-import",
        "pystray._win32",
    ]

    for fname in DATA_FILES:
        src = ROOT / fname
        if src.exists():
            cmd.extend(["--add-data", f"{src};."])

    for dname in DATA_DIRS:
        src_dir = ROOT / dname
        if src_dir.is_dir():
            cmd.extend(["--add-data", f"{src_dir};{dname}"])

    cmd.append(str(ROOT / "wallpaper_app.py"))

    print("Building single-file PlushLiveWallpaper.exe (full d:\\3D folder bundled)...")
    res = subprocess.run(cmd, cwd=str(ROOT))
    if res.returncode != 0:
        raise SystemExit(res.returncode)

    built = DIST_DIR / "PlushLiveWallpaper.exe"
    if not built.exists():
        raise RuntimeError(f"Expected output EXE not found: {built}")

    shutil.copy2(built, OUT_EXE)
    size_mb = OUT_EXE.stat().st_size / (1024 * 1024)
    print(f"\nSUCCESS! Single-file EXE created:\n  {OUT_EXE} ({size_mb:.2f} MB)")

    # Clean up temporary PyInstaller build artifacts
    shutil.rmtree(BUILD_ROOT, ignore_errors=True)


if __name__ == "__main__":
    main()
