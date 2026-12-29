"""Offline smoke of the exact CI release AAB converted to a test-signed APK."""
from pathlib import Path
import re
import os
import json
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

APP = "com.motivefx.app"
SERIAL = None
EXPECTED_VERSION = json.loads((Path(__file__).resolve().parents[1] / "app.json").read_text())["expo"]["android"]["versionCode"]


def adb(*args):
    if SERIAL is None:
        raise RuntimeError("Select a disposable CI emulator before using ADB")
    return subprocess.check_output(["adb", "-s", SERIAL, *args], text=True, stderr=subprocess.STDOUT)


def wait_for(label, node_class=None):
    deadline = time.monotonic() + 45
    while time.monotonic() < deadline:
        try:
            adb("shell", "uiautomator", "dump", "/sdcard/motivefx-smoke.xml")
            root = ET.fromstring(adb("shell", "cat", "/sdcard/motivefx-smoke.xml"))
            for node in root.iter("node"):
                if node.get("package") != APP or (node_class and node.get("class") != node_class):
                    continue
                values = [node.get("text", ""), node.get("content-desc", "")]
                if any(value == label for value in values):
                    return node
        except (subprocess.CalledProcessError, ET.ParseError):
            pass
        time.sleep(1)
    raise AssertionError(f"Did not see {label!r} in {APP}")


def tap(label, node_class=None):
    bounds = [int(value) for value in re.findall(r"\d+", wait_for(label, node_class).get("bounds", ""))]
    assert len(bounds) == 4, bounds
    x1, y1, x2, y2 = bounds
    adb("shell", "input", "tap", str((x1+x2)//2), str((y1+y2)//2))


def run():
    global SERIAL
    if os.environ.get("CI") != "true" or len(sys.argv) != 3 or not re.fullmatch(r"emulator-\d+", sys.argv[2]):
        raise RuntimeError("CI-only smoke requires APK and explicit disposable emulator serial")
    SERIAL = sys.argv[2]
    if adb("shell", "getprop", "ro.kernel.qemu").strip() != "1":
        SERIAL = None
        raise RuntimeError("Refusing to modify a non-emulator device")
    adb("shell", "cmd", "connectivity", "airplane-mode", "enable")
    adb("shell", "svc", "wifi", "disable")
    adb("shell", "svc", "data", "disable")
    assert adb("shell", "settings", "get", "global", "airplane_mode_on").strip() == "1"
    adb("install", sys.argv[1])
    assert re.search(rf"\bversionCode={EXPECTED_VERSION}\b", adb("shell", "dumpsys", "package", APP))
    adb("logcat", "-c")
    adb("shell", "monkey", "-p", APP, "-c", "android.intent.category.LAUNCHER", "1")
    wait_for("Age verification")
    tap("I am under 18")
    wait_for("Access restricted")
    tap("Go back")
    tap("Birth year", "android.widget.EditText")
    adb("shell", "input", "text", "1990")
    wait_for("1990", "android.widget.EditText")
    # If an IME is visibly active, Back dismisses it. Otherwise Back can exit the app.
    if re.search(r"\bmInputShown=true\b", adb("shell", "dumpsys", "input_method")):
        adb("shell", "input", "keyevent", "4")
    wait_for("Age verification")
    tap("Continue")
    wait_for("Sign in")
    adb("shell", "am", "force-stop", APP)
    result = adb("shell", "am", "start", "-W", "-a", "android.intent.action.VIEW",
                 "-c", "android.intent.category.BROWSABLE", "-d", "motivefx://terminal", "-p", APP)
    assert "Status: ok" in result and f"{APP}/" in result, result
    wait_for("Sign in")
    assert not adb("logcat", "-b", "crash", "-d").strip().splitlines()[1:], "Crash log not empty"
    print("Production-equivalent APK passed launch, age gate, persisted auth gate and native scheme handling.")
    print("Authenticated Terminal WebView and live billing were intentionally not exercised.")

if __name__ == "__main__":
    try:
        run()
    except (AssertionError, subprocess.CalledProcessError, ET.ParseError):
        evidence = Path("motivefx-smoke-evidence")
        evidence.mkdir(exist_ok=True)
        for filename, command in {
            "screen.png": ("exec-out", "screencap", "-p"),
            "window.xml": ("shell", "cat", "/sdcard/motivefx-smoke.xml"),
            "activity.txt": ("shell", "dumpsys", "activity", "activities"),
            "crash.txt": ("logcat", "-b", "crash", "-d"),
        }.items():
            with (evidence / filename).open("wb") as report:
                subprocess.run(["adb", "-s", SERIAL, *command], stdout=report, stderr=subprocess.DEVNULL, check=False)
        raise
