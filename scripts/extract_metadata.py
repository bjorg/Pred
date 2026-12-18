import os
import sys
import json
import struct
from pathlib import Path

def parse_ogg_vorbis(file_path):
    """
    Parses an Ogg Vorbis file without external dependencies to extract:
    - Duration in seconds (via granule position of the final Vorbis page)
    - Channels
    - Sample rate (Hz)
    - Nominal bitrate (bps)
    """
    try:
        with open(file_path, 'rb') as f:
            # First page must start with 'OggS' and contain Vorbis identification packet
            header = f.read(27)
            if len(header) < 27 or header[:4] != b'OggS':
                return {"error": "Invalid Ogg header"}

            # Unpack Ogg header: magic(4), version(1), header_type(1), granule(8), serial(4), seq(4), crc(4), segments(1)
            _, _, _, stream_serial, seq, crc, segments = struct.unpack('<BBQIIIB', header[4:])
            table = f.read(segments)
            body = f.read(sum(table))

            if len(body) < 29 or body[1:7] != b'vorbis':
                return {"error": "Not a Vorbis audio stream"}

            # Vorbis Identification Header layout:
            # 1 byte packet type (0x01)
            # 6 bytes "vorbis"
            # 4 bytes vorbis_version
            # 1 byte audio_channels
            # 4 bytes audio_sample_rate
            # 4 bytes bitrate_maximum
            # 4 bytes bitrate_nominal
            # 4 bytes bitrate_minimum
            channels = body[11]
            rate = struct.unpack('<I', body[12:16])[0]
            nom_br = struct.unpack('<I', body[20:24])[0]

            # Find the last page matching the stream serial to get the final granule position (total samples)
            f.seek(0, 2)
            file_size = f.tell()

            # Search backwards for Ogg pages (up to 128KB from end of file)
            search_size = min(file_size, 131072)
            f.seek(file_size - search_size)
            tail = f.read(search_size)

            last_granule = None
            pos = len(tail)
            while True:
                pos = tail.rfind(b'OggS', 0, pos)
                if pos == -1:
                    break

                page = tail[pos:]
                if len(page) >= 27:
                    p_serial = struct.unpack('<I', page[14:18])[0]
                    # Check if page belongs to the same stream serial
                    if p_serial == stream_serial:
                        p_granule = struct.unpack('<q', page[6:14])[0]
                        # Granule position of -1 means page contains no packet finish
                        if p_granule > 0:
                            last_granule = p_granule
                            break

            duration = (last_granule / rate) if (last_granule and rate > 0) else 0.0

            effective_bitrate = nom_br
            if effective_bitrate == 0 and duration > 0:
                # Estimate average bitrate from file size
                effective_bitrate = int((file_size * 8) / duration)

            return {
                "duration_seconds": round(duration, 3),
                "duration_formatted": f"{int(duration // 60):02d}:{duration % 60:06.3f}",
                "bitrate_bps": effective_bitrate,
                "bitrate_kbps": round(effective_bitrate / 1000, 1) if effective_bitrate else None,
                "sample_rate_hz": rate,
                "channels": channels,
                "file_size_bytes": file_size
            }
    except Exception as e:
        return {"error": str(e)}

def get_audio_metadata(file_path):
    info = parse_ogg_vorbis(file_path)
    base_info = {
        "path": str(file_path),
        "filename": os.path.basename(file_path),
    }
    base_info.update(info)
    return base_info

def scan_directories(directories, output_file):
    metadata_list = []
    repo_root = Path.cwd()

    for dir_path in directories:
        p = Path(dir_path)
        if not p.exists():
            print(f"Directory not found: {dir_path}")
            continue

        print(f"Scanning '{dir_path}'...")
        for file in sorted(p.rglob("*.ogg")):
            try:
                rel_path = file.relative_to(repo_root)
            except ValueError:
                rel_path = file

            metadata = get_audio_metadata(file)
            metadata["path"] = str(rel_path)
            metadata_list.append(metadata)

    output_path = Path(output_file)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(metadata_list, f, indent=2)

    print(f"Successfully processed {len(metadata_list)} files.")
    print(f"Saved metadata to: {output_file}")

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Extract OGG Vorbis metadata across audio folders.")
    parser.add_argument("--output", default="data/metadata.json", help="Path to output JSON file")
    parser.add_argument("--dirs", nargs="+", default=["new", "original"], help="Directories to scan")
    args = parser.parse_args()

    scan_directories(args.dirs, args.output)
