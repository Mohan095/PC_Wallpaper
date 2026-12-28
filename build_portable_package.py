"""
Builds a 100% self-contained, zero-dependency, Smart-App-Control-safe
Windows 11 install package for ANY new laptop (NO Python, NO Node, NO pip, NO internet needed!):

  - Uses official Microsoft/PSF digitally-signed Python 3.12 Embeddable runtime
  - Pre-bundles ALL Python packages (pywebview, pythonnet, clr_loader, pystray, Pillow, etc.)
  - Pre-bundles ALL 7 interactive 3D live wallpapers + offline Three.js + NASA textures
  - Includes one-click "Install on This Laptop.bat" + "Run Portable.bat"
  - Outputs BOTH ready folder (D:\\PlushLiveWallpaper_Package) and ZIP (D:\\PlushLiveWallpaper_Windows_Package.zip)
"""

from __future__ import annotations

import os
from pathlib import Path
import shutil
import site
import subprocess
import sys
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parent
PKG_DIR = Path(r"D:\PlushLiveWallpaper_Package")
ZIP_OUT = Path(r"D:\PlushLiveWallpaper_Windows_Package.zip")
EMBED_URL = "https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip"
EMBED_CACHE = ROOT / "python-3.12.10-embed-amd64.zip"

APP_FILES = [
    "index.html",
    "studio.html",
    "gallery.html",
    "style.css",
    "script.js",
    "wallpaper_app.py",
    "uninstall_app.py",
    "plush_icon.ico",
]
APP_DIRS = [
    "templates",
    "vendor",
    "assets",
]

# Exact packages required by wallpaper_app.py (copied directly from current Python 3.12 site-packages)
SITE_ITEMS = [
    "webview",
    "pythonnet",
    "clr_loader",
    "clr.py",
    "pystray",
    "PIL",
    "bottle.py",
    "proxy_tools",
    "cffi",
    "pycparser",
    "six.py",
    "typing_extensions.py",
]

INSTALL_PACKAGE_PY = r'''"""Installs the bundled self-contained Plush Live Wallpaper onto this Windows 11 PC."""
from __future__ import annotations
import ctypes
import os
from pathlib import Path
import shutil
import subprocess
import time
import winreg

def get_windows_desktop_dir() -> Path:
    buf = ctypes.create_unicode_buffer(260)
    if ctypes.windll.shell32.SHGetFolderPathW(0, 0x0010, 0, 0, buf) == 0 and buf.value:
        return Path(buf.value)
    return Path(os.environ.get("USERPROFILE", str(Path.home()))) / "Desktop"

PKG_ROOT = Path(__file__).resolve().parent
LOCAL_APPDATA = Path(os.environ.get("LOCALAPPDATA", str(Path.home() / "AppData" / "Local")))
APPDATA = Path(os.environ.get("APPDATA", str(Path.home() / "AppData" / "Roaming")))
INSTALL_DIR = LOCAL_APPDATA / "Programs" / "PlushLiveWallpaper"
START_MENU_DIR = APPDATA / "Microsoft" / "Windows" / "Start Menu" / "Programs"
DESKTOP_DIR = get_windows_desktop_dir()

APP_DISPLAY_NAME = "Plush Live Wallpaper"
APP_VERSION = "2.0.0"
APP_PUBLISHER = "Plush Studio"
UNINSTALL_REG_KEY = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\PlushLiveWallpaper"

def create_shortcut(lnk_path: Path, target_exe: Path, arguments: str, work_dir: Path, icon_path: Path, desc: str) -> None:
    lnk_path.parent.mkdir(parents=True, exist_ok=True)
    esc = lambda s: str(s).replace("'", "''")
    ps = (
        "$ws = New-Object -ComObject WScript.Shell; "
        f"$sc = $ws.CreateShortcut('{esc(lnk_path)}'); "
        f"$sc.TargetPath = '{esc(target_exe)}'; "
        f"$sc.Arguments = '{esc(arguments)}'; "
        f"$sc.WorkingDirectory = '{esc(work_dir)}'; "
        f"$sc.IconLocation = '{esc(icon_path)},0'; "
        f"$sc.Description = '{esc(desc)}'; "
        "$sc.Save();"
    )
    subprocess.run(
        ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps],
        check=True,
        capture_output=True,
        creationflags=0x08000000,
    )

def main() -> None:
    print(f"Installing {APP_DISPLAY_NAME} (all packages & runtime included)...")
    # Stop any running instance first
    subprocess.run(
        [
            "powershell", "-NoProfile", "-Command",
            "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*PlushLiveWallpaper*wallpaper_app.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
        ],
        capture_output=True,
        creationflags=0x08000000,
    )
    time.sleep(0.4)

    INSTALL_DIR.mkdir(parents=True, exist_ok=True)
    for folder in ("runtime", "app"):
        src = PKG_ROOT / folder
        dst = INSTALL_DIR / folder
        if dst.exists():
            shutil.rmtree(dst, ignore_errors=True)
        shutil.copytree(src, dst, dirs_exist_ok=True)

    pythonw = INSTALL_DIR / "runtime" / "pythonw.exe"
    app_dir = INSTALL_DIR / "app"
    app_script = app_dir / "wallpaper_app.py"
    uninst_script = app_dir / "uninstall_app.py"
    icon_path = app_dir / "plush_icon.ico"

    create_shortcut(
        START_MENU_DIR / f"{APP_DISPLAY_NAME}.lnk",
        pythonw,
        f'"{app_script}"',
        app_dir,
        icon_path,
        "Interactive 3D Live Wallpapers for Windows 11",
    )
    if DESKTOP_DIR.exists():
        create_shortcut(
            DESKTOP_DIR / f"{APP_DISPLAY_NAME}.lnk",
            pythonw,
            f'"{app_script}"',
            app_dir,
            icon_path,
            "Interactive 3D Live Wallpapers for Windows 11",
        )

    size_kb = max(1, sum(p.stat().st_size for p in INSTALL_DIR.rglob("*") if p.is_file()) // 1024)
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, UNINSTALL_REG_KEY) as key:
        winreg.SetValueEx(key, "DisplayName", 0, winreg.REG_SZ, APP_DISPLAY_NAME)
        winreg.SetValueEx(key, "DisplayVersion", 0, winreg.REG_SZ, APP_VERSION)
        winreg.SetValueEx(key, "Publisher", 0, winreg.REG_SZ, APP_PUBLISHER)
        winreg.SetValueEx(key, "InstallLocation", 0, winreg.REG_SZ, str(INSTALL_DIR))
        winreg.SetValueEx(key, "DisplayIcon", 0, winreg.REG_SZ, f"{icon_path},0")
        winreg.SetValueEx(key, "UninstallString", 0, winreg.REG_SZ, f'"{pythonw}" "{uninst_script}"')
        winreg.SetValueEx(key, "NoModify", 0, winreg.REG_DWORD, 1)
        winreg.SetValueEx(key, "NoRepair", 0, winreg.REG_DWORD, 1)
        winreg.SetValueEx(key, "EstimatedSize", 0, winreg.REG_DWORD, size_kb)

    # Enable automatic wallpaper launch whenever Windows starts up (after shutdown / reboot)
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Run") as rk:
        winreg.SetValueEx(rk, "PlushLiveWallpaper", 0, winreg.REG_SZ, f'"{pythonw}" "{app_script}" --minimized')

    print("Installed successfully! Launching Plush Live Wallpaper...")
    subprocess.Popen([str(pythonw), str(app_script)], cwd=str(app_dir))
    try:
        ctypes.windll.user32.MessageBoxW(
            0,
            "Plush Live Wallpaper installed successfully!\n\nDesktop & Start Menu shortcuts have been created and the app is now launching.",
            APP_DISPLAY_NAME,
            0x40,
        )
    except Exception:
        pass

if __name__ == "__main__":
    main()
'''

INSTALL_BAT = r'''@echo off
title Install Plush Live Wallpaper (All Packages Included)
cd /d "%~dp0"
echo Installing Plush Live Wallpaper... (No Python or Node required)
"%~dp0runtime\python.exe" "%~dp0install_package.py"
'''

RUN_PORTABLE_BAT = r'''@echo off
cd /d "%~dp0app"
start "" "%~dp0runtime\pythonw.exe" "%~dp0app\wallpaper_app.py"
'''

README_TXT = r'''PLUSH LIVE WALLPAPER — STANDALONE WINDOWS 11 PACKAGE
====================================================
NO Python, NO Node.js, NO pip, and NO internet required!
Everything (official signed Python 3.12 runtime, pywebview,
pythonnet, pystray, Pillow, and all 7 3D live wallpapers)
is bundled inside this folder.

HOW TO INSTALL ON A NEW WINDOWS 11 LAPTOP:
1. Extract this folder anywhere (e.g. Desktop or Downloads).
2. Double-click "Install on This Laptop.bat".
3. Done! Desktop & Start Menu shortcuts are created and the
   app launches automatically.

OR RUN WITHOUT INSTALLING:
- Double-click "Run Portable.bat" to launch directly from
  this folder or a USB drive.
'''


def ensure_embed_zip() -> Path:
    if EMBED_CACHE.exists() and EMBED_CACHE.stat().st_size > 5_000_000:
        return EMBED_CACHE
    print(f"Downloading official signed Python 3.12 embeddable runtime...")
    urllib.request.urlretrieve(EMBED_URL, EMBED_CACHE)
    return EMBED_CACHE


def find_site_packages() -> Path:
    for p in site.getsitepackages():
        sp = Path(p)
        if (sp / "webview").exists():
            return sp
    raise RuntimeError("Could not locate site-packages containing webview")


def main() -> None:
    embed_zip = ensure_embed_zip()
    src_sp = find_site_packages()
    print(f"Using site-packages: {src_sp}")

    if PKG_DIR.exists():
        shutil.rmtree(PKG_DIR)
    runtime_dir = PKG_DIR / "runtime"
    app_dir = PKG_DIR / "app"
    dst_sp = runtime_dir / "Lib" / "site-packages"
    dst_sp.mkdir(parents=True, exist_ok=True)
    app_dir.mkdir(parents=True, exist_ok=True)

    # 1. Extract official signed Python 3.12 embeddable runtime
    print("[1/5] Extracting signed Python 3.12 runtime...")
    with zipfile.ZipFile(embed_zip, "r") as zf:
        zf.extractall(runtime_dir)

    # Enable site-packages & ..\app in python312._pth
    pth_file = runtime_dir / "python312._pth"
    pth_file.write_text(
        "python312.zip\n.\nLib\\site-packages\n..\\app\nimport site\n",
        encoding="utf-8",
    )

    # 2. Copy all required Python packages & compiled .pyd/.dll binaries
    print("[2/5] Bundling pywebview, pythonnet, clr_loader, pystray, Pillow & deps...")
    for item in SITE_ITEMS:
        src = src_sp / item
        if src.is_dir():
            shutil.copytree(src, dst_sp / item, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
        elif src.is_file():
            shutil.copy2(src, dst_sp / item)

    # Also copy compiled CFFI / root extension .pyd & .dist-info metadata needed by importlib.metadata
    for extra in src_sp.iterdir():
        name = extra.name.lower()
        if name.startswith("_cffi_backend") or (
            name.endswith(".dist-info")
            and any(name.startswith(p) for p in ("pywebview", "pythonnet", "clr_loader", "pystray", "pillow", "cffi", "bottle", "proxy_tools", "pycparser", "six", "typing_extensions"))
        ):
            dst = dst_sp / extra.name
            if extra.is_dir():
                shutil.copytree(extra, dst, dirs_exist_ok=True)
            else:
                shutil.copy2(extra, dst)

    # 3. Copy all 7 live 3D templates & app files
    print("[3/5] Bundling app code & all 7 3D live wallpaper templates...")
    for fname in APP_FILES:
        src = ROOT / fname
        if src.exists():
            shutil.copy2(src, app_dir / fname)
    for dname in APP_DIRS:
        src_dir = ROOT / dname
        if src_dir.exists():
            shutil.copytree(src_dir, app_dir / dname, dirs_exist_ok=True)

    # 4. Write one-click installer & portable launcher scripts
    print("[4/5] Writing one-click installer & portable launchers...")
    (PKG_DIR / "install_package.py").write_text(INSTALL_PACKAGE_PY, encoding="utf-8")
    (PKG_DIR / "Install on This Laptop.bat").write_text(INSTALL_BAT, encoding="utf-8")
    (PKG_DIR / "Run Portable.bat").write_text(RUN_PORTABLE_BAT, encoding="utf-8")
    (PKG_DIR / "README.txt").write_text(README_TXT, encoding="utf-8")

    # 5. Zip everything cleanly into D:\PlushLiveWallpaper_Windows_Package.zip
    print("[5/5] Creating shareable ZIP package...")
    if ZIP_OUT.exists():
        ZIP_OUT.unlink()
    with zipfile.ZipFile(ZIP_OUT, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for f in PKG_DIR.rglob("*"):
            if f.is_file():
                arc = Path("PlushLiveWallpaper_Package") / f.relative_to(PKG_DIR)
                zf.write(f, arcname=str(arc))

    zip_mb = ZIP_OUT.stat().st_size / (1024 * 1024)
    print(f"\nSUCCESS! Smart-App-Control-safe Windows 11 package ready:")
    print(f"  Folder : {PKG_DIR}")
    print(f"  ZIP    : {ZIP_OUT} ({zip_mb:.2f} MB)")


if __name__ == "__main__":
    main()
