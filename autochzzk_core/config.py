"""Application constants and platform-specific startup configuration."""
from __future__ import annotations

import os
import re
import sys
from pathlib import Path

APP_NAME = "AutoChzzk"
APP_VERSION = "2.9.0"
UPDATE_API_URL = "https://api.github.com/repos/LPRS1234/AutoChzzk/releases/latest"
UPDATE_CHECK_INTERVAL_SECONDS = 6 * 60 * 60
MUTEX_NAME = "Local\\AutoChzzk_SingleInstance_1"

LOCAL_DATA_DIR = Path(os.environ.get("LOCALAPPDATA", Path.home())) / APP_NAME
if getattr(sys, "frozen", False):
    APP_DIR = LOCAL_DATA_DIR
    APP_DIR.mkdir(parents=True, exist_ok=True)
    RESOURCE_DIR = Path(getattr(sys, "_MEIPASS", APP_DIR))
else:
    APP_DIR = Path(__file__).resolve().parent.parent
    RESOURCE_DIR = APP_DIR

DATA_PATH = APP_DIR / "channels.json"
SETTINGS_PATH = APP_DIR / "settings.json"
UPDATE_DIR = LOCAL_DATA_DIR / "updates"
LOGO_PATH = RESOURCE_DIR / "assets" / "logo" / "app-icon.png"
ICO_PATH = RESOURCE_DIR / "assets" / "logo" / "app-icon.ico"

LIVE_API_URL = "https://api.chzzk.naver.com/polling/v3.1/channels/{channel_id}/live-status"
CHANNEL_API_URL = "https://api.chzzk.naver.com/service/v1/channels/{channel_id}"
LIVE_URL = "https://chzzk.naver.com/live/{channel_id}"

EXTENSION_PORT = 8765
EXTENSION_INITIAL_SYNC_SECONDS = 12
EXTENSION_CONNECTION_GRACE_SECONDS = 6
EXTENSION_LAUNCH_CONNECTION_GRACE_SECONDS = 15
EXTENSION_RELOAD_GRACE_SECONDS = 15
REQUIRED_EXTENSION_VERSION = "2.2.0"

CHANNEL_ID_PATTERN = re.compile(r"^[0-9a-f]{32}$", re.IGNORECASE)
URL_ID_PATTERN = re.compile(
    r"chzzk\.naver\.com/(?:live/)?([0-9a-f]{32})(?:[/?#]|$)",
    re.IGNORECASE,
)


UI_FONT = "Pretendard"


def register_ui_fonts() -> None:
    """Make the bundled fonts available to this Windows process before Tk starts."""
    if sys.platform == "win32":
        import ctypes

        for weight in ("Regular", "Bold"):
            path = RESOURCE_DIR / "assets" / "fonts" / f"Pretendard-{weight}.ttf"
            ctypes.windll.gdi32.AddFontResourceExW(str(path), 0x10, None)


def enable_windows_dpi_awareness() -> None:
    """Render Tk widgets at the display's native DPI instead of bitmap scaling."""
    if sys.platform != "win32":
        return
    try:
        import ctypes

        if ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4)):
            return
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except (AttributeError, OSError):
        return
