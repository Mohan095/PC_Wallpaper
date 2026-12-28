"""
Build a signed, installable Android APK (d:\\3D\\PlushLiveWallpaper.apk)
directly from the d:\\3D web project using Android SDK build-tools + JDK.
"""

from __future__ import annotations

import os
from pathlib import Path
import shutil
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parent
ANDROID_DIR = ROOT / "android-app"
APP_MAIN = ANDROID_DIR / "app" / "src" / "main"
ASSETS_WWW = APP_MAIN / "assets" / "www"
RES_DIR = APP_MAIN / "res"
BUILD_DIR = ANDROID_DIR / "build"
KEYSTORE_PATH = ANDROID_DIR / "plush-signing.keystore"
OUTPUT_APK = ROOT / "app.apk"

WEB_FILES = [
    "mobile.html",
    "index.html",
    "gallery.html",
    "style.css",
    "script.js",
]
WEB_DIRS = [
    "templates",
    "vendor",
    "assets",
]


def find_jdk() -> Path:
    candidates = [
        Path(os.environ.get("JAVA_HOME", "")) if os.environ.get("JAVA_HOME") else None,
        Path(r"C:\Program Files\Android\Android Studio\jbr"),
        Path(r"C:\Program Files\Java\jdk-21"),
        Path(r"C:\Program Files\Java\jdk-17"),
    ]
    for c in candidates:
        if c and (c / "bin" / "javac.exe").exists():
            return c
    raise RuntimeError("JDK not found. Install Android Studio or set JAVA_HOME.")


def find_sdk() -> Path:
    candidates = [
        Path(os.environ.get("ANDROID_HOME", "")) if os.environ.get("ANDROID_HOME") else None,
        Path(os.environ.get("ANDROID_SDK_ROOT", "")) if os.environ.get("ANDROID_SDK_ROOT") else None,
        Path(os.environ.get("LOCALAPPDATA", "")) / "Android" / "Sdk",
    ]
    for c in candidates:
        if c and (c / "build-tools").exists() and (c / "platforms").exists():
            return c
    raise RuntimeError("Android SDK not found under %LOCALAPPDATA%\\Android\\Sdk.")


def pick_latest_subdir(parent: Path) -> Path:
    subs = [p for p in parent.iterdir() if p.is_dir()]
    if not subs:
        raise RuntimeError(f"No subdirectories found in {parent}")
    subs.sort(key=lambda p: p.name, reverse=True)
    return subs[0]


def generate_launcher_icons() -> None:
    from PIL import Image, ImageDraw

    densities = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    base_size = 512
    img = Image.new("RGBA", (base_size, base_size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    # Soft dark plush rounded tile background + signature 4-color envelope glyph
    draw.rounded_rectangle(
        (24, 24, base_size - 24, base_size - 24),
        radius=120,
        fill=(243, 237, 228, 255),
        outline=(36, 32, 30, 255),
        width=18,
    )
    draw.rounded_rectangle((96, 192, 176, 400), radius=32, fill=(31, 95, 230, 255))
    draw.rounded_rectangle((336, 192, 416, 400), radius=32, fill=(30, 165, 42, 255))
    draw.line([(136, 184), (256, 288), (376, 184)], fill=(235, 28, 26, 255), width=64, joint="curve")
    draw.line([(312, 240), (376, 184)], fill=(247, 176, 12, 255), width=64)

    for folder, px in densities.items():
        out_dir = RES_DIR / folder
        out_dir.mkdir(parents=True, exist_ok=True)
        resized = img.resize((px, px), Image.Resampling.LANCZOS)
        resized.save(out_dir / "ic_launcher.png", format="PNG")


def sync_web_assets() -> None:
    if ASSETS_WWW.exists():
        shutil.rmtree(ASSETS_WWW)
    ASSETS_WWW.mkdir(parents=True, exist_ok=True)

    for fname in WEB_FILES:
        src = ROOT / fname
        if src.exists():
            shutil.copy2(src, ASSETS_WWW / fname)

    for dname in WEB_DIRS:
        src_dir = ROOT / dname
        if src_dir.exists():
            shutil.copytree(src_dir, ASSETS_WWW / dname)


def run_step(cmd: list[str], env: dict[str, str], label: str) -> None:
    print(f"[{label}] ...")
    res = subprocess.run(cmd, env=env, capture_output=True, text=True)
    if res.returncode != 0:
        print(res.stdout)
        print(res.stderr, file=sys.stderr)
        raise RuntimeError(f"{label} failed with exit code {res.returncode}")


def ensure_keystore(jdk: Path, env: dict[str, str]) -> None:
    if KEYSTORE_PATH.exists():
        return
    keytool = str(jdk / "bin" / "keytool.exe")
    run_step(
        [
            keytool,
            "-genkeypair",
            "-v",
            "-keystore",
            str(KEYSTORE_PATH),
            "-storepass",
            "plush3d123",
            "-keypass",
            "plush3d123",
            "-alias",
            "plush3d",
            "-keyalg",
            "RSA",
            "-keysize",
            "2048",
            "-validity",
            "10000",
            "-dname",
            "CN=Plush 3D Wallpaper, OU=Studio, O=Plush, L=Local, ST=IN, C=IN",
        ],
        env,
        "Generate signing keystore",
    )


def build_apk() -> Path:
    jdk = find_jdk()
    sdk = find_sdk()
    bt = pick_latest_subdir(sdk / "build-tools")
    platform = pick_latest_subdir(sdk / "platforms")
    android_jar = platform / "android.jar"

    print(f"JDK        : {jdk}")
    print(f"SDK        : {sdk}")
    print(f"BuildTools : {bt.name}")
    print(f"Platform   : {platform.name}")

    env = os.environ.copy()
    env["JAVA_HOME"] = str(jdk)
    env["PATH"] = f"{jdk / 'bin'};{bt};{env.get('PATH', '')}"

    print("[1/7] Generating launcher icons ...")
    generate_launcher_icons()

    print("[2/7] Syncing 3D web assets into APK ...")
    sync_web_assets()

    if BUILD_DIR.exists():
        shutil.rmtree(BUILD_DIR)
    gen_dir = BUILD_DIR / "gen"
    obj_dir = BUILD_DIR / "obj"
    dex_dir = BUILD_DIR / "dex"
    for d in (gen_dir, obj_dir, dex_dir):
        d.mkdir(parents=True, exist_ok=True)

    res_zip = BUILD_DIR / "res.zip"
    unaligned_apk = BUILD_DIR / "app-unaligned.apk"
    aligned_apk = BUILD_DIR / "app-aligned.apk"

    aapt2 = str(bt / "aapt2.exe")
    javac = str(jdk / "bin" / "javac.exe")
    d8 = str(bt / "d8.bat")
    zipalign = str(bt / "zipalign.exe")
    apksigner = str(bt / "apksigner.bat")

    run_step(
        [aapt2, "compile", "--dir", str(RES_DIR), "-o", str(res_zip)],
        env,
        "3/7 aapt2 compile",
    )

    run_step(
        [
            aapt2,
            "link",
            "-I",
            str(android_jar),
            "--manifest",
            str(APP_MAIN / "AndroidManifest.xml"),
            "-A",
            str(APP_MAIN / "assets"),
            "--java",
            str(gen_dir),
            "--min-sdk-version",
            "26",
            "--target-sdk-version",
            "35",
            "--version-code",
            "1",
            "--version-name",
            "1.0.0",
            "-o",
            str(unaligned_apk),
            str(res_zip),
        ],
        env,
        "4/7 aapt2 link",
    )

    java_files = [str(p) for p in (APP_MAIN / "java").rglob("*.java")] + [
        str(p) for p in gen_dir.rglob("*.java")
    ]
    run_step(
        [
            javac,
            "--release",
            "11",
            "-classpath",
            str(android_jar),
            "-d",
            str(obj_dir),
            *java_files,
        ],
        env,
        "5/7 javac compile",
    )

    class_files = [str(p) for p in obj_dir.rglob("*.class")]
    run_step(
        [
            "cmd",
            "/c",
            d8,
            "--min-api",
            "26",
            "--lib",
            str(android_jar),
            "--output",
            str(dex_dir),
            *class_files,
        ],
        env,
        "6/7 d8 dex",
    )

    dex_file = dex_dir / "classes.dex"
    with zipfile.ZipFile(unaligned_apk, "a", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.write(dex_file, arcname="classes.dex")

    run_step(
        [zipalign, "-f", "-p", "4", str(unaligned_apk), str(aligned_apk)],
        env,
        "zipalign",
    )

    ensure_keystore(jdk, env)
    if OUTPUT_APK.exists():
        OUTPUT_APK.unlink()

    run_step(
        [
            "cmd",
            "/c",
            apksigner,
            "sign",
            "--v4-signing-enabled",
            "false",
            "--ks",
            str(KEYSTORE_PATH),
            "--ks-key-alias",
            "plush3d",
            "--ks-pass",
            "pass:plush3d123",
            "--key-pass",
            "pass:plush3d123",
            "--out",
            str(OUTPUT_APK),
            str(aligned_apk),
        ],
        env,
        "7/7 apksigner sign",
    )

    run_step(
        ["cmd", "/c", apksigner, "verify", "--print-certs", str(OUTPUT_APK)],
        env,
        "Verify signed APK",
    )

    size_mb = OUTPUT_APK.stat().st_size / (1024 * 1024)
    print(f"\nSUCCESS! Signed Android APK created:")
    print(f"  {OUTPUT_APK} ({size_mb:.2f} MB)")
    return OUTPUT_APK


if __name__ == "__main__":
    build_apk()

