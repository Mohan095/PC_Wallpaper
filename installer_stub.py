r"""
Plush Live Wallpaper — Standalone Zero-Dependency Windows 11 Installer
Runs on ANY Windows 11 laptop with NO Python, NO Node.js, NO pip, and NO internet required.
Extracts the bundled self-contained PlushLiveWallpaper.exe + all 7 3D templates,
creates Desktop & Start Menu shortcuts, registers in Windows Installed Apps, and launches the app.
"""

from __future__ import annotations

import ctypes
import os
from pathlib import Path
import shutil
import subprocess
import sys
import threading
import time
import tkinter as tk
from tkinter import ttk
import winreg
import zipfile

APP_DISPLAY_NAME = "Plush Live Wallpaper"
APP_VERSION = "2.0.0"
APP_PUBLISHER = "Plush Studio"
UNINSTALL_REG_KEY = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\PlushLiveWallpaper"

LOCAL_APPDATA = Path(os.environ.get("LOCALAPPDATA", str(Path.home() / "AppData" / "Local")))
APPDATA = Path(os.environ.get("APPDATA", str(Path.home() / "AppData" / "Roaming")))
INSTALL_DIR = LOCAL_APPDATA / "Programs" / "PlushLiveWallpaper"
START_MENU_DIR = APPDATA / "Microsoft" / "Windows" / "Start Menu" / "Programs"


def get_windows_desktop_dir() -> Path:
    buf = ctypes.create_unicode_buffer(260)
    if ctypes.windll.shell32.SHGetFolderPathW(0, 0x0010, 0, 0, buf) == 0 and buf.value:
        return Path(buf.value)
    return Path(os.environ.get("USERPROFILE", str(Path.home()))) / "Desktop"


def resource_path(name: str) -> Path:
    base = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    return base / name


def create_shortcut(lnk_path: Path, target_exe: Path, work_dir: Path, icon_path: Path, desc: str) -> None:
    lnk_path.parent.mkdir(parents=True, exist_ok=True)
    esc = lambda s: str(s).replace("'", "''")
    ps_script = (
        "$ws = New-Object -ComObject WScript.Shell; "
        f"$sc = $ws.CreateShortcut('{esc(lnk_path)}'); "
        f"$sc.TargetPath = '{esc(target_exe)}'; "
        f"$sc.WorkingDirectory = '{esc(work_dir)}'; "
        f"$sc.IconLocation = '{esc(icon_path)},0'; "
        f"$sc.Description = '{esc(desc)}'; "
        "$sc.Save();"
    )
    subprocess.run(
        ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps_script],
        check=True,
        capture_output=True,
        creationflags=0x08000000,
    )


def register_installed_app(install_dir: Path, icon_path: Path, uninstaller_exe: Path) -> None:
    size_kb = max(1, sum(p.stat().st_size for p in install_dir.rglob("*") if p.is_file()) // 1024)
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, UNINSTALL_REG_KEY) as key:
        winreg.SetValueEx(key, "DisplayName", 0, winreg.REG_SZ, APP_DISPLAY_NAME)
        winreg.SetValueEx(key, "DisplayVersion", 0, winreg.REG_SZ, APP_VERSION)
        winreg.SetValueEx(key, "Publisher", 0, winreg.REG_SZ, APP_PUBLISHER)
        winreg.SetValueEx(key, "InstallLocation", 0, winreg.REG_SZ, str(install_dir))
        winreg.SetValueEx(key, "DisplayIcon", 0, winreg.REG_SZ, f"{icon_path},0")
        winreg.SetValueEx(key, "UninstallString", 0, winreg.REG_SZ, f'"{uninstaller_exe}"')
        winreg.SetValueEx(key, "NoModify", 0, winreg.REG_DWORD, 1)
        winreg.SetValueEx(key, "NoRepair", 0, winreg.REG_DWORD, 1)
        winreg.SetValueEx(key, "EstimatedSize", 0, winreg.REG_DWORD, size_kb)


def do_install(set_status, set_progress) -> Path:
    payload = resource_path("payload.zip")
    if not payload.exists():
        raise FileNotFoundError("Embedded payload.zip not found.")

    set_status("Stopping any running instance...")
    set_progress(8)
    subprocess.run(
        [
            "powershell",
            "-NoProfile",
            "-Command",
            "Get-Process -Name 'PlushLiveWallpaper' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue",
        ],
        capture_output=True,
        creationflags=0x08000000,
    )
    time.sleep(0.4)

    set_status("Preparing installation folder...")
    set_progress(15)
    if INSTALL_DIR.exists():
        # Clean previous files while avoiding errors on locked cache files
        for child in list(INSTALL_DIR.iterdir()):
            try:
                if child.is_dir():
                    shutil.rmtree(child, ignore_errors=True)
                else:
                    child.unlink(missing_ok=True)
            except Exception:
                pass
    INSTALL_DIR.mkdir(parents=True, exist_ok=True)

    set_status("Extracting app runtime & 7 live 3D templates...")
    with zipfile.ZipFile(payload, "r") as zf:
        members = zf.infolist()
        total = max(1, len(members))
        for idx, info in enumerate(members, 1):
            zf.extract(info, INSTALL_DIR)
            if idx % 10 == 0 or idx == total:
                set_progress(15 + int((idx / total) * 68))

    app_exe = INSTALL_DIR / "PlushLiveWallpaper.exe"
    uninst_exe = INSTALL_DIR / "UninstallPlushWallpaper.exe"
    icon_path = INSTALL_DIR / "plush_icon.ico"

    set_status("Creating Start Menu & Desktop shortcuts...")
    set_progress(88)
    create_shortcut(
        START_MENU_DIR / f"{APP_DISPLAY_NAME}.lnk",
        app_exe,
        INSTALL_DIR,
        icon_path,
        "Interactive 3D Live Wallpapers for Windows 11",
    )
    desktop_dir = get_windows_desktop_dir()
    if desktop_dir.exists():
        create_shortcut(
            desktop_dir / f"{APP_DISPLAY_NAME}.lnk",
            app_exe,
            INSTALL_DIR,
            icon_path,
            "Interactive 3D Live Wallpapers for Windows 11",
        )

    set_status("Registering in Windows Settings -> Installed Apps...")
    set_progress(95)
    register_installed_app(INSTALL_DIR, icon_path, uninst_exe)

    set_status("Installed! Launching Plush Live Wallpaper...")
    set_progress(100)
    subprocess.Popen([str(app_exe)], cwd=str(INSTALL_DIR))
    return app_exe


def main() -> None:
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        pass

    root = tk.Tk()
    root.title("Plush Live Wallpaper — Setup")
    root.configure(bg="#0c0c10")
    root.resizable(False, False)

    w, h = 440, 210
    sw, sh = root.winfo_screenwidth(), root.winfo_screenheight()
    root.geometry(f"{w}x{h}+{(sw - w) // 2}+{(sh - h) // 2}")

    frame = tk.Frame(root, bg="#0c0c10", padx=26, pady=22)
    frame.pack(fill="both", expand=True)

    tk.Label(
        frame,
        text="Plush Live Wallpaper",
        bg="#0c0c10",
        fg="#f5f2ed",
        font=("Segoe UI", 16, "bold"),
        anchor="w",
    ).pack(fill="x")

    tk.Label(
        frame,
        text="Standalone Windows 11 Package (No Python or Node required)",
        bg="#0c0c10",
        fg="#9a98a3",
        font=("Segoe UI", 9.5),
        anchor="w",
    ).pack(fill="x", pady=(2, 16))

    status_var = tk.StringVar(value="Starting installation...")
    tk.Label(
        frame,
        textvariable=status_var,
        bg="#0c0c10",
        fg="#e2e0db",
        font=("Segoe UI", 10),
        anchor="w",
    ).pack(fill="x", pady=(0, 8))

    style = ttk.Style(root)
    style.theme_use("clam")
    style.configure(
        "Plush.Horizontal.TProgressbar",
        troughcolor="#1f1f27",
        background="#f3ede4",
        bordercolor="#1f1f27",
        lightcolor="#f3ede4",
        darkcolor="#f3ede4",
    )
    bar = ttk.Progressbar(
        frame,
        style="Plush.Horizontal.TProgressbar",
        orient="horizontal",
        mode="determinate",
        maximum=100,
    )
    bar.pack(fill="x", ipady=3)

    def set_status(msg: str) -> None:
        root.after(0, lambda: status_var.set(msg))

    def set_progress(val: int) -> None:
        root.after(0, lambda: bar.configure(value=val))

    def worker() -> None:
        try:
            do_install(set_status, set_progress)
            time.sleep(0.8)
            root.after(0, root.destroy)
        except Exception as exc:
            err = str(exc)
            def _fail() -> None:
                ctypes.windll.user32.MessageBoxW(
                    0,
                    f"Installation failed:\n{err}",
                    "Plush Live Wallpaper Setup",
                    0x10,
                )
                root.destroy()
            root.after(0, _fail)

    threading.Thread(target=worker, daemon=True).start()
    root.mainloop()


if __name__ == "__main__":
    main()
