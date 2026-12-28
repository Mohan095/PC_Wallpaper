r"""
Cleanly uninstalls Plush Live Wallpaper from Windows 11:
- Stops running instance if active
- Removes Windows startup entry & Installed Apps registration
- Removes Start Menu & Desktop shortcuts
- Removes %LOCALAPPDATA%\Programs\PlushLiveWallpaper
"""

from __future__ import annotations

import ctypes
import os
from pathlib import Path
import subprocess
import sys
import time
import winreg

def get_windows_desktop_dir() -> Path:
    buf = ctypes.create_unicode_buffer(260)
    if ctypes.windll.shell32.SHGetFolderPathW(0, 0x0010, 0, 0, buf) == 0 and buf.value:
        return Path(buf.value)
    return Path(os.environ.get("USERPROFILE", str(Path.home()))) / "Desktop"


LOCAL_APPDATA = Path(os.environ.get("LOCALAPPDATA", str(Path.home() / "AppData" / "Local")))
APPDATA = Path(os.environ.get("APPDATA", str(Path.home() / "AppData" / "Roaming")))
INSTALL_DIR = LOCAL_APPDATA / "Programs" / "PlushLiveWallpaper"
START_MENU_LNK = APPDATA / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Plush Live Wallpaper.lnk"
DESKTOP_LNK = get_windows_desktop_dir() / "Plush Live Wallpaper.lnk"

RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
UNINSTALL_KEY = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\PlushLiveWallpaper"


def delete_reg_value(root, subkey: str, name: str) -> None:
    try:
        with winreg.OpenKey(root, subkey, 0, winreg.KEY_SET_VALUE) as key:
            winreg.DeleteValue(key, name)
    except Exception:
        pass


def delete_reg_key(root, subkey: str) -> None:
    try:
        winreg.DeleteKey(root, subkey)
    except Exception:
        pass


def main() -> None:
    # Stop any running PlushLiveWallpaper.exe or wallpaper_app.py process cleanly.
    subprocess.run(
        [
            "powershell",
            "-NoProfile",
            "-Command",
            "Get-Process -Name 'PlushLiveWallpaper' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue; "
            "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*PlushLiveWallpaper*wallpaper_app.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
        ],
        capture_output=True,
        creationflags=0x08000000,
    )
    time.sleep(0.5)

    delete_reg_value(winreg.HKEY_CURRENT_USER, RUN_KEY, "PlushLiveWallpaper")
    delete_reg_key(winreg.HKEY_CURRENT_USER, UNINSTALL_KEY)

    for lnk in (START_MENU_LNK, DESKTOP_LNK):
        try:
            if lnk.exists():
                lnk.unlink()
        except Exception:
            pass

    # Defer folder cleanup slightly so this script exits before deleting its own directory.
    if INSTALL_DIR.exists():
        cmd = f'timeout /t 2 /nobreak >nul & rmdir /s /q "{INSTALL_DIR}"'
        subprocess.Popen(["cmd", "/c", cmd], creationflags=0x08000000)

    try:
        ctypes.windll.user32.MessageBoxW(
            0,
            "Plush Live Wallpaper has been uninstalled from your PC.",
            "Plush Live Wallpaper",
            0x40,
        )
    except Exception:
        pass


if __name__ == "__main__":
    main()
