"""Build self-contained loopback launchers using the standard Go and Python libraries."""
import argparse
import hashlib
import os
import platform
import plistlib
import shutil
import struct
import subprocess
import tempfile
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
dist.mkdir(exist_ok=True)
parser = argparse.ArgumentParser()
parser.add_argument("target", choices=("macos", "windows", "linux", "all"), nargs="?", default="all")
target = parser.parse_args().target
version = "1.0.0"
artifacts = []


def compile_for(system, arch, output):
    flags = "-s -w -buildid="
    if system == "windows":
        flags += " -H=windowsgui"
    subprocess.run(["go", "build", "-buildvcs=false", "-trimpath", "-ldflags", flags,
                    "-o", str(output), "."], cwd=root, check=True,
                   env=dict(os.environ, CGO_ENABLED="0", GOOS=system, GOARCH=arch))


def universal(thins, output):
    """Combine the untouched Go slices in a big-endian FAT Mach-O container."""
    align = 14
    cursor = 1 << align
    entries = []
    for thin in thins:
        data = thin.read_bytes()
        magic, cpu, subtype, kind = struct.unpack_from("<4I", data)
        if magic != 0xFEEDFACF or kind != 2 or cpu not in (0x0100000C, 0x01000007):
            raise ValueError("Unexpected Mach-O executable")
        entries.append((cpu, subtype, cursor, len(data), align, data))
        cursor = ((cursor + len(data) + (1 << align) - 1) >> align) << align
    if len({entry[0] for entry in entries}) != 2:
        raise ValueError("Machine architectures must differ")
    with output.open("wb") as file:
        file.write(struct.pack(">II", 0xCAFEBABE, len(entries)))
        for entry in entries:
            file.write(struct.pack(">5I", *entry[:5]))
        for entry in entries:
            file.seek(entry[2])
            file.write(entry[5])
    output.chmod(0o755)


def macos():
    app = dist / "CueScope.app"
    with tempfile.TemporaryDirectory(dir=dist) as tmp:
        tmp = Path(tmp)
        bundle = tmp / app.name
        out = bundle / "Contents" / "MacOS" / "CueScope"
        res = bundle / "Contents" / "Resources"
        out.parent.mkdir(parents=True)
        res.mkdir()
        thins = []
        for arch in ("amd64", "arm64"):
            thins.append(tmp / arch)
            compile_for("darwin", arch, thins[-1])
        universal(thins, out)
        shutil.copyfile(root / "packaging" / "CueScope.icns", res / "CueScope.icns")
        info = dict(CFBundleExecutable="CueScope", CFBundleName="CueScope",
                    CFBundleDisplayName="CueScope", CFBundlePackageType="APPL",
                    CFBundleIconFile="CueScope.icns", CFBundleIdentifier="org.cuescope.desktop",
                    CFBundleVersion="1", CFBundleShortVersionString=version,
                    LSMinimumSystemVersion="13.0", LSUIElement=True, NSHighResolutionCapable=True)
        (bundle / "Contents" / "Info.plist").write_bytes(plistlib.dumps(info))
        if platform.system() == "Darwin":
            subprocess.run(["codesign", "--force", "--sign", "-", str(bundle)], check=True)
            subprocess.run(["codesign", "--verify", "--strict", str(bundle)], check=True)
        if app.is_symlink():
            raise ValueError("Refusing to replace symlink")
        if app.exists():
            shutil.rmtree(app)
        shutil.move(str(bundle), str(app))
    archive = dist / "CueScope-macOS-universal.zip"
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for path in sorted(app.rglob("*")):
            if path.is_file():
                z.write(path, path.relative_to(dist))
    artifacts.append(archive)


if target in ("linux", "all"):
    linux = dist / "CueScope-linux-amd64"
    compile_for("linux", "amd64", linux)
    artifacts.append(linux)
if target in ("windows", "all"):
    windows = dist / "CueScope-Windows-x64.exe"
    compile_for("windows", "amd64", windows)
    artifacts.append(windows)
if target in ("macos", "all"):
    macos()
checksums = []
for file in artifacts:
    digest = hashlib.sha256(file.read_bytes()).hexdigest()
    checksums.append(f"{digest}  {file.name}\n")
    print(file, digest)
(dist / "SHA256SUMS").write_text("".join(checksums))
