"""
Plush Live Wallpaper — Windows 11 Desktop Wallpaper Application
Supports Windows 11 24H2 / 25H2 / 26H2 (Raised Desktop Progman layering)
as well as classic Windows 10 / 11 <= 23H2 (WorkerW), with live desktop
cursor fur-parting, battery-saver auto-pause, System Tray controls, and
a real-time Plush Studio customization window.
"""

from __future__ import annotations

import ctypes
from ctypes import wintypes
import http.server
import json
import mimetypes
import os
from pathlib import Path
import shutil
import socketserver
import subprocess
import sys
import threading
import time
import urllib.parse
import winreg

from PIL import Image, ImageDraw
import pystray
import webview

# ── Paths & constants ──────────────────────────────────────────────────────

IS_FROZEN = bool(getattr(sys, "frozen", False))
APP_DIR = (
    Path(getattr(sys, "_MEIPASS", Path(sys.executable).resolve().parent))
    if IS_FROZEN
    else Path(__file__).resolve().parent
)
DATA_DIR = (
    Path(os.environ.get("LOCALAPPDATA", str(Path.home() / "AppData" / "Local"))) / "PlushLiveWallpaperData"
    if IS_FROZEN
    else APP_DIR
)
DATA_DIR.mkdir(parents=True, exist_ok=True)
SETTINGS_PATH = DATA_DIR / "settings.json"
CACHE_DIR = DATA_DIR / ".webview_cache"
ICON_PATH = APP_DIR / "plush_icon.ico"

APP_NAME = "PlushLiveWallpaper"
WALLPAPER_TITLE = "PlushLiveWallpaperHost_3D"
STUDIO_TITLE = "Plush Wallpaper Studio"
MUTEX_NAME = "Local\\PlushLiveWallpaperSingleInstanceMutex_v1"

DEFAULT_BRAND_SRC = (
    "https://cdn.brandfetch.io/idGP0S1Jjj/theme/dark/symbol.svg?c=1dxbfHSJFAPEGdCLU4o5B"
)

TEMPLATE_URLS = {
    "plush": "/index.html?wallpaper=1",
    "sunset-meadow": "/templates/sunset-meadow.html?wallpaper=1",
    "rain-puddle": "/templates/rain-puddle.html?wallpaper=1",
    "meadow-sundown": "/templates/meadow-sundown.html?wallpaper=1",
    "angler-pond": "/templates/angler-pond.html?wallpaper=1",
    "terra-dusk": "/templates/terra-dusk.html?wallpaper=1",
    "portfolio-desk": "/templates/portfolio-desk.html?wallpaper=1",
    "cyber-samurai": "/templates/cyber-samurai.html?wallpaper=1",
    "lifelike-meadow": "/templates/lifelike-meadow.html?wallpaper=1",
    "moonlit-petals": "/templates/moonlit-petals.html?wallpaper=1",
    "clay-robot": "/templates/clay-robot.html?wallpaper=1",
}

TEMPLATE_STATE_KEYS = {
    "plush": "plush",
    "sunset-meadow": "sunsetMeadow",
    "rain-puddle": "rainPuddle",
    "meadow-sundown": "meadowSundown",
    "angler-pond": "anglerPond",
    "terra-dusk": "terraDusk",
    "portfolio-desk": "portfolioDesk",
    "cyber-samurai": "cyberSamurai",
    "lifelike-meadow": "lifelikeMeadow",
    "moonlit-petals": "moonlitPetals",
    "clay-robot": "clayRobot",
}

DEFAULT_STATE = {
    "activeTemplate": "plush",
    "screenStyle": "monitor",
    "paused": False,
    "cursorTracking": True,
    "autoPause": True,
    "spanMonitors": False,
    "customImagePath": "",
    "portfolioAvatarPath": "",
    "portfolioBadgePath": "",
    "samuraiImagePath": "",
    "plush": {
        "coverage": "full",
        "preset": "brand",
        "src": DEFAULT_BRAND_SRC,
        "background": "#000000",
        "furColor": "#F3EDE4",
        "scale": 115,
        "radius": 0,
        "puff": 5,
        "breeze": 2,
        "art": {"fit": "contain", "size": 72, "offsetY": 0},
        "fur": {"density": 5, "length": 6, "lift": 5, "frizz": 6, "flow": "art"},
        "pl": {"x": 0, "y": 0, "angle": 0, "tilt": 0},
        "en": {"animate": True, "delay": 0.1, "duration": 1.6},
        "rs": {"reach": 5, "strength": 6, "parallax": 4},
    },
    "sunsetMeadow": {
        "cloudDirection": "right",
        "cloudSpeed": 3,
        "flowers": 3.7,
        "grass": 5,
        "horizon": 50,
        "seed": 7,
        "voxelSize": 10,
        "depthBlur": 4.9,
        "haze": 5,
        "hover": 10,
        "wind": 10,
        "speed": 10,
        "sky": {"top": "#E2A8AE", "horizon": "#F8A68E", "glow": "#FFCB8C"},
        "day": {"cycle": False, "time": 18, "length": 90},
    },
    "rainPuddle": {
        "background": "#000000",
        "baseColor": "#03661A",
        "accentColor": "#FFFFFF",
        "rain": 100,
        "speed": 100,
        "tilt": 25,
        "puddles": {"coverage": 62, "scale": 170, "reflection": 150},
        "drops": {"ripples": 100, "streaks": 70},
        "cursor": {"reach": 54, "ripple": 100, "glow": 60},
    },
    "meadowSundown": {
        "season": "summer",
        "weather": {"kind": "clear", "rain": 100, "snow": 100, "leafFall": 100},
        "grass": {"height": 100, "density": 100},
        "vehicle": {"show": True, "type": "van", "body": "#7fbad0", "carPaint": "#c4573a", "bikePaint": "#a8322b", "lights": "auto", "headColor": "#fff0d7"},
        "sky": {"exposure": 100, "haze": 100, "stars": 100},
        "interaction": {"brush": 5, "spring": 5, "gusts": True},
        "day": {"progress": 1.0, "cycle": False, "length": 90},
        "wind": {"strength": 5, "direction": 51.5},
    },
    "anglerPond": {
        "koi": 9,
        "koiSpeed": 0.53,
        "background": "#7fb9ab",
        "dock": True,
        "angler": True,
        "fishing": True,
        "biteAfter": 20,
        "lilyPads": True,
        "leaves": True,
        "water": {"ripples": 1, "glints": 1, "crests": 1, "shimmer": 1, "drips": True, "dripEvery": 5, "kisses": True, "tint": "#ffffff", "crestColor": "#f7fdfc", "sunColor": "#fffcf3"},
        "shadows": {"strength": 1, "softness": 2.4, "color": "#83a9bc"},
        "colors": {"brightness": 1, "warmth": 0, "saturation": 1},
        "touch": {"follow": True, "wake": 1, "splash": True, "strength": 1, "push": 1, "shy": 1},
    },
    "terraDusk": {
        "background": "#02040A",
        "stars": 5,
        "size": 620,
        "drag": True,
        "hover": 6.8,
        "sun": "cursor",
        "sunAngle": 181,
        "daylight": 87,
        "speed": 9.4,
        "map": "",
        "look": {"clouds": 5, "lights": 5, "atmosphere": "#4F9BFF"},
    },
    "portfolioDesk": {
        "theme": "dark",
        "background": "#000000",
        "name": "Mohan",
        "role": "3D Creative Developer & UI Designer",
        "bio": "Crafting real-time WebGL shaders, interactive 3D wallpapers, and tactile desktop & mobile experiences.",
        "location": "India",
        "badgeId": "ID · 0421",
        "status": "online",
        "avatarImage": "",
        "badgeImage": "",
        "strapColor": "#28C840",
        "cardColor": "#0E0E0E",
        "accentColor": "#0A0A0A",
        "bookSpeed": 50,
        "autoFlip": True,
        "lanyardGravity": 50,
        "lanyardDamping": 50,
        "lanyardSpeed": 50,
    },
    "cyberSamurai": {
        "bgMode": "pulse",
        "brightness": 100,
        "glow": 110,
        "fog": 85,
        "accentColor": "#18F28C",
        "codeLang": "py",
        "devName": "Mohan",
        "userRole": "3D Creative Developer",
        "userSkill": "WebGL, Java & SQL",
        "userGoal": "Practice makes perfect",
        "sideText": "",
        "characterImage": "",
        "typingSpeed": 6,
        "loopTyping": True,
        "charEffect": 7,
        "parallax": 6,
        "particles": 7,
    },
    "lifelikeMeadow": {
        "palette": {"sky": "day", "grass": "spring", "flowers": "blush"},
        "meadow": {"grass": 7, "flowers": 6, "trees": 6, "butterflies": 5},
        "look": {"focus": 5, "glow": 4, "rays": 4, "grain": 3, "vignette": 3},
        "scale": 100,
        "grow": True,
        "pointer": {"brush": 5, "spring": 5, "swarm": True},
        "wind": 5,
    },
    "moonlitPetals": {
        "background": "#000000",
        "blossomColor": "#D3565D",
        "speed": 34,
        "petals": 300,
        "wind": 62,
        "scale": 64,
        "direction": "left",
        "glow": 50,
        "hover": 50,
    },
    "clayRobot": {
        "background": {"top": "#909EA9", "bottom": "#CCD0D3", "shadow": "#2E4D6A", "shadowDepth": 100},
        "colors": {"clay": "#FFC2A1", "visor": "#2E3747", "eyes": "#C4F7EC"},
        "scale": 100,
        "walk": True,
        "walkSpeed": 5,
        "wave": True,
        "blink": True,
        "glance": 5,
        "response": {"track": "page", "headTurn": 7, "eyeTravel": 6, "followSpeed": 6, "hop": 6},
    },
}

# ── Win32 API setup (64-bit safe) ──────────────────────────────────────────

user32 = ctypes.windll.user32
kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
dwmapi = ctypes.windll.dwmapi

kernel32.CreateMutexW.argtypes = [ctypes.c_void_p, wintypes.BOOL, wintypes.LPCWSTR]
kernel32.CreateMutexW.restype = wintypes.HANDLE

LONG_PTR = ctypes.c_ssize_t
ULONG_PTR = ctypes.c_size_t

GWL_STYLE = -16
GWL_EXSTYLE = -20

WS_CHILD = 0x40000000
WS_VISIBLE = 0x10000000
WS_CLIPSIBLINGS = 0x04000000
WS_CLIPCHILDREN = 0x02000000
WS_POPUP = 0x80000000
WS_CAPTION = 0x00C00000
WS_BORDER = 0x00800000
WS_DLGFRAME = 0x00400000
WS_SYSMENU = 0x00080000
WS_THICKFRAME = 0x00040000
WS_MINIMIZEBOX = 0x00020000
WS_MAXIMIZEBOX = 0x00010000

WS_EX_DLGMODALFRAME = 0x00000001
WS_EX_TOOLWINDOW = 0x00000080
WS_EX_WINDOWEDGE = 0x00000100
WS_EX_CLIENTEDGE = 0x00000200
WS_EX_APPWINDOW = 0x00040000
WS_EX_LAYERED = 0x00080000
WS_EX_NOREDIRECTIONBITMAP = 0x00200000
WS_EX_NOACTIVATE = 0x08000000

LWA_ALPHA = 0x00000002
SMTO_NORMAL = 0x0000

SWP_NOSIZE = 0x0001
SWP_NOMOVE = 0x0002
SWP_NOZORDER = 0x0004
SWP_NOACTIVATE = 0x0010
SWP_FRAMECHANGED = 0x0020
SWP_SHOWWINDOW = 0x0040

SW_HIDE = 0
SW_SHOWNOACTIVATE = 4

SM_CXSCREEN = 0
SM_CYSCREEN = 1
SM_XVIRTUALSCREEN = 76
SM_YVIRTUALSCREEN = 77
SM_CXVIRTUALSCREEN = 78
SM_CYVIRTUALSCREEN = 79

SPI_GETDESKWALLPAPER = 0x0073
SPI_SETDESKWALLPAPER = 0x0014
SPIF_SENDCHANGE = 0x0002

RDW_INVALIDATE = 0x0001
RDW_ERASE = 0x0004
RDW_ALLCHILDREN = 0x0080
RDW_UPDATENOW = 0x0100

DWMWA_CLOAKED = 14
DWMWA_USE_IMMERSIVE_DARK_MODE = 20

WM_SETICON = 0x0080
ICON_SMALL = 0
ICON_BIG = 1
GCLP_HICON = -14
GCLP_HICONSM = -34
IMAGE_ICON = 1
LR_LOADFROMFILE = 0x0010

user32.FindWindowW.argtypes = [wintypes.LPCWSTR, wintypes.LPCWSTR]
user32.FindWindowW.restype = wintypes.HWND

user32.FindWindowExW.argtypes = [wintypes.HWND, wintypes.HWND, wintypes.LPCWSTR, wintypes.LPCWSTR]
user32.FindWindowExW.restype = wintypes.HWND

user32.SetParent.argtypes = [wintypes.HWND, wintypes.HWND]
user32.SetParent.restype = wintypes.HWND

user32.GetWindowLongPtrW.argtypes = [wintypes.HWND, ctypes.c_int]
user32.GetWindowLongPtrW.restype = LONG_PTR

user32.SetWindowLongPtrW.argtypes = [wintypes.HWND, ctypes.c_int, LONG_PTR]
user32.SetWindowLongPtrW.restype = LONG_PTR

user32.SetLayeredWindowAttributes.argtypes = [wintypes.HWND, wintypes.COLORREF, ctypes.c_ubyte, wintypes.DWORD]
user32.SetLayeredWindowAttributes.restype = wintypes.BOOL

user32.SetWindowPos.argtypes = [
    wintypes.HWND, wintypes.HWND, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, wintypes.UINT
]
user32.SetWindowPos.restype = wintypes.BOOL

user32.SendMessageTimeoutW.argtypes = [
    wintypes.HWND, wintypes.UINT, ULONG_PTR, LONG_PTR, wintypes.UINT, wintypes.UINT, ctypes.POINTER(ULONG_PTR)
]
user32.SendMessageTimeoutW.restype = LONG_PTR

user32.SendMessageW.argtypes = [wintypes.HWND, wintypes.UINT, ULONG_PTR, LONG_PTR]
user32.SendMessageW.restype = LONG_PTR

user32.SetClassLongPtrW.argtypes = [wintypes.HWND, ctypes.c_int, LONG_PTR]
user32.SetClassLongPtrW.restype = LONG_PTR

user32.LoadImageW.argtypes = [wintypes.HINSTANCE, wintypes.LPCWSTR, wintypes.UINT, ctypes.c_int, ctypes.c_int, wintypes.UINT]
user32.LoadImageW.restype = wintypes.HANDLE

user32.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
user32.ShowWindow.restype = wintypes.BOOL

user32.UpdateWindow.argtypes = [wintypes.HWND]
user32.UpdateWindow.restype = wintypes.BOOL

user32.RedrawWindow.argtypes = [wintypes.HWND, ctypes.c_void_p, ctypes.c_void_p, wintypes.UINT]
user32.RedrawWindow.restype = wintypes.BOOL

user32.ScreenToClient.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.POINT)]
user32.ScreenToClient.restype = wintypes.BOOL

user32.GetCursorPos.argtypes = [ctypes.POINTER(wintypes.POINT)]
user32.GetCursorPos.restype = wintypes.BOOL

user32.GetForegroundWindow.argtypes = []
user32.GetForegroundWindow.restype = wintypes.HWND

user32.IsWindowVisible.argtypes = [wintypes.HWND]
user32.IsWindowVisible.restype = wintypes.BOOL

user32.IsWindow.argtypes = [wintypes.HWND]
user32.IsWindow.restype = wintypes.BOOL

user32.GetParent.argtypes = [wintypes.HWND]
user32.GetParent.restype = wintypes.HWND

user32.IsZoomed.argtypes = [wintypes.HWND]
user32.IsZoomed.restype = wintypes.BOOL

user32.GetWindowRect.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.RECT)]
user32.GetWindowRect.restype = wintypes.BOOL

user32.GetClassNameW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
user32.GetClassNameW.restype = ctypes.c_int

user32.SystemParametersInfoW.argtypes = [wintypes.UINT, wintypes.UINT, ctypes.c_void_p, wintypes.UINT]
user32.SystemParametersInfoW.restype = wintypes.BOOL

dwmapi.DwmGetWindowAttribute.argtypes = [wintypes.HWND, wintypes.DWORD, ctypes.c_void_p, wintypes.DWORD]
dwmapi.DwmGetWindowAttribute.restype = ctypes.c_long

dwmapi.DwmSetWindowAttribute.argtypes = [wintypes.HWND, wintypes.DWORD, ctypes.c_void_p, wintypes.DWORD]
dwmapi.DwmSetWindowAttribute.restype = ctypes.c_long

ENUM_WINDOWS_PROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
user32.EnumWindows.argtypes = [ENUM_WINDOWS_PROC, wintypes.LPARAM]
user32.EnumWindows.restype = wintypes.BOOL


def enable_dpi_awareness() -> None:
    try:
        # DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4
        user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    except Exception:
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(2)
        except Exception:
            try:
                user32.SetProcessDPIAware()
            except Exception:
                pass


def get_window_class(hwnd: int) -> str:
    if not hwnd:
        return ""
    buf = ctypes.create_unicode_buffer(256)
    user32.GetClassNameW(hwnd, buf, 256)
    return buf.value


def get_monitor_rect(span_monitors: bool) -> tuple[int, int, int, int]:
    if span_monitors:
        x = user32.GetSystemMetrics(SM_XVIRTUALSCREEN)
        y = user32.GetSystemMetrics(SM_YVIRTUALSCREEN)
        w = user32.GetSystemMetrics(SM_CXVIRTUALSCREEN)
        h = user32.GetSystemMetrics(SM_CYVIRTUALSCREEN)
        return (x, y, max(1, w), max(1, h))
    w = user32.GetSystemMetrics(SM_CXSCREEN)
    h = user32.GetSystemMetrics(SM_CYSCREEN)
    return (0, 0, max(1, w), max(1, h))


def get_auto_studio_rect() -> tuple[int, int, int, int]:
    """Compute an ideal Studio window size & centered position automatically for the user's device screen."""
    work = wintypes.RECT()
    SPI_GETWORKAREA = 0x0030
    if user32.SystemParametersInfoW(SPI_GETWORKAREA, 0, ctypes.byref(work), 0):
        wx, wy = work.left, work.top
        ww, wh = max(360, work.right - work.left), max(520, work.bottom - work.top)
    else:
        wx, wy = 0, 0
        ww = max(360, user32.GetSystemMetrics(SM_CXSCREEN))
        wh = max(520, user32.GetSystemMetrics(SM_CYSCREEN) - 48)

    # Convert physical pixels to logical DIPs so pywebview's DPI-scaled window fits cleanly on 100%-200% displays
    dpi = 96
    try:
        dpi = int(user32.GetDpiForSystem() or 96)
    except Exception:
        dpi = 96
    scale = max(1.0, dpi / 96.0)
    lw = ww / scale
    lh = wh / scale

    if lw >= 1650:  # Large PC / 4K / Ultrawide monitor
        w = int(min(1240, lw * 0.72))
        h = int(min(820, lh * 0.84))
    elif lw >= 1100:  # Standard Laptop (13"-16")
        w = int(min(1020, lw * 0.84))
        h = int(min(740, lh * 0.86))
    elif lw >= 700:  # Windows Tablet / compact screen
        w = int(min(780, lw * 0.92))
        h = int(min(760, lh * 0.90))
    else:  # Narrow / portrait screen
        w = int(max(360, lw - 24))
        h = int(min(740, lh - 32))

    x = int(wx + max(0, (ww - w * scale) * 0.5))
    y = int(wy + max(0, (wh - h * scale) * 0.5))
    return (x, y, max(360, w), max(500, h))


def get_current_windows_wallpaper() -> str:
    buf = ctypes.create_unicode_buffer(520)
    if user32.SystemParametersInfoW(SPI_GETDESKWALLPAPER, 520, buf, 0):
        return buf.value
    return ""


def set_dark_titlebar(hwnd: int) -> None:
    if not hwnd:
        return
    try:
        val = ctypes.c_int(1)
        dwmapi.DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, ctypes.byref(val), ctypes.sizeof(val))
    except Exception:
        pass


_STUDIO_BIG_HICON = 0
_STUDIO_SMALL_HICON = 0
APP_USER_MODEL_ID = "PlushStudio.LiveWallpaper.v3"


def _set_window_shell_properties(hwnd: int) -> None:
    """Bind AUMID + custom .ico RelaunchIconResource directly to the HWND's IPropertyStore
    so Windows 11 Taskbar ALWAYS displays our custom Plush Logo instead of python.exe's icon."""
    if not hwnd or not ICON_PATH.exists():
        return
    try:
        class GUID(ctypes.Structure):
            _fields_ = [
                ("Data1", wintypes.DWORD),
                ("Data2", wintypes.WORD),
                ("Data3", wintypes.WORD),
                ("Data4", ctypes.c_ubyte * 8),
            ]

        class PROPERTYKEY(ctypes.Structure):
            _fields_ = [("fmtid", GUID), ("pid", wintypes.DWORD)]

        class PROPVARIANT(ctypes.Structure):
            _fields_ = [
                ("vt", wintypes.WORD),
                ("wReserved1", wintypes.WORD),
                ("wReserved2", wintypes.WORD),
                ("wReserved3", wintypes.WORD),
                ("pwszVal", wintypes.LPWSTR),
                ("pad", ctypes.c_void_p),
            ]

        IID_IPropertyStore = GUID(
            0x886D8EEB, 0x8CF2, 0x4446, (ctypes.c_ubyte * 8)(0x8D, 0x02, 0xCD, 0xBA, 0x1D, 0xBD, 0xCF, 0x99)
        )
        AUMID_FMTID = GUID(
            0x9F4C2855, 0x9F79, 0x4B39, (ctypes.c_ubyte * 8)(0xA8, 0xD0, 0xE1, 0xD4, 0x2D, 0xE1, 0xD5, 0xF3)
        )
        PKEY_ID = PROPERTYKEY(AUMID_FMTID, 5)
        PKEY_ICON = PROPERTYKEY(AUMID_FMTID, 3)
        PKEY_NAME = PROPERTYKEY(AUMID_FMTID, 4)

        shell32 = ctypes.windll.shell32
        shell32.SHGetPropertyStoreForWindow.argtypes = [
            wintypes.HWND, ctypes.POINTER(GUID), ctypes.POINTER(ctypes.c_void_p)
        ]
        shell32.SHGetPropertyStoreForWindow.restype = ctypes.c_long

        pstore = ctypes.c_void_p()
        hr = shell32.SHGetPropertyStoreForWindow(hwnd, ctypes.byref(IID_IPropertyStore), ctypes.byref(pstore))
        if hr != 0 or not pstore.value:
            return

        # IPropertyStore vtable: 0 QueryInterface, 1 AddRef, 2 Release, 6 SetValue, 7 Commit
        vtbl = ctypes.cast(ctypes.cast(pstore, ctypes.POINTER(ctypes.c_void_p)).contents, ctypes.POINTER(ctypes.c_void_p))
        Release = ctypes.WINFUNCTYPE(ctypes.c_ulong, ctypes.c_void_p)(vtbl[2])
        SetValue = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, ctypes.POINTER(PROPERTYKEY), ctypes.POINTER(PROPVARIANT))(vtbl[6])
        Commit = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p)(vtbl[7])

        VT_LPWSTR = 31
        icon_res = f"{sys.executable},0" if IS_FROZEN else f"{ICON_PATH},0"
        for key, text in (
            (PKEY_ID, APP_USER_MODEL_ID),
            (PKEY_ICON, icon_res),
            (PKEY_NAME, "Plush Live Wallpaper"),
        ):
            pv = PROPVARIANT()
            pv.vt = VT_LPWSTR
            pv.pwszVal = text
            SetValue(pstore, ctypes.byref(key), ctypes.byref(pv))
        Commit(pstore)
        Release(pstore)
    except Exception:
        pass


def style_studio_window(hwnd: int, win: webview.Window | None = None) -> None:
    """Apply dark titlebar and enforce our custom Plush app logo on both Titlebar and Windows 11 Taskbar."""
    global _STUDIO_BIG_HICON, _STUDIO_SMALL_HICON
    if not hwnd:
        return
    set_dark_titlebar(hwnd)

    # Set WinForms Form.Icon directly to our custom app logo (.ico) so Taskbar & Titlebar never show Python logo
    if win is not None and ICON_PATH.exists():
        try:
            native = getattr(win, "native", None)
            if native is not None:
                def _apply_winforms_icon():
                    try:
                        from System.Drawing import Icon as NetIcon
                        native.ShowIcon = True
                        native.Icon = NetIcon(str(ICON_PATH))
                    except Exception:
                        pass
                if getattr(native, "InvokeRequired", False):
                    from System import Action
                    native.BeginInvoke(Action(_apply_winforms_icon))
                else:
                    _apply_winforms_icon()
        except Exception:
            pass

    # Apply multi-size Win32 icons (both ICON_BIG and ICON_SMALL + window class icons)
    try:
        ex = user32.GetWindowLongPtrW(hwnd, GWL_EXSTYLE)
        if ex & WS_EX_DLGMODALFRAME:
            user32.SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex & ~WS_EX_DLGMODALFRAME)

        if ICON_PATH.exists():
            if not _STUDIO_BIG_HICON:
                _STUDIO_BIG_HICON = int(
                    user32.LoadImageW(None, str(ICON_PATH), IMAGE_ICON, 48, 48, LR_LOADFROMFILE) or 0
                )
            if not _STUDIO_SMALL_HICON:
                _STUDIO_SMALL_HICON = int(
                    user32.LoadImageW(None, str(ICON_PATH), IMAGE_ICON, 16, 16, LR_LOADFROMFILE) or 0
                )
            if _STUDIO_BIG_HICON:
                user32.SendMessageW(hwnd, WM_SETICON, ICON_BIG, _STUDIO_BIG_HICON)
                user32.SetClassLongPtrW(hwnd, GCLP_HICON, _STUDIO_BIG_HICON)
            if _STUDIO_SMALL_HICON:
                user32.SendMessageW(hwnd, WM_SETICON, ICON_SMALL, _STUDIO_SMALL_HICON)
                user32.SetClassLongPtrW(hwnd, GCLP_HICONSM, _STUDIO_SMALL_HICON)

        _set_window_shell_properties(hwnd)

        user32.SetWindowPos(
            hwnd,
            None,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        )
    except Exception:
        pass


def get_hwnd_from_webview(win: webview.Window, fallback_title: str) -> int:
    try:
        native = getattr(win, "native", None)
        if native is not None:
            handle = getattr(native, "Handle", None)
            if handle is not None:
                val = int(handle.ToInt64())
                if val:
                    return val
    except Exception:
        pass
    return int(user32.FindWindowW(None, fallback_title) or 0)


class Win32DesktopHost:
    """Embeds a WebView2 window behind Windows 11/10 desktop icons."""

    def __init__(self) -> None:
        self.hwnd: int = 0
        self.parent_hwnd: int = 0
        self.defview_hwnd: int = 0
        self.mode_label: str = "Windows 11 Desktop Engine"
        self.screen_rect: tuple[int, int, int, int] = get_monitor_rect(False)
        self.original_wallpaper: str = get_current_windows_wallpaper()

    def wait_for_desktop_ready(self, timeout: float = 15.0) -> None:
        """Wait for Windows Explorer (Progman + SHELLDLL_DefView) to finish initializing after boot."""
        deadline = time.time() + max(0.5, timeout)
        while time.time() < deadline:
            progman = int(user32.FindWindowW("Progman", None) or 0)
            if progman:
                defview = int(user32.FindWindowExW(progman, 0, "SHELLDLL_DefView", None) or 0)
                if defview:
                    return
                # Also check WorkerW hosts (Windows 10 / 11 23H2)
                found_dv = False

                def _cb(top_hwnd: int, _lp: int) -> bool:
                    nonlocal found_dv
                    if user32.FindWindowExW(top_hwnd, 0, "SHELLDLL_DefView", None):
                        found_dv = True
                        return False
                    return True

                user32.EnumWindows(ENUM_WINDOWS_PROC(_cb), 0)
                if found_dv:
                    return
            time.sleep(0.35)

    def ensure_attached(self, span_monitors: bool = False) -> None:
        """Re-attach automatically if Explorer restarted or desktop layering reset after boot/sleep."""
        if not self.hwnd:
            return
        parent_ok = bool(self.parent_hwnd and user32.IsWindow(self.parent_hwnd))
        cur_parent = int(user32.GetParent(self.hwnd) or 0)
        visible = bool(user32.IsWindowVisible(self.hwnd))
        if not parent_ok or cur_parent != self.parent_hwnd or not visible:
            self.attach(self.hwnd, span_monitors)

    def attach(self, hwnd: int, span_monitors: bool = False) -> str:
        self.hwnd = hwnd
        if not hwnd:
            return "Window handle unavailable"

        progman = int(user32.FindWindowW("Progman", None) or 0)
        if not progman:
            return "Progman not found"

        # Trigger Windows to initialize / raise the desktop WorkerW layer.
        result = ULONG_PTR(0)
        user32.SendMessageTimeoutW(progman, 0x052C, 0xD, 0x1, SMTO_NORMAL, 1000, ctypes.byref(result))
        time.sleep(0.08)

        defview_in_progman = int(user32.FindWindowExW(progman, 0, "SHELLDLL_DefView", None) or 0)
        workerw_in_progman = int(user32.FindWindowExW(progman, 0, "WorkerW", None) or 0)
        progman_ex = int(user32.GetWindowLongPtrW(progman, GWL_EXSTYLE))
        is_raised_24h2 = bool(defview_in_progman) and (
            bool(workerw_in_progman) or bool(progman_ex & WS_EX_NOREDIRECTIONBITMAP)
        )

        sx, sy, sw, sh = get_monitor_rect(span_monitors)
        self.screen_rect = (sx, sy, sw, sh)

        # Strip window frame & configure as non-activating desktop child window.
        style = int(user32.GetWindowLongPtrW(hwnd, GWL_STYLE))
        style &= ~(
            WS_CAPTION | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX
            | WS_SYSMENU | WS_BORDER | WS_DLGFRAME | WS_POPUP
        )
        style |= WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS | WS_CLIPCHILDREN
        user32.SetWindowLongPtrW(hwnd, GWL_STYLE, style)

        exstyle = int(user32.GetWindowLongPtrW(hwnd, GWL_EXSTYLE))
        exstyle &= ~(WS_EX_APPWINDOW | WS_EX_WINDOWEDGE | WS_EX_CLIENTEDGE | WS_EX_DLGMODALFRAME)
        exstyle |= WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE

        if is_raised_24h2:
            # Windows 11 24H2 / 25H2 / 26H2 Raised Desktop:
            # Must use WS_EX_LAYERED child under Progman, placed strictly below SHELLDLL_DefView.
            exstyle |= WS_EX_LAYERED
            user32.SetWindowLongPtrW(hwnd, GWL_EXSTYLE, exstyle)
            user32.SetLayeredWindowAttributes(hwnd, 0, 255, LWA_ALPHA)

            user32.SetParent(hwnd, progman)
            pt = wintypes.POINT(sx, sy)
            user32.ScreenToClient(progman, ctypes.byref(pt))

            user32.SetWindowPos(
                hwnd,
                defview_in_progman,
                pt.x,
                pt.y,
                sw,
                sh,
                SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_FRAMECHANGED,
            )
            user32.ShowWindow(hwnd, SW_SHOWNOACTIVATE)
            user32.UpdateWindow(hwnd)

            self.parent_hwnd = progman
            self.defview_hwnd = defview_in_progman
            self.mode_label = "Win 11 Raised Desktop (24H2+)"
            return self.mode_label

        # Classic Windows 10 / Windows 11 <= 23H2 path: attach to sibling WorkerW.
        user32.SetWindowLongPtrW(hwnd, GWL_EXSTYLE, exstyle)
        workerw = 0

        def enum_cb(top_hwnd: int, _lparam: int) -> bool:
            nonlocal workerw
            if user32.FindWindowExW(top_hwnd, 0, "SHELLDLL_DefView", None):
                found = int(user32.FindWindowExW(0, top_hwnd, "WorkerW", None) or 0)
                if found:
                    workerw = found
                    return False
            return True

        user32.EnumWindows(ENUM_WINDOWS_PROC(enum_cb), 0)
        target_parent = workerw or progman

        user32.SetParent(hwnd, target_parent)
        pt = wintypes.POINT(sx, sy)
        user32.ScreenToClient(target_parent, ctypes.byref(pt))

        user32.SetWindowPos(
            hwnd,
            0,
            pt.x,
            pt.y,
            sw,
            sh,
            SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_FRAMECHANGED,
        )
        user32.ShowWindow(hwnd, SW_SHOWNOACTIVATE)
        user32.UpdateWindow(hwnd)

        self.parent_hwnd = target_parent
        self.defview_hwnd = 0
        self.mode_label = "Windows Desktop (WorkerW)"
        return self.mode_label

    def update_bounds(self, span_monitors: bool) -> None:
        if not self.hwnd or not self.parent_hwnd:
            return
        sx, sy, sw, sh = get_monitor_rect(span_monitors)
        if (sx, sy, sw, sh) == self.screen_rect:
            return
        self.screen_rect = (sx, sy, sw, sh)
        pt = wintypes.POINT(sx, sy)
        user32.ScreenToClient(self.parent_hwnd, ctypes.byref(pt))
        insert_after = self.defview_hwnd if self.defview_hwnd else 0
        flags = SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_FRAMECHANGED
        if not self.defview_hwnd:
            flags |= SWP_NOZORDER
        user32.SetWindowPos(self.hwnd, insert_after, pt.x, pt.y, sw, sh, flags)

    def detach_and_restore(self) -> None:
        if self.hwnd:
            try:
                user32.ShowWindow(self.hwnd, SW_HIDE)
                user32.SetParent(self.hwnd, 0)
            except Exception:
                pass
        if self.parent_hwnd:
            try:
                user32.RedrawWindow(
                    self.parent_hwnd,
                    None,
                    None,
                    RDW_INVALIDATE | RDW_ERASE | RDW_ALLCHILDREN | RDW_UPDATENOW,
                )
            except Exception:
                pass
        if self.original_wallpaper and os.path.exists(self.original_wallpaper):
            try:
                user32.SystemParametersInfoW(
                    SPI_SETDESKWALLPAPER, 0, self.original_wallpaper, SPIF_SENDCHANGE
                )
            except Exception:
                pass


def is_desktop_occluded(ignore_hwnds: set[int], monitor_rect: tuple[int, int, int, int]) -> bool:
    """Returns True when another visible, non-cloaked app covers the desktop."""
    fg = int(user32.GetForegroundWindow() or 0)
    if not fg or fg in ignore_hwnds:
        return False
    cls = get_window_class(fg)
    if cls in ("Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd", "NotifyIconOverflowWindow"):
        return False
    if not user32.IsWindowVisible(fg):
        return False
    cloaked = ctypes.c_int(0)
    if dwmapi.DwmGetWindowAttribute(fg, DWMWA_CLOAKED, ctypes.byref(cloaked), ctypes.sizeof(cloaked)) == 0:
        if cloaked.value != 0:
            return False
    if user32.IsZoomed(fg):
        return True
    rect = wintypes.RECT()
    if user32.GetWindowRect(fg, ctypes.byref(rect)):
        mx, my, mw, mh = monitor_rect
        w = max(0, min(rect.right, mx + mw) - max(rect.left, mx))
        h = max(0, min(rect.bottom, my + mh) - max(rect.top, my))
        if mw > 0 and mh > 0 and (w * h) >= 0.92 * (mw * mh):
            return True
    return False


# ── Startup Registry helpers ───────────────────────────────────────────────

RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"


def get_startup_enabled() -> bool:
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_READ) as key:
            winreg.QueryValueEx(key, APP_NAME)
            return True
    except FileNotFoundError:
        return False
    except Exception:
        return False


def set_startup_enabled(enable: bool) -> bool:
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as key:
            if enable:
                if IS_FROZEN:
                    cmd = f'"{sys.executable}" --minimized'
                else:
                    pythonw = Path(sys.executable).with_name("pythonw.exe")
                    exe = str(pythonw if pythonw.exists() else Path(sys.executable))
                    cmd = f'"{exe}" "{APP_DIR / "wallpaper_app.py"}" --minimized'
                winreg.SetValueEx(key, APP_NAME, 0, winreg.REG_SZ, cmd)
            else:
                try:
                    winreg.DeleteValue(key, APP_NAME)
                except FileNotFoundError:
                    pass
        return get_startup_enabled()
    except Exception:
        return get_startup_enabled()


# ── Local asset HTTP server (serves d:\3D + local custom image) ────────────

class LocalAssetServer:
    def __init__(self, directory: Path) -> None:
        self.directory = directory
        self.custom_image_path: str = ""
        self.custom_image_rev: int = 0
        self.slot_images: dict[str, str] = {}
        self.httpd: socketserver.TCPServer | None = None
        self.port: int = 0
        self._thread: threading.Thread | None = None

    def set_custom_image(self, file_path: str) -> str:
        self.custom_image_path = file_path
        self.custom_image_rev += 1
        return f"http://127.0.0.1:{self.port}/__custom_image?v={self.custom_image_rev}"

    def set_slot_image(self, slot: str, file_path: str) -> str:
        self.slot_images[slot] = file_path
        self.custom_image_rev += 1
        return f"http://127.0.0.1:{self.port}/__slot_image?slot={urllib.parse.quote(slot)}&v={self.custom_image_rev}"

    def start(self) -> int:
        server_ref = self

        class Handler(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=str(server_ref.directory), **kwargs)

            def log_message(self, format: str, *args) -> None:
                return

            def do_GET(self) -> None:
                parsed = urllib.parse.urlparse(self.path)
                if parsed.path in ("/__custom_image", "/__slot_image"):
                    if parsed.path == "/__custom_image":
                        path = server_ref.custom_image_path
                    else:
                        qs = urllib.parse.parse_qs(parsed.query)
                        slot = (qs.get("slot") or [""])[0]
                        path = server_ref.slot_images.get(slot, "")
                    if path and os.path.isfile(path):
                        ctype, _ = mimetypes.guess_type(path)
                        ctype = ctype or "application/octet-stream"
                        try:
                            data = Path(path).read_bytes()
                            self.send_response(200)
                            self.send_header("Content-Type", ctype)
                            self.send_header("Content-Length", str(len(data)))
                            self.send_header("Cache-Control", "no-store")
                            self.send_header("Access-Control-Allow-Origin", "*")
                            self.end_headers()
                            self.wfile.write(data)
                            return
                        except Exception:
                            pass
                    self.send_error(404)
                    return
                super().do_GET()

        class ReusableTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
            allow_reuse_address = True
            daemon_threads = True

        self.httpd = ReusableTCPServer(("127.0.0.1", 0), Handler)
        self.port = self.httpd.server_address[1]
        self._thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self._thread.start()
        return self.port

    def stop(self) -> None:
        if self.httpd:
            try:
                self.httpd.shutdown()
                self.httpd.server_close()
            except Exception:
                pass


# ── Tray icon generator ────────────────────────────────────────────────────

def create_tray_image() -> Image.Image:
    logo_png = APP_DIR / "assets" / "app_logo.png"
    if logo_png.exists():
        try:
            img = Image.open(logo_png).convert("RGBA").resize((64, 64), Image.Resampling.LANCZOS)
            return img
        except Exception:
            pass
    if ICON_PATH.exists():
        try:
            return Image.open(ICON_PATH).convert("RGBA").resize((64, 64), Image.Resampling.LANCZOS)
        except Exception:
            pass
    size = 64
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((4, 4, size - 4, size - 4), radius=16, fill=(14, 16, 22, 255), outline=(90, 220, 255, 255), width=3)
    draw.ellipse((18, 18, size - 18, size - 18), fill=(40, 200, 140, 255))
    return img


# ── Persistent settings helpers ────────────────────────────────────────────

def deep_merge(target: dict, patch: dict) -> dict:
    for k, v in patch.items():
        if isinstance(v, dict) and isinstance(target.get(k), dict):
            deep_merge(target[k], v)
        else:
            target[k] = v
    return target


def load_settings() -> dict:
    state = json.loads(json.dumps(DEFAULT_STATE))
    if SETTINGS_PATH.exists():
        try:
            saved = json.loads(SETTINGS_PATH.read_text(encoding="utf-8"))
            if isinstance(saved, dict):
                deep_merge(state, saved)
        except Exception:
            pass
    return state


def save_settings(state: dict) -> None:
    try:
        SETTINGS_PATH.write_text(json.dumps(state, indent=2), encoding="utf-8")
    except Exception:
        pass


class StudioBridge:
    """Clean JS-exposed API surface for the Studio window (no ctypes/server attrs exposed)."""

    def __init__(self, ctrl: PlushWallpaperController) -> None:
        self._ctrl = ctrl

    def get_state(self) -> dict:
        return self._ctrl.get_state()

    def set_template(self, template_id: str) -> dict:
        return self._ctrl.set_template(template_id)

    def set_screen_style(self, style: str) -> dict:
        return self._ctrl.set_screen_style(style)

    def update_template_config(self, template_id: str, patch: dict) -> dict:
        return self._ctrl.update_template_config(template_id, patch)

    def reset_template(self, template_id: str) -> dict:
        return self._ctrl.reset_template(template_id)

    def update_plush(self, patch: dict) -> dict:
        return self._ctrl.update_template_config("plush", patch)

    def set_preset(self, preset: str) -> dict:
        return self._ctrl.set_preset(preset)

    def pick_image(self) -> dict:
        return self._ctrl.pick_image()

    def pick_portfolio_image(self, slot: str) -> dict:
        return self._ctrl.pick_portfolio_image(slot)

    def pick_samurai_image(self) -> dict:
        return self._ctrl.pick_samurai_image()

    def clear_samurai_image(self) -> dict:
        return self._ctrl.clear_samurai_image()

    def pick_samurai_text(self) -> dict:
        return self._ctrl.pick_samurai_text()

    def toggle_pause(self) -> dict:
        return self._ctrl.toggle_pause()

    def replay(self) -> None:
        self._ctrl.replay()

    def reattach(self) -> dict:
        return self._ctrl.reattach()

    def update_app_option(self, key: str, value: bool) -> dict:
        return self._ctrl.update_app_option(key, value)

    def set_startup(self, enabled: bool) -> dict:
        return self._ctrl.set_startup(enabled)

    def reset_defaults(self) -> dict:
        return self._ctrl.reset_defaults()

    def quit_app(self) -> None:
        threading.Thread(target=self._ctrl.quit_app, daemon=True).start()


# ── Main Application Controller ────────────────────────────────────────────

class PlushWallpaperController:
    def __init__(self, start_minimized: bool = False) -> None:
        self.start_minimized = start_minimized
        self.state = load_settings()
        self.server = LocalAssetServer(APP_DIR)
        self.port = self.server.start()
        self.desktop = Win32DesktopHost()

        self.wallpaper_win: webview.Window | None = None
        self.studio_win: webview.Window | None = None
        self.wallpaper_hwnd: int = 0
        self.studio_hwnd: int = 0
        self.tray_icon: pystray.Icon | None = None

        self._stop_event = threading.Event()
        self._quitting = False
        self._wallpaper_ready = False
        self._eval_lock = threading.Lock()
        self._effective_paused = False

        # Restore custom image endpoint if saved and still present on disk.
        custom_path = self.state.get("customImagePath", "")
        if custom_path and os.path.isfile(custom_path) and self.state["plush"].get("preset") == "custom":
            self.state["plush"]["src"] = self.server.set_custom_image(custom_path)
        elif self.state["plush"].get("preset") == "custom":
            self.state["plush"]["preset"] = "brand"
            self.state["plush"]["src"] = DEFAULT_BRAND_SRC

        # Restore Portfolio Desk uploaded avatar & ID badge photos across restarts.
        av_path = self.state.get("portfolioAvatarPath", "")
        if av_path and os.path.isfile(av_path):
            self.state["portfolioDesk"]["avatarImage"] = self.server.set_slot_image("avatar", av_path)
        else:
            self.state["portfolioDesk"]["avatarImage"] = ""

        bg_path = self.state.get("portfolioBadgePath", "")
        if bg_path and os.path.isfile(bg_path):
            self.state["portfolioDesk"]["badgeImage"] = self.server.set_slot_image("badge", bg_path)
        else:
            self.state["portfolioDesk"]["badgeImage"] = ""

        # Restore Cyber Samurai uploaded character photo across restarts.
        sam_path = self.state.get("samuraiImagePath", "")
        if sam_path and os.path.isfile(sam_path):
            self.state["cyberSamurai"]["characterImage"] = self.server.set_slot_image("samurai", sam_path)
        else:
            self.state["cyberSamurai"]["characterImage"] = ""

    def public_state(self) -> dict:
        custom_path = self.state.get("customImagePath", "")
        return {
            "activeTemplate": self.state.get("activeTemplate", "plush"),
            "screenStyle": self.state.get("screenStyle", "monitor"),
            "paused": bool(self.state.get("paused", False)),
            "cursorTracking": bool(self.state.get("cursorTracking", True)),
            "autoPause": bool(self.state.get("autoPause", True)),
            "spanMonitors": bool(self.state.get("spanMonitors", False)),
            "startWithWindows": get_startup_enabled(),
            "hostMode": self.desktop.mode_label,
            "customImageName": os.path.basename(custom_path) if custom_path else "",
            "portfolioAvatarName": os.path.basename(self.state.get("portfolioAvatarPath", "")) if self.state.get("portfolioAvatarPath") else "",
            "portfolioBadgeName": os.path.basename(self.state.get("portfolioBadgePath", "")) if self.state.get("portfolioBadgePath") else "",
            "samuraiImageName": os.path.basename(self.state.get("samuraiImagePath", "")) if self.state.get("samuraiImagePath") else "",
            "plush": self.state["plush"],
            "sunsetMeadow": self.state["sunsetMeadow"],
            "rainPuddle": self.state["rainPuddle"],
            "meadowSundown": self.state["meadowSundown"],
            "anglerPond": self.state["anglerPond"],
            "terraDusk": self.state["terraDusk"],
            "portfolioDesk": self.state["portfolioDesk"],
            "cyberSamurai": self.state["cyberSamurai"],
            "lifelikeMeadow": self.state["lifelikeMeadow"],
            "moonlitPetals": self.state["moonlitPetals"],
            "clayRobot": self.state["clayRobot"],
        }

    def eval_wallpaper(self, script: str) -> None:
        if not self._wallpaper_ready or not self.wallpaper_win or self._quitting:
            return
        if not self._eval_lock.acquire(blocking=False):
            return
        try:
            self.wallpaper_win.evaluate_js(script)
        except Exception:
            pass
        finally:
            self._eval_lock.release()

    def push_active_config(self) -> None:
        tpl = self.state.get("activeTemplate", "plush")
        key = TEMPLATE_STATE_KEYS.get(tpl, "plush")
        payload = json.dumps(self.state[key])
        self.eval_wallpaper(
            f"(window.WallpaperAPI || window.PlushAPI) && (window.WallpaperAPI || window.PlushAPI).setConfig({payload});"
        )

    def push_plush_config(self) -> None:
        self.push_active_config()

    def notify_studio(self) -> None:
        if not self.studio_win or self._quitting:
            return
        try:
            payload = json.dumps(self.public_state())
            self.studio_win.evaluate_js(
                f"window.__refreshStudioState && window.__refreshStudioState({payload});"
            )
        except Exception:
            pass

    # ── JS API exposed to Studio window ──

    def get_state(self) -> dict:
        return self.public_state()

    def set_screen_style(self, style: str) -> dict:
        valid = {"pc", "laptop", "tablet", "mobile", "monitor"}
        style = style if style in valid else "laptop"
        if style == "monitor":
            style = "pc"
        self.state["screenStyle"] = style
        save_settings(self.state)
        if self.studio_win and not self._quitting:
            sizes = {
                "pc": (1140, 780),
                "laptop": (960, 720),
                "tablet": (720, 820),
                "mobile": (420, 740),
            }
            w, h = sizes.get(style, (960, 720))
            try:
                self.studio_win.resize(w, h)
            except Exception:
                pass
        return self.public_state()

    def set_template(self, template_id: str) -> dict:
        if template_id not in TEMPLATE_URLS:
            return self.public_state()
        if self.state.get("activeTemplate") != template_id:
            self.state["activeTemplate"] = template_id
            save_settings(self.state)
            self._wallpaper_ready = False
            if self.wallpaper_win and not self._quitting:
                url = f"http://127.0.0.1:{self.port}{TEMPLATE_URLS[template_id]}"
                try:
                    self.wallpaper_win.load_url(url)
                except Exception:
                    pass
        return self.public_state()

    def update_template_config(self, template_id: str, patch: dict) -> dict:
        key = TEMPLATE_STATE_KEYS.get(template_id)
        if key and isinstance(patch, dict):
            deep_merge(self.state[key], patch)
            save_settings(self.state)
            if self.state.get("activeTemplate") == template_id:
                self.push_active_config()
        return self.public_state()

    def reset_template(self, template_id: str) -> dict:
        key = TEMPLATE_STATE_KEYS.get(template_id)
        if key:
            fresh = json.loads(json.dumps(DEFAULT_STATE))
            self.state[key] = fresh[key]
            if template_id == "plush":
                self.state["customImagePath"] = ""
            elif template_id == "portfolio-desk":
                self.state["portfolioAvatarPath"] = ""
                self.state["portfolioBadgePath"] = ""
            elif template_id == "cyber-samurai":
                self.state["samuraiImagePath"] = ""
            save_settings(self.state)
            if self.state.get("activeTemplate") == template_id:
                self.push_active_config()
        return self.public_state()

    def update_plush(self, patch: dict) -> dict:
        return self.update_template_config("plush", patch)

    def set_preset(self, preset: str) -> dict:
        self.state["plush"]["preset"] = preset
        if preset == "brand":
            self.state["plush"]["src"] = DEFAULT_BRAND_SRC
        elif preset in ("glyph", "plain"):
            self.state["plush"]["src"] = ""
        save_settings(self.state)
        self.push_plush_config()
        return self.public_state()

    def pick_image(self) -> dict:
        if not self.studio_win:
            return self.public_state()
        dialog_type = getattr(getattr(webview, "FileDialog", None), "OPEN", None) or webview.OPEN_DIALOG
        result = self.studio_win.create_file_dialog(
            dialog_type,
            allow_multiple=False,
            file_types=("Image Files (*.png;*.jpg;*.jpeg;*.webp;*.svg;*.bmp;*.gif)", "All Files (*.*)"),
        )
        if result and len(result) > 0:
            chosen = result[0]
            if os.path.isfile(chosen):
                self.state["customImagePath"] = chosen
                self.state["plush"]["preset"] = "custom"
                self.state["plush"]["src"] = self.server.set_custom_image(chosen)
                save_settings(self.state)
                self.push_plush_config()
        return self.public_state()

    def pick_portfolio_image(self, slot: str) -> dict:
        if not self.studio_win or slot not in ("avatar", "badge"):
            return self.public_state()
        dialog_type = getattr(getattr(webview, "FileDialog", None), "OPEN", None) or webview.OPEN_DIALOG
        result = self.studio_win.create_file_dialog(
            dialog_type,
            allow_multiple=False,
            file_types=("Image Files (*.png;*.jpg;*.jpeg;*.webp;*.svg;*.bmp;*.gif)", "All Files (*.*)"),
        )
        if result and len(result) > 0:
            chosen = result[0]
            if os.path.isfile(chosen):
                url = self.server.set_slot_image(slot, chosen)
                if slot == "avatar":
                    self.state["portfolioAvatarPath"] = chosen
                    self.state["portfolioDesk"]["avatarImage"] = url
                else:
                    self.state["portfolioBadgePath"] = chosen
                    self.state["portfolioDesk"]["badgeImage"] = url
                save_settings(self.state)
                if self.state.get("activeTemplate") == "portfolio-desk":
                    self.push_active_config()
        return self.public_state()

    def pick_samurai_image(self) -> dict:
        if not self.studio_win:
            return self.public_state()
        dialog_type = getattr(getattr(webview, "FileDialog", None), "OPEN", None) or webview.OPEN_DIALOG
        result = self.studio_win.create_file_dialog(
            dialog_type,
            allow_multiple=False,
            file_types=("Image Files (*.png;*.jpg;*.jpeg;*.webp;*.svg;*.bmp;*.gif)", "All Files (*.*)"),
        )
        if result and len(result) > 0:
            chosen = result[0]
            if os.path.isfile(chosen):
                url = self.server.set_slot_image("samurai", chosen)
                self.state["samuraiImagePath"] = chosen
                self.state["cyberSamurai"]["characterImage"] = url
                save_settings(self.state)
                if self.state.get("activeTemplate") == "cyber-samurai":
                    self.push_active_config()
        return self.public_state()

    def clear_samurai_image(self) -> dict:
        self.state["samuraiImagePath"] = ""
        self.state["cyberSamurai"]["characterImage"] = ""
        save_settings(self.state)
        if self.state.get("activeTemplate") == "cyber-samurai":
            self.push_active_config()
        return self.public_state()

    def pick_samurai_text(self) -> dict:
        if not self.studio_win:
            return self.public_state()
        dialog_type = getattr(getattr(webview, "FileDialog", None), "OPEN", None) or webview.OPEN_DIALOG
        result = self.studio_win.create_file_dialog(
            dialog_type,
            allow_multiple=False,
            file_types=("Text Files (*.txt;*.md;*.log)", "All Files (*.*)"),
        )
        if result and len(result) > 0:
            chosen = result[0]
            if os.path.isfile(chosen):
                try:
                    raw = Path(chosen).read_text(encoding="utf-8", errors="ignore").strip()[:200]
                    self.state["cyberSamurai"]["sideText"] = raw
                    save_settings(self.state)
                    if self.state.get("activeTemplate") == "cyber-samurai":
                        self.push_active_config()
                except Exception:
                    pass
        return self.public_state()

    def toggle_pause(self) -> dict:
        self.state["paused"] = not bool(self.state.get("paused", False))
        save_settings(self.state)
        self._apply_pause_state(self.state["paused"])
        return self.public_state()

    def replay(self) -> None:
        self.eval_wallpaper("window.PlushAPI && window.PlushAPI.replay();")

    def reattach(self) -> dict:
        if self.wallpaper_win:
            hwnd = get_hwnd_from_webview(self.wallpaper_win, WALLPAPER_TITLE)
            if hwnd:
                self.wallpaper_hwnd = hwnd
                self.desktop.attach(hwnd, bool(self.state.get("spanMonitors", False)))
        return self.public_state()

    def update_app_option(self, key: str, value: bool) -> dict:
        if key in ("cursorTracking", "autoPause", "spanMonitors"):
            self.state[key] = bool(value)
            save_settings(self.state)
            if key == "spanMonitors":
                self.desktop.update_bounds(self.state["spanMonitors"])
            if key == "cursorTracking" and not value:
                self.eval_wallpaper("window.PlushAPI && window.PlushAPI.setPointer(0.5, 0.5, false);")
        return self.public_state()

    def set_startup(self, enabled: bool) -> dict:
        set_startup_enabled(bool(enabled))
        return self.public_state()

    def reset_defaults(self) -> dict:
        fresh = json.loads(json.dumps(DEFAULT_STATE))
        self.state["plush"] = fresh["plush"]
        self.state["customImagePath"] = ""
        save_settings(self.state)
        self.push_plush_config()
        return self.public_state()

    def show_studio(self) -> None:
        if self.studio_win and not self._quitting:
            try:
                self.studio_win.show()
                self.studio_win.restore()
                if self.studio_hwnd:
                    style_studio_window(self.studio_hwnd, self.studio_win)
                self.notify_studio()
            except Exception:
                pass

    def quit_app(self) -> None:
        if self._quitting:
            return
        self._quitting = True
        self._stop_event.set()
        if self.tray_icon:
            try:
                self.tray_icon.stop()
            except Exception:
                pass
        self.desktop.detach_and_restore()
        self.server.stop()
        for w in (self.studio_win, self.wallpaper_win):
            if w:
                try:
                    w.destroy()
                except Exception:
                    pass

    # ── Background desktop cursor + battery auto-pause loop ──

    def _apply_pause_state(self, should_pause: bool) -> None:
        if should_pause == self._effective_paused:
            return
        self._effective_paused = should_pause
        val = "true" if should_pause else "false"
        self.eval_wallpaper(f"window.PlushAPI && window.PlushAPI.setPaused({val});")

    def _background_loop(self) -> None:
        last_pt = (-9999, -9999)
        last_over = False
        bounds_tick = 0
        pt = wintypes.POINT()

        while not self._stop_event.is_set():
            if not self._wallpaper_ready:
                time.sleep(0.15)
                continue

            bounds_tick += 1
            if bounds_tick >= 90:  # Check display resolution & desktop layering ~every 2s
                bounds_tick = 0
                span = bool(self.state.get("spanMonitors", False))
                self.desktop.ensure_attached(span)
                self.desktop.update_bounds(span)

            manual_pause = bool(self.state.get("paused", False))
            occluded = False
            if not manual_pause and bool(self.state.get("autoPause", True)):
                ignore = {self.wallpaper_hwnd, self.studio_hwnd, self.desktop.parent_hwnd, self.desktop.defview_hwnd}
                occluded = is_desktop_occluded(ignore, self.desktop.screen_rect)

            should_pause = manual_pause or occluded
            self._apply_pause_state(should_pause)

            if should_pause:
                if last_over:
                    last_over = False
                    self.eval_wallpaper("window.PlushAPI && window.PlushAPI.setPointer(0.5, 0.5, false);")
                time.sleep(0.25)
                continue

            if bool(self.state.get("cursorTracking", True)):
                if user32.GetCursorPos(ctypes.byref(pt)):
                    sx, sy, sw, sh = self.desktop.screen_rect
                    inside = (sx <= pt.x <= sx + sw) and (sy <= pt.y <= sy + sh)
                    if inside:
                        if (pt.x, pt.y) != last_pt or not last_over:
                            last_pt = (pt.x, pt.y)
                            last_over = True
                            u = (pt.x - sx) / max(1, sw)
                            v = (pt.y - sy) / max(1, sh)
                            self.eval_wallpaper(
                                f"window.PlushAPI && window.PlushAPI.setPointer({u:.4f}, {v:.4f}, true);"
                            )
                    elif last_over:
                        last_over = False
                        self.eval_wallpaper("window.PlushAPI && window.PlushAPI.setPointer(0.5, 0.5, false);")

            time.sleep(0.025)  # ~40Hz smooth cursor tracking with negligible CPU use

    # ── System Tray setup ──

    def _start_tray(self) -> None:
        def make_switch(tid: str):
            return lambda _i, _m: (self.set_template(tid), self.notify_studio())

        def make_checked(tid: str):
            return lambda _item: self.state.get("activeTemplate", "plush") == tid

        templates_menu = pystray.Menu(
            pystray.MenuItem("Plush Fur", make_switch("plush"), checked=make_checked("plush")),
            pystray.MenuItem("Still Sunset Meadow", make_switch("sunset-meadow"), checked=make_checked("sunset-meadow")),
            pystray.MenuItem("Rain Puddle", make_switch("rain-puddle"), checked=make_checked("rain-puddle")),
            pystray.MenuItem("Meadow Sundown", make_switch("meadow-sundown"), checked=make_checked("meadow-sundown")),
            pystray.MenuItem("Angler Pond", make_switch("angler-pond"), checked=make_checked("angler-pond")),
            pystray.MenuItem("Terra Dusk", make_switch("terra-dusk"), checked=make_checked("terra-dusk")),
            pystray.MenuItem("Portfolio Desk", make_switch("portfolio-desk"), checked=make_checked("portfolio-desk")),
            pystray.MenuItem("Cyber Samurai", make_switch("cyber-samurai"), checked=make_checked("cyber-samurai")),
            pystray.MenuItem("Lifelike Meadow", make_switch("lifelike-meadow"), checked=make_checked("lifelike-meadow")),
            pystray.MenuItem("Moonlit Petals", make_switch("moonlit-petals"), checked=make_checked("moonlit-petals")),
            pystray.MenuItem("Clay Robot", make_switch("clay-robot"), checked=make_checked("clay-robot")),
        )
        menu = pystray.Menu(
            pystray.MenuItem("Open Plush Studio", lambda _i, _m: self.show_studio(), default=True),
            pystray.MenuItem("Templates", templates_menu),
            pystray.MenuItem("Upload ID Badge Photo...", lambda _i, _m: (self.show_studio(), self.pick_portfolio_image("badge"), self.notify_studio())),
            pystray.MenuItem("Choose Custom Image...", lambda _i, _m: (self.show_studio(), self.pick_image())),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem(
                "Pause Wallpaper",
                lambda _i, _m: (self.toggle_pause(), self.notify_studio()),
                checked=lambda _item: bool(self.state.get("paused", False)),
            ),
            pystray.MenuItem("Replay Animation", lambda _i, _m: self.replay()),
            pystray.MenuItem("Re-Attach to Desktop", lambda _i, _m: (self.reattach(), self.notify_studio())),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem(
                "Start with Windows",
                lambda _i, _m: (self.set_startup(not get_startup_enabled()), self.notify_studio()),
                checked=lambda _item: get_startup_enabled(),
            ),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("Stop & Restore Wallpaper", lambda _i, _m: self.quit_app()),
        )
        self.tray_icon = pystray.Icon(APP_NAME, create_tray_image(), "Plush Live Wallpaper", menu)
        threading.Thread(target=self.tray_icon.run, daemon=True).start()

    # ── Launch ──

    def run(self) -> None:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        _, _, sw, sh = get_monitor_rect(bool(self.state.get("spanMonitors", False)))

        active_tpl = self.state.get("activeTemplate", "plush")
        if active_tpl not in TEMPLATE_URLS:
            active_tpl = "plush"
            self.state["activeTemplate"] = "plush"
        wallpaper_url = f"http://127.0.0.1:{self.port}{TEMPLATE_URLS[active_tpl]}"
        studio_url = f"http://127.0.0.1:{self.port}/studio.html"

        self.wallpaper_win = webview.create_window(
            WALLPAPER_TITLE,
            wallpaper_url,
            width=sw,
            height=sh,
            x=0,
            y=0,
            frameless=True,
            easy_drag=False,
            resizable=False,
            background_color="#000000",
        )

        studio_x, studio_y, studio_w, studio_h = get_auto_studio_rect()

        self.studio_win = webview.create_window(
            STUDIO_TITLE,
            studio_url,
            width=studio_w,
            height=studio_h,
            x=studio_x,
            y=studio_y,
            min_size=(360, 520),
            resizable=True,
            hidden=self.start_minimized,
            background_color="#0c0c10",
            js_api=StudioBridge(self),
        )

        def on_wallpaper_loaded() -> None:
            self._wallpaper_ready = True
            self.push_active_config()
            if self.state.get("paused", False):
                self._apply_pause_state(True)
            # Re-apply once more shortly after module scripts settle.
            def _late_sync() -> None:
                time.sleep(0.3)
                if self._wallpaper_ready and not self._quitting:
                    self.push_active_config()
            threading.Thread(target=_late_sync, daemon=True).start()

        def on_studio_closing() -> bool:
            if self._quitting:
                return True
            if self.studio_win:
                self.studio_win.hide()
            return False

        self.wallpaper_win.events.loaded += on_wallpaper_loaded
        self.studio_win.events.closing += on_studio_closing

        def on_webview_started() -> None:
            # On Windows boot (--minimized), wait for Explorer's desktop shell to finish loading.
            self.desktop.wait_for_desktop_ready(18.0 if self.start_minimized else 3.0)
            time.sleep(0.35)
            for _ in range(25):
                hwnd = get_hwnd_from_webview(self.wallpaper_win, WALLPAPER_TITLE)
                if hwnd:
                    self.wallpaper_hwnd = hwnd
                    break
                time.sleep(0.1)

            if self.wallpaper_hwnd:
                self.desktop.attach(self.wallpaper_hwnd, bool(self.state.get("spanMonitors", False)))
                if self.start_minimized:
                    # Boot-time safety re-check in case Explorer finishes painting desktop a moment later.
                    def _boot_recheck() -> None:
                        time.sleep(3.5)
                        if not self._quitting and self.wallpaper_hwnd:
                            self.desktop.ensure_attached(bool(self.state.get("spanMonitors", False)))
                    threading.Thread(target=_boot_recheck, daemon=True).start()

            self.studio_hwnd = get_hwnd_from_webview(self.studio_win, STUDIO_TITLE)
            if self.studio_hwnd:
                style_studio_window(self.studio_hwnd, self.studio_win)

            def _reapply_icon_late() -> None:
                time.sleep(0.8)
                if not self._quitting and self.studio_hwnd:
                    style_studio_window(self.studio_hwnd, self.studio_win)
            threading.Thread(target=_reapply_icon_late, daemon=True).start()

            self.notify_studio()
            self._start_tray()
            threading.Thread(target=self._background_loop, daemon=True).start()

        webview.start(
            func=on_webview_started,
            gui="edgechromium",
            private_mode=False,
            storage_path=str(CACHE_DIR),
        )


def acquire_single_instance() -> int | None:
    ctypes.set_last_error(0)
    handle = kernel32.CreateMutexW(None, False, MUTEX_NAME)
    if not handle:
        return None
    if ctypes.get_last_error() == 183:  # ERROR_ALREADY_EXISTS
        return None
    return handle


def _get_windows_desktop_dir() -> Path:
    buf = ctypes.create_unicode_buffer(260)
    if ctypes.windll.shell32.SHGetFolderPathW(0, 0x0010, 0, 0, buf) == 0 and buf.value:
        return Path(buf.value)
    return Path(os.environ.get("USERPROFILE", str(Path.home()))) / "Desktop"


def _create_windows_shortcut(lnk_path: Path, target_exe: Path, work_dir: Path, icon_path: Path, desc: str) -> None:
    lnk_path.parent.mkdir(parents=True, exist_ok=True)
    esc = lambda s: str(s).replace("'", "''")
    ps = (
        "$ws = New-Object -ComObject WScript.Shell; "
        f"$sc = $ws.CreateShortcut('{esc(lnk_path)}'); "
        f"$sc.TargetPath = '{esc(target_exe)}'; "
        f"$sc.WorkingDirectory = '{esc(work_dir)}'; "
        f"$sc.IconLocation = '{esc(icon_path)},0'; "
        f"$sc.Description = '{esc(desc)}'; "
        "$sc.Save();"
    )
    subprocess.run(
        ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps],
        capture_output=True,
        creationflags=0x08000000,
    )


def _run_self_uninstall() -> None:
    """Cleanly uninstalls PlushLiveWallpaper.exe when triggered from Windows Settings -> Installed apps."""
    local_app = Path(os.environ.get("LOCALAPPDATA", str(Path.home() / "AppData" / "Local")))
    roaming_app = Path(os.environ.get("APPDATA", str(Path.home() / "AppData" / "Roaming")))
    install_dir = local_app / "Programs" / "PlushLiveWallpaper"
    data_dir = local_app / "PlushLiveWallpaperData"
    start_lnk = roaming_app / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Plush Live Wallpaper.lnk"
    desk_lnk = _get_windows_desktop_dir() / "Plush Live Wallpaper.lnk"
    my_pid = os.getpid()

    # Stop any other running instances
    subprocess.run(
        [
            "powershell", "-NoProfile", "-Command",
            f"Get-Process -Name 'PlushLiveWallpaper' -ErrorAction SilentlyContinue | Where-Object {{ $_.Id -ne {my_pid} }} | Stop-Process -Force -ErrorAction SilentlyContinue; "
            "Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'python*' -and $_.CommandLine -like '*PlushLiveWallpaper*wallpaper_app.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
        ],
        capture_output=True,
        creationflags=0x08000000,
    )
    time.sleep(0.4)

    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as k:
            winreg.DeleteValue(k, APP_NAME)
    except Exception:
        pass
    try:
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Uninstall\PlushLiveWallpaper")
    except Exception:
        pass
    for lnk in (start_lnk, desk_lnk):
        try:
            if lnk.exists():
                lnk.unlink()
        except Exception:
            pass

    cmd = f'timeout /t 2 /nobreak >nul & rmdir /s /q "{install_dir}" & rmdir /s /q "{data_dir}"'
    subprocess.Popen(["cmd", "/c", cmd], creationflags=0x08000000)
    try:
        user32.MessageBoxW(0, "Plush Live Wallpaper has been uninstalled.", "Plush Live Wallpaper", 0x40)
    except Exception:
        pass


def _self_install_and_launch() -> bool:
    """When run as a single .exe from a pendrive / Downloads / D:\\, automatically installs
    to %LOCALAPPDATA%\\Programs\\PlushLiveWallpaper, creates Desktop & Start Menu shortcuts,
    enables Windows auto-start on boot, registers in Installed Apps, and launches from the PC
    so the pendrive can be unplugged immediately! Returns True if handoff succeeded."""
    if not IS_FROZEN or "--portable" in sys.argv:
        return False
    cur_exe = Path(sys.executable).resolve()
    local_app = Path(os.environ.get("LOCALAPPDATA", str(Path.home() / "AppData" / "Local")))
    roaming_app = Path(os.environ.get("APPDATA", str(Path.home() / "AppData" / "Roaming")))
    install_dir = (local_app / "Programs" / "PlushLiveWallpaper").resolve()
    target_exe = install_dir / "PlushLiveWallpaper.exe"

    # Already running from the installed location -> launch normally!
    try:
        if cur_exe.samefile(target_exe):
            return False
    except Exception:
        if str(cur_exe).lower() == str(target_exe).lower():
            return False

    try:
        my_pid = os.getpid()
        subprocess.run(
            [
                "powershell", "-NoProfile", "-Command",
                f"Get-Process -Name 'PlushLiveWallpaper' -ErrorAction SilentlyContinue | Where-Object {{ $_.Id -ne {my_pid} }} | Stop-Process -Force -ErrorAction SilentlyContinue; "
                "Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'python*' -and $_.CommandLine -like '*PlushLiveWallpaper*wallpaper_app.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
            ],
            capture_output=True,
            creationflags=0x08000000,
        )
        time.sleep(0.45)

        install_dir.mkdir(parents=True, exist_ok=True)
        shutil.copy2(cur_exe, target_exe)

        icon_dst = install_dir / "plush_icon.ico"
        if ICON_PATH.exists():
            try:
                shutil.copy2(ICON_PATH, icon_dst)
            except Exception:
                pass
        icon_for_shortcut = icon_dst if icon_dst.exists() else target_exe

        # Desktop & Start Menu shortcuts
        start_lnk = roaming_app / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Plush Live Wallpaper.lnk"
        desk_lnk = _get_windows_desktop_dir() / "Plush Live Wallpaper.lnk"
        _create_windows_shortcut(start_lnk, target_exe, install_dir, icon_for_shortcut, "Interactive 3D Live Wallpapers for Windows 11")
        if desk_lnk.parent.exists():
            _create_windows_shortcut(desk_lnk, target_exe, install_dir, icon_for_shortcut, "Interactive 3D Live Wallpapers for Windows 11")

        # Enable Start with Windows automatically (runs wallpaper after shutdown / restart)
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as rk:
            winreg.SetValueEx(rk, APP_NAME, 0, winreg.REG_SZ, f'"{target_exe}" --minimized')

        # Register in Windows Settings -> Apps -> Installed apps
        size_kb = max(1, target_exe.stat().st_size // 1024)
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Uninstall\PlushLiveWallpaper") as uk:
            winreg.SetValueEx(uk, "DisplayName", 0, winreg.REG_SZ, "Plush Live Wallpaper")
            winreg.SetValueEx(uk, "DisplayVersion", 0, winreg.REG_SZ, "2.0.0")
            winreg.SetValueEx(uk, "Publisher", 0, winreg.REG_SZ, "Plush Studio")
            winreg.SetValueEx(uk, "InstallLocation", 0, winreg.REG_SZ, str(install_dir))
            winreg.SetValueEx(uk, "DisplayIcon", 0, winreg.REG_SZ, f"{target_exe},0")
            winreg.SetValueEx(uk, "UninstallString", 0, winreg.REG_SZ, f'"{target_exe}" --uninstall')
            winreg.SetValueEx(uk, "NoModify", 0, winreg.REG_DWORD, 1)
            winreg.SetValueEx(uk, "NoRepair", 0, winreg.REG_DWORD, 1)
            winreg.SetValueEx(uk, "EstimatedSize", 0, winreg.REG_DWORD, size_kb)

        # Launch installed copy immediately (pendrive can now be unplugged!)
        subprocess.Popen([str(target_exe)], cwd=str(install_dir))
        return True
    except Exception:
        # Fallback: run directly from current location if copy failed
        return False


def main() -> None:
    try:
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(APP_USER_MODEL_ID)
    except Exception:
        pass
    enable_dpi_awareness()

    if IS_FROZEN and "--uninstall" in sys.argv:
        _run_self_uninstall()
        return

    if _self_install_and_launch():
        return

    mutex = acquire_single_instance()
    if mutex is None:
        # Already running: bring existing Studio window forward if possible.
        existing = user32.FindWindowW(None, STUDIO_TITLE)
        if existing:
            user32.ShowWindow(existing, 9)  # SW_RESTORE
            user32.SetForegroundWindow(existing)
        return

    start_minimized = "--minimized" in sys.argv
    app = PlushWallpaperController(start_minimized=start_minimized)
    try:
        app.run()
    finally:
        app.quit_app()


if __name__ == "__main__":
    main()
