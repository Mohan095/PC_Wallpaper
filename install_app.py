r"""
Installs Plush Live Wallpaper as a native per-user Windows 11 application:
- Copies app files to %LOCALAPPDATA%\Programs\PlushLiveWallpaper
- Generates plush_icon.ico
- Creates Start Menu & Desktop shortcuts (launchable via Windows Search & pinnable)
- Registers in Windows 11 Settings -> Apps -> Installed apps with clean uninstaller
"""

from __future__ import annotations

import ctypes
import os
from pathlib import Path
import shutil
import subprocess
import sys
import winreg

def get_windows_desktop_dir() -> Path:
    buf = ctypes.create_unicode_buffer(260)
    if ctypes.windll.shell32.SHGetFolderPathW(0, 0x0010, 0, 0, buf) == 0 and buf.value:
        return Path(buf.value)
    return Path(os.environ.get("USERPROFILE", str(Path.home()))) / "Desktop"


SOURCE_DIR = Path(__file__).resolve().parent
LOCAL_APPDATA = Path(os.environ.get("LOCALAPPDATA", str(Path.home() / "AppData" / "Local")))
APPDATA = Path(os.environ.get("APPDATA", str(Path.home() / "AppData" / "Roaming")))

INSTALL_DIR = LOCAL_APPDATA / "Programs" / "PlushLiveWallpaper"
START_MENU_DIR = APPDATA / "Microsoft" / "Windows" / "Start Menu" / "Programs"
DESKTOP_DIR = get_windows_desktop_dir()

APP_DISPLAY_NAME = "Plush Live Wallpaper"
APP_VERSION = "1.0.0"
APP_PUBLISHER = "Plush Studio"
UNINSTALL_REG_KEY = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\PlushLiveWallpaper"

DIRS_TO_COPY = [
    "templates",
    "vendor",
    "assets",
]

FILES_TO_COPY = [
    "index.html",
    "gallery.html",
    "style.css",
    "script.js",
    "studio.html",
    "wallpaper_app.py",
    "uninstall_app.py",
    "requirements.txt",
    "Launch Plush Wallpaper.bat",
    "Launch Silent.vbs",
]


def ensure_icon(target_dir: Path) -> Path:
    from PIL import Image, ImageDraw

    ico_path = target_dir / "plush_icon.ico"
    logo_png = SOURCE_DIR / "assets" / "app_logo.png"
    if logo_png.exists():
        img = Image.open(logo_png).convert("RGBA")
        img.save(ico_path, format="ICO", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
        return ico_path

    size = 256
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((16, 16, size - 16, size - 16), radius=58, fill=(14, 16, 22, 255), outline=(90, 220, 255, 255), width=10)
    draw.ellipse((68, 68, size - 68, size - 68), fill=(40, 200, 140, 255))
    img.save(ico_path, format="ICO", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    return ico_path


def find_pythonw() -> str:
    py = Path(sys.executable)
    pyw = py.with_name("pythonw.exe")
    return str(pyw if pyw.exists() else py)


def create_shortcut(lnk_path: Path, target_exe: str, arguments: str, work_dir: Path, icon_path: Path, desc: str) -> None:
    lnk_path.parent.mkdir(parents=True, exist_ok=True)
    ps_script = (
        "$ws = New-Object -ComObject WScript.Shell; "
        f"$sc = $ws.CreateShortcut('{str(lnk_path).replace(chr(39), chr(39)*2)}'); "
        f"$sc.TargetPath = '{target_exe.replace(chr(39), chr(39)*2)}'; "
        f"$sc.Arguments = '{arguments.replace(chr(39), chr(39)*2)}'; "
        f"$sc.WorkingDirectory = '{str(work_dir).replace(chr(39), chr(39)*2)}'; "
        f"$sc.IconLocation = '{str(icon_path).replace(chr(39), chr(39)*2)},0'; "
        f"$sc.Description = '{desc.replace(chr(39), chr(39)*2)}'; "
        "$sc.Save();"
    )
    subprocess.run(
        ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps_script],
        check=True,
        capture_output=True,
        text=True,
    )


def register_installed_app(install_dir: Path, icon_path: Path, python_exe: str) -> None:
    uninstall_cmd = f'"{python_exe}" "{install_dir / "uninstall_app.py"}"'
    size_kb = max(1, sum(p.stat().st_size for p in install_dir.rglob("*") if p.is_file()) // 1024)

    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, UNINSTALL_REG_KEY) as key:
        winreg.SetValueEx(key, "DisplayName", 0, winreg.REG_SZ, APP_DISPLAY_NAME)
        winreg.SetValueEx(key, "DisplayVersion", 0, winreg.REG_SZ, APP_VERSION)
        winreg.SetValueEx(key, "Publisher", 0, winreg.REG_SZ, APP_PUBLISHER)
        winreg.SetValueEx(key, "InstallLocation", 0, winreg.REG_SZ, str(install_dir))
        winreg.SetValueEx(key, "DisplayIcon", 0, winreg.REG_SZ, f"{icon_path},0")
        winreg.SetValueEx(key, "UninstallString", 0, winreg.REG_SZ, uninstall_cmd)
        winreg.SetValueEx(key, "NoModify", 0, winreg.REG_DWORD, 1)
        winreg.SetValueEx(key, "NoRepair", 0, winreg.REG_DWORD, 1)
        winreg.SetValueEx(key, "EstimatedSize", 0, winreg.REG_DWORD, size_kb)


def main() -> None:
    print(f"Installing {APP_DISPLAY_NAME} to {INSTALL_DIR} ...")
    INSTALL_DIR.mkdir(parents=True, exist_ok=True)

    for fname in FILES_TO_COPY:
        src = SOURCE_DIR / fname
        if src.exists():
            shutil.copy2(src, INSTALL_DIR / fname)

    for dname in DIRS_TO_COPY:
        src_d = SOURCE_DIR / dname
        if src_d.is_dir():
            dst_d = INSTALL_DIR / dname
            if dst_d.exists():
                shutil.rmtree(dst_d)
            shutil.copytree(src_d, dst_d)

    # Preserve existing user settings if present in source and not yet in install dir.
    if (SOURCE_DIR / "settings.json").exists() and not (INSTALL_DIR / "settings.json").exists():
        shutil.copy2(SOURCE_DIR / "settings.json", INSTALL_DIR / "settings.json")

    icon_path = ensure_icon(INSTALL_DIR)
    # Also keep a copy of the crisp multi-res icon in source folder.
    try:
        shutil.copy2(icon_path, SOURCE_DIR / "plush_icon.ico")
    except Exception:
        pass

    pythonw = find_pythonw()
    app_script_arg = f'"{INSTALL_DIR / "wallpaper_app.py"}"'

    # 1. Start Menu shortcut (shows up in Windows 11 Search & All Apps)
    start_lnk = START_MENU_DIR / f"{APP_DISPLAY_NAME}.lnk"
    create_shortcut(
        start_lnk,
        pythonw,
        app_script_arg,
        INSTALL_DIR,
        icon_path,
        "Interactive 3D Plush Fur Live Wallpaper for Windows 11",
    )

    # 2. Desktop shortcut
    desktop_lnk = DESKTOP_DIR / f"{APP_DISPLAY_NAME}.lnk"
    if DESKTOP_DIR.exists():
        create_shortcut(
            desktop_lnk,
            pythonw,
            app_script_arg,
            INSTALL_DIR,
            icon_path,
            "Interactive 3D Plush Fur Live Wallpaper for Windows 11",
        )

    # 3. Register in Windows 11 Settings -> Apps -> Installed apps
    register_installed_app(INSTALL_DIR, icon_path, str(Path(sys.executable)))

    # 4. Enable automatic start on Windows login (after shutdown / restart)
    run_key = r"Software\Microsoft\Windows\CurrentVersion\Run"
    startup_cmd = f'"{pythonw}" "{INSTALL_DIR / "wallpaper_app.py"}" --minimized'
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, run_key) as key:
        winreg.SetValueEx(key, "PlushLiveWallpaper", 0, winreg.REG_SZ, startup_cmd)

    print("Installed successfully!")
    print(f"  Install folder : {INSTALL_DIR}")
    print(f"  Start Menu     : {start_lnk}")
    if desktop_lnk.exists():
        print(f"  Desktop        : {desktop_lnk}")
    print("  Auto-Start     : Enabled (runs wallpaper automatically when laptop powers on)")
    print("  Registered in  : Windows Settings -> Apps -> Installed apps")


if __name__ == "__main__":
    main()
