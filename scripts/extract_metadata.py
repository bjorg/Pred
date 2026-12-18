import os
import sys
import json
import struct
import re
import urllib.parse
from pathlib import Path
from collections import defaultdict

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
            header = f.read(27)
            if len(header) < 27 or header[:4] != b'OggS':
                return {"error": "Invalid Ogg header"}

            _, _, _, stream_serial, seq, crc, segments = struct.unpack('<BBQIIIB', header[4:])
            table = f.read(segments)
            body = f.read(sum(table))

            if len(body) < 29 or body[1:7] != b'vorbis':
                return {"error": "Not a Vorbis audio stream"}

            channels = body[11]
            rate = struct.unpack('<I', body[12:16])[0]
            nom_br = struct.unpack('<I', body[20:24])[0]

            f.seek(0, 2)
            file_size = f.tell()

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
                    if p_serial == stream_serial:
                        p_granule = struct.unpack('<q', page[6:14])[0]
                        if p_granule > 0:
                            last_granule = p_granule
                            break

            duration = (last_granule / rate) if (last_granule and rate > 0) else 0.0

            effective_bitrate = nom_br
            if effective_bitrate == 0 and duration > 0:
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

def generate_markdown(metadata_list, markdown_file):
    """
    Generates AudioFiles.md organized by folder, comparing original and new assets.
    """
    # Separate original vs new files by stripping base path up to /opt/game/audio/
    orig_map = {}
    new_map = {}

    for item in metadata_list:
        path = item["path"]
        if "original/opt/game/audio" in path:
            rel = path.split("original/opt/game/audio/", 1)[-1]
            orig_map[rel] = item
        elif "new/opt/game/audio" in path:
            rel = path.split("new/opt/game/audio/", 1)[-1]
            new_map[rel] = item

    all_keys = sorted(set(orig_map.keys()) | set(new_map.keys()))

    # Group by relative folder
    folders = defaultdict(list)
    for k in all_keys:
        parent = str(Path(k).parent)
        folders[parent].append(k)

    total_both = sum(1 for k in all_keys if k in orig_map and k in new_map)
    total_orig_only = sum(1 for k in all_keys if k in orig_map and k not in new_map)
    total_new_only = sum(1 for k in all_keys if k in new_map and k not in orig_map)

    def folder_name(f):
        return "Root Diagnostic & Service" if f == "." else f

    def folder_anchor(f):
        clean = folder_name(f).lower()
        clean = re.sub(r'[^a-z0-9]+', '-', clean).strip('-')
        return clean

    lines = []
    lines.append("# Audio Files Index\n")
    lines.append("A complete catalog of audio assets in the `Pred` pinball sound library.")
    lines.append("Files in `new/` provide high-fidelity (~500 kbps) remastered overlays for the baseline `original/` assets.\n")

    lines.append("## Overview")
    lines.append(f"- **Total Unique Tracks:** {len(all_keys)}")
    lines.append(f"- **Remastered Overlay (in `new/` & `original/`):** {total_both} tracks (🟢 `Both`)")
    lines.append(f"- **Baseline Only (in `original/`):** {total_orig_only} tracks (⚪ `Original`)")
    if total_new_only > 0:
        lines.append(f"- **New Only (in `new/`):** {total_new_only} tracks (🔵 `New Only`)")
    lines.append("")

    lines.append("### Directory Quick Links")
    lines.append("| Directory | Tracks | Remastered | Original Only |")
    lines.append("| :--- | :---: | :---: | :---: |")

    for folder in sorted(folders.keys()):
        keys = folders[folder]
        both_count = sum(1 for k in keys if k in orig_map and k in new_map)
        orig_count = sum(1 for k in keys if k in orig_map and k not in new_map)
        title = folder_name(folder)
        anchor = folder_anchor(folder)
        remaster_badge = f"🟢 **{both_count}**" if both_count > 0 else "—"
        lines.append(f"| [{title}](#{anchor}) | {len(keys)} | {remaster_badge} | {orig_count} |")

    lines.append("\n---\n")

    for folder in sorted(folders.keys()):
        keys = folders[folder]
        title = folder_name(folder)
        both_count = sum(1 for k in keys if k in orig_map and k in new_map)
        orig_count = sum(1 for k in keys if k in orig_map and k not in new_map)

        tag = f"{len(keys)} tracks"
        if both_count > 0:
            tag += f" • 🟢 {both_count} remastered • ⚪ {orig_count} original only"
        else:
            tag += " • ⚪ all baseline original"

        lines.append("## " + title)
        lines.append(f"*{tag}*\n")
        lines.append("| Filename | Status | <nobr>Original Audio</nobr> | <nobr>Remastered Audio (New)</nobr> |")
        lines.append("| :--- | :---: | :--- | :--- |")

        for k in keys:
            fn = Path(k).name
            o = orig_map.get(k)
            n = new_map.get(k)

            o_dur = o.get("duration_formatted", "—") if o else "—"
            o_br = f"{o['bitrate_kbps']}&nbsp;kbps" if (o and o.get("bitrate_kbps")) else "—"
            n_dur = n.get("duration_formatted", "—") if n else "—"
            n_br = f"{n['bitrate_kbps']}&nbsp;kbps" if (n and n.get("bitrate_kbps")) else "—"

            o_play = f"[▶️]({urllib.parse.quote(o['path'], safe='/')}?raw=true)&nbsp;" if o else ""
            n_play = f"[▶️]({urllib.parse.quote(n['path'], safe='/')}?raw=true)&nbsp;" if n else ""

            if n and o:
                status = "<nobr>🟢&nbsp;Both</nobr>"
                orig_col = f"<nobr>{o_play}{o_dur}&nbsp;·&nbsp;{o_br}</nobr>"
                new_col = f"<nobr>{n_play}{n_dur}&nbsp;·&nbsp;{n_br}</nobr>"
            elif n:
                status = "<nobr>🔵&nbsp;New&nbsp;Only</nobr>"
                orig_col = "—"
                new_col = f"<nobr>{n_play}{n_dur}&nbsp;·&nbsp;{n_br}</nobr>"
            else:
                status = "<nobr>⚪&nbsp;Original</nobr>"
                orig_col = f"<nobr>{o_play}{o_dur}&nbsp;·&nbsp;{o_br}</nobr>"
                new_col = "—"

            lines.append(f"| `{fn}` | {status} | {orig_col} | {new_col} |")

        lines.append("")

    output_path = Path(markdown_file)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    print(f"Saved markdown catalog to: {markdown_file}")

def scan_directories(directories, json_output, markdown_output):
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

    if json_output:
        json_path = Path(json_output)
        json_path.parent.mkdir(parents=True, exist_ok=True)
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(metadata_list, f, indent=2)
        print(f"Saved metadata JSON for {len(metadata_list)} files to: {json_output}")

    if markdown_output:
        generate_markdown(metadata_list, markdown_output)

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Extract OGG Vorbis metadata across audio folders.")
    parser.add_argument("--json", default="data/metadata.json", help="Path to output JSON file")
    parser.add_argument("--markdown", default="AudioFiles.md", help="Path to output Markdown file")
    parser.add_argument("--dirs", nargs="+", default=["new", "original"], help="Directories to scan")
    args = parser.parse_args()

    scan_directories(args.dirs, args.json, args.markdown)
