"""Read SDK metadata from a completed IPA without extracting or changing it.

This checks SDK provenance and signature presence, not signature trust or device behavior.
"""
import argparse
import hashlib
import json
import plistlib
import re
import struct
import zipfile


def sdk_major(value):
    match = re.fullmatch(r"iphoneos(\d+)(?:\.\d+)*", value or "")
    if not match:
        raise ValueError("Missing or unrecognized iPhoneOS SDK metadata")
    return int(match[1])


def macho_slices(binary):
    if binary[:4] in (b"\xca\xfe\xba\xbe", b"\xca\xfe\xba\xbf"):
        wide = binary[3] == 0xbf
        count = struct.unpack_from(">I", binary, 4)[0]
        if not 0 < count <= 16:
            raise ValueError("Invalid universal executable")
        for index in range(count):
            offset = 8 + index * (32 if wide else 20)
            start, size = struct.unpack_from(">QQ" if wide else ">II", binary, offset + 8)
            yield binary[start:start + size]
    else:
        yield binary


def executable_sdk(binary):
    if binary[:4] != b"\xcf\xfa\xed\xfe":
        raise ValueError("Expected a little-endian 64-bit iOS executable")
    count, command_bytes = struct.unpack_from("<II", binary, 16)
    end = 32 + command_bytes
    if end > len(binary):
        raise ValueError("Invalid Mach-O command table")
    offset, sdk, signed = 32, None, False
    for _ in range(count):
        command, size = struct.unpack_from("<II", binary, offset)
        if size < 8 or offset + size > end:
            raise ValueError("Invalid Mach-O load command")
        if command == 0x32:  # LC_BUILD_VERSION
            platform, _minimum, sdk_value = struct.unpack_from("<III", binary, offset + 8)
            if platform != 2:
                raise ValueError("Executable was not built for physical iOS devices")
            sdk = [sdk_value >> 16, (sdk_value >> 8) & 255, sdk_value & 255]
        if command == 0x1d:  # LC_CODE_SIGNATURE
            start, length = struct.unpack_from("<II", binary, offset + 8)
            signed = length > 0 and start + length <= len(binary)
        offset += size
    if sdk is None or not signed:
        raise ValueError("Missing executable SDK metadata or code signature")
    return sdk


def inspect(path, minimum_sdk=27):
    with zipfile.ZipFile(path) as archive:
        plists = [name for name in archive.namelist()
                  if name.startswith("Payload/") and name.endswith(".app/Info.plist")
                  and name.count("/") == 2]
        if len(plists) != 1:
            raise ValueError("Expected exactly one top-level application")
        info = plistlib.loads(archive.read(plists[0]))
        app_root = plists[0].removesuffix("Info.plist")
        executable = archive.read(app_root + info["CFBundleExecutable"])
        sdks = [executable_sdk(part) for part in macho_slices(executable)]
        if info.get("CFBundleIdentifier") != "ai.motivefx.app":
            raise ValueError("Unexpected application bundle identifier")
        if sdk_major(info.get("DTSDKName")) < minimum_sdk or any(sdk[0] < minimum_sdk for sdk in sdks):
            raise ValueError(f"IPA requires iPhoneOS SDK {minimum_sdk}+ in both plist and executable")
        if int(info.get("DTXcode", "0")) < 2700:
            raise ValueError("IPA requires Xcode 27+")
        scene = info.get("UIApplicationSceneManifest", {}).get("UISceneConfigurations", {})
        delegates = scene.get("UIWindowSceneSessionRoleApplication", [])
        if not any(item.get("UISceneDelegateClassName") == "EXExpoAppSceneDelegate" for item in delegates):
            raise ValueError("Missing SDK 57 scene delegate required on iOS 27")
        if app_root + "_CodeSignature/CodeResources" not in archive.namelist():
            raise ValueError("Missing application signature resources")
        result = {key: info.get(key) for key in (
            "CFBundleIdentifier", "CFBundleShortVersionString", "CFBundleVersion",
            "DTSDKName", "DTSDKBuild", "DTXcode", "DTXcodeBuild", "MinimumOSVersion")}
        result["executableSDKs"] = sdks
        result["sceneDelegate"] = "EXExpoAppSceneDelegate"
        result["codeSignaturePresent"] = True
    with open(path, "rb") as artifact:
        result["sha256"] = hashlib.file_digest(artifact, "sha256").hexdigest()
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ipa")
    args = parser.parse_args()
    try:
        print(json.dumps(inspect(args.ipa), indent=2))
    except (ValueError, KeyError, struct.error, zipfile.BadZipFile) as error:
        parser.exit(1, f"iOS artifact verification failed: {error}\n")
