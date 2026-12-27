#!/usr/bin/env python3
"""
Predator Audio Package Builder (.upd)
Packages custom audio assets into a verified PinballBrothers .upd update archive.
Includes unique yyyyMMddHHmmss timestamp suffix.
"""

import os
import sys
import json
import gzip
import hashlib
import io
import pathlib
import tarfile
import argparse
from datetime import datetime, timezone

def generate_timestamp():
    """Generates UTC timestamp in yyyyMMddHHmmss format."""
    return datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")

def build_upd_package(audio_dir, allowed_json_path, output_dir, prefix="pbpp_predator_audio", timestamp=None):
    audio_path = pathlib.Path(audio_dir).resolve()
    allowed_path = pathlib.Path(allowed_json_path).resolve()
    out_path = pathlib.Path(output_dir).resolve()

    if not audio_path.exists():
        raise FileNotFoundError(f"Audio directory not found: {audio_path}")
    if not allowed_path.exists():
        raise FileNotFoundError(f"Allowed audio database not found: {allowed_path}")

    allowed = json.loads(allowed_path.read_text(encoding="utf-8"))

    entries = {}
    for p in sorted(audio_path.rglob("*")):
        if p.is_symlink() or (hasattr(p, "is_junction") and p.is_junction()):
            raise ValueError(f"Linked files/folders are not supported: {p}")
        if not p.is_file():
            continue

        name = "opt/game/audio/" + p.relative_to(audio_path).as_posix()
        if name not in allowed:
            raise ValueError(f"Unknown sound filename or folder: {name}")

        data = p.read_bytes()
        if not data.startswith(b"OggS") or b"\x01vorbis" not in data[:512]:
            raise ValueError(f"This is not a valid Ogg Vorbis file: {name}")

        entries[name] = data

    if not entries:
        raise ValueError(f"No OGG files found in audio directory: {audio_path}")

    if not timestamp:
        timestamp = generate_timestamp()

    out_path.mkdir(parents=True, exist_ok=True)
    package_name = f"{prefix}_{timestamp}.upd"
    output_file = out_path / package_name
    partial_file = output_file.with_suffix(".upd.partial")
    expected = {n: hashlib.sha256(d).hexdigest() for n, d in entries.items()}

    try:
        # Build Gzip-compressed GNU tar archive
        with partial_file.open("wb") as raw:
            with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0, compresslevel=6) as gz:
                with tarfile.open(fileobj=gz, mode="w|", format=tarfile.GNU_FORMAT) as archive:
                    for name, data in entries.items():
                        meta = allowed[name]
                        m = tarfile.TarInfo(name)
                        m.size = len(data)
                        m.mode = meta["mode"]
                        m.uid = meta["uid"]
                        m.gid = meta["gid"]
                        m.uname = meta["uname"]
                        m.gname = meta["gname"]
                        m.mtime = 0
                        archive.addfile(m, io.BytesIO(data))

        # Exhaustive verification of archive content and digests
        actual = {}
        with tarfile.open(partial_file, "r:gz") as archive:
            for m in archive:
                meta = allowed.get(m.name)
                if not m.isfile() or m.name in actual or m.name not in expected:
                    raise ValueError(f"Unexpected archive entry: {m.name}")
                if (m.mode, m.uid, m.gid) != (meta["mode"], meta["uid"], meta["gid"]):
                    raise ValueError(f"Archive file permissions do not match for: {m.name}")
                actual[m.name] = hashlib.sha256(archive.extractfile(m).read()).hexdigest()

        if actual != expected:
            raise ValueError("Archive digest verification failed.")

        # Atomic rename to final output
        partial_file.replace(output_file)

        # Generate sha256 checksum file
        digest = hashlib.sha256(output_file.read_bytes()).hexdigest()
        sha256_file = output_file.with_suffix(".upd.sha256")
        sha256_file.write_text(f"{digest}  {output_file.name}\n", encoding="ascii")

        # Generate manifest file-list.json
        manifest = [{"path": n, "bytes": len(entries[n]), "sha256": expected[n]} for n in entries]
        manifest_file = out_path / "file-list.json"
        manifest_file.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

        print("=" * 60)
        print("BUILD OK - .upd package built and verified successfully")
        print("=" * 60)
        print(f"Package File : {output_file}")
        print(f"Checksum File: {sha256_file}")
        print(f"Manifest File: {manifest_file}")
        print(f"Audio Files  : {len(entries)}")
        print(f"SHA-256      : {digest}")
        print(f"Timestamp    : {timestamp}")

        # Export outputs if running in GitHub Actions
        github_output = os.environ.get("GITHUB_OUTPUT")
        if github_output:
            with open(github_output, "a", encoding="utf-8") as f:
                f.write(f"package_name={package_name}\n")
                f.write(f"package_path={output_file}\n")
                f.write(f"sha256_path={sha256_file}\n")
                f.write(f"manifest_path={manifest_file}\n")
                f.write(f"timestamp={timestamp}\n")
                f.write(f"file_count={len(entries)}\n")
                f.write(f"sha256_digest={digest}\n")

        return {
            "package_name": package_name,
            "package_path": str(output_file),
            "sha256_path": str(sha256_file),
            "manifest_path": str(manifest_file),
            "timestamp": timestamp,
            "file_count": len(entries),
            "sha256": digest
        }

    finally:
        if partial_file.exists():
            partial_file.unlink()

def main():
    parser = argparse.ArgumentParser(description="Build Predator pinball .upd audio package.")
    parser.add_argument("--audio-dir", default="new/opt/game/audio", help="Directory containing audio files to package")
    parser.add_argument("--allowed", default="Predator-Audio-Creator-v1.1/allowed-audio.json", help="Path to allowed-audio.json")
    parser.add_argument("--output-dir", default="output", help="Directory to store built package")
    parser.add_argument("--prefix", default="pbpp_predator_audio", help="Package filename prefix")
    parser.add_argument("--timestamp", default=None, help="Explicit yyyyMMddHHmmss timestamp (default: auto-generate UTC)")

    args = parser.parse_args()

    try:
        build_upd_package(
            audio_dir=args.audio_dir,
            allowed_json_path=args.allowed,
            output_dir=args.output_dir,
            prefix=args.prefix,
            timestamp=args.timestamp
        )
    except Exception as e:
        print(f"BUILD FAILED: {e}", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
