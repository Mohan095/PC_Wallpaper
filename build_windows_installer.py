"""
Builds a 100% standalone, zero-dependency Windows 11 installer:
  D:\\3D\\PlushLiveWallpaper_Setup.exe
  (and portable bundle D:\\3D\\dist-win\\PlushLiveWallpaper\\)

Target PCs do NOT need Python, Node.js, pip, or internet!
"""

from __future__ import annotations

from pathlib import Path
import shutil
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parent
BUILD_ROOT = ROOT / "win-build"
DIST_DIR = BUILD_ROOT / "dist"
WORK_DIR = BUILD_ROOT / "work"
SPEC_DIR = BUILD_ROOT / "spec"
ICON_PATH = ROOT / "plush_icon.ico"
OUTPUT_SETUP = ROOT / "PlushLiveWallpaper_Setup.exe"

WEB_FILES = [
    "index.html",
    "studio.html",
    "gallery.html",
    "style.css",
    "script.js",
    "plush_icon.ico",
]
WEB_DIRS = [
    "templates",
    "vendor",
    "assets",
]


def run_cmd(cmd: list[str], label: str) -> None:
    print(f"\n=== {label} ===")
    res = subprocess.run(cmd, cwd=str(ROOT))
    if res.returncode != 0:
        raise RuntimeError(f"{label} failed (exit code {res.returncode})")


def ensure_icon() -> None:
    if ICON_PATH.exists():
        return
    from PIL import Image, ImageDraw
    size = 256
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((16, 16, size - 16, size - 16), radius=58, fill=(243, 237, 228, 255), outline=(44, 38, 34, 255), width=10)
    draw.rounded_rectangle((48, 96, 88, 200), radius=16, fill=(31, 95, 230, 255))
    draw.rounded_rectangle((168, 96, 208, 200), radius=16, fill=(30, 165, 42, 255))
    draw.line([(68, 92), (128, 144), (188, 92)], fill=(235, 28, 26, 255), width=32, joint="curve")
    draw.line([(156, 120), (188, 92)], fill=(247, 176, 12, 255), width=32)
    img.save(ICON_PATH, format="ICO", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])


def main() -> None:
    ensure_icon()
    if BUILD_ROOT.exists():
        shutil.rmtree(BUILD_ROOT)
    for d in (DIST_DIR, WORK_DIR, SPEC_DIR):
        d.mkdir(parents=True, exist_ok=True)

    py = sys.executable

    # 1. Build standalone PlushLiveWallpaper.exe (--onedir for fast <1s boot + all DLLs)
    run_cmd(
        [
            py,
            "-m",
            "PyInstaller",
            "--noconfirm",
            "--clean",
            "--onedir",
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
            str(ROOT / "wallpaper_app.py"),
        ],
        "1/4 Build PlushLiveWallpaper.exe",
    )

    bundle_dir = DIST_DIR / "PlushLiveWallpaper"

    # 2. Copy all 7 templates, vendor Three.js, NASA textures & preview images into bundle
    print("\n=== 2/4 Copy 3D web templates & assets into standalone bundle ===")
    for fname in WEB_FILES:
        src = ROOT / fname
        if src.exists():
            shutil.copy2(src, bundle_dir / fname)
    for dname in WEB_DIRS:
        src_dir = ROOT / dname
        if src_dir.exists():
            shutil.copytree(src_dir, bundle_dir / dname, dirs_exist_ok=True)

    # 3. Build standalone UninstallPlushWallpaper.exe (zero Python needed to uninstall!)
    run_cmd(
        [
            py,
            "-m",
            "PyInstaller",
            "--noconfirm",
            "--clean",
            "--onefile",
            "--noconsole",
            "--name",
            "UninstallPlushWallpaper",
            "--icon",
            str(ICON_PATH),
            "--distpath",
            str(bundle_dir),
            "--workpath",
            str(WORK_DIR / "uninst"),
            "--specpath",
            str(SPEC_DIR),
            str(ROOT / "uninstall_app.py"),
        ],
        "3/4 Build UninstallPlushWallpaper.exe",
    )

    # 4. Pack bundle into payload.zip and compile single-file Setup.exe
    payload_zip = BUILD_ROOT / "payload.zip"
    print(f"\n=== Packing {payload_zip.name} ... ===")
    with zipfile.ZipFile(payload_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for file_path in bundle_dir.rglob("*"):
            if file_path.is_file():
                zf.write(file_path, arcname=file_path.relative_to(bundle_dir))
    print(f"payload.zip size: {payload_zip.stat().st_size / (1024 * 1024):.2f} MB")

    run_cmd(
        [
            py,
            "-m",
            "PyInstaller",
            "--noconfirm",
            "--clean",
            "--onefile",
            "--noconsole",
            "--name",
            "PlushLiveWallpaper_Setup",
            "--icon",
            str(ICON_PATH),
            "--distpath",
            str(ROOT),
            "--workpath",
            str(WORK_DIR / "setup"),
            "--specpath",
            str(SPEC_DIR),
            "--add-data",
            f"{payload_zip};.",
            str(ROOT / "installer_stub.py"),
        ],
        "4/4 Build single-file PlushLiveWallpaper_Setup.exe",
    )

    size_mb = OUTPUT_SETUP.stat().st_size / (1024 * 1024)
    print(f"\nSUCCESS! Zero-dependency Windows installer created:")
    print(f"  {OUTPUT_SETUP} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
