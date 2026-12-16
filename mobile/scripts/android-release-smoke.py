"""Offline smoke of the exact CI release AAB converted to a test-signed APK."""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

APP = "com.motivefx.app"


def adb(*args):
    return subprocess.check_output(["adb", *args], text=True, stderr=subprocess.STDOUT)


def wait_for(label):
    deadline = time.monotonic() + 45
    while time.monotonic() < deadline:
        try:
            adb("shell", "uiautomator", "dump", "/sdcard/motivefx-smoke.xml")
            root = ET.fromstring(adb("shell", "cat", "/sdcard/motivefx-smoke.xml"))
            for node in root.iter("node"):
                if node.get("package") != APP:
                    continue
                values = [node.get("text", ""), node.get("content-desc", "")]
                if any(value == label for value in values):
                    return node
        except (subprocess.CalledProcessError, ET.ParseError):
            pass
        time.sleep(1)
    raise AssertionError(f"Did not see {label!r} in {APP}")


def tap(label):
    bounds = [int(value) for value in re.findall(r"\d+", wait_for(label).get("bounds", ""))]
    assert len(bounds) == 4, bounds
    x1, y1, x2, y2 = bounds
    adb("shell", "input", "tap", str((x1+x2)//2), str((y1+y2)//2))


adb("shell", "cmd", "connectivity", "airplane-mode", "enable")
adb("shell", "svc", "wifi", "disable")
adb("shell", "svc", "data", "disable")
assert adb("shell", "settings", "get", "global", "airplane_mode_on").strip() == "1"
adb("install", sys.argv[1])
assert re.search(r"\bversionCode=1\b", adb("shell", "dumpsys", "package", APP))
adb("logcat", "-c")
adb("shell", "monkey", "-p", APP, "-c", "android.intent.category.LAUNCHER", "1")
wait_for("Age verification")
tap("I am under 18")
wait_for("Access restricted")
tap("Go back")
tap("Birth year")
adb("shell", "input", "text", "1990")
adb("shell", "input", "keyevent", "4")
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
