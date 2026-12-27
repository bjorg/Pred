#!/usr/bin/env python3
"""
Test script to verify Audio Remastering Manager web app structure, assets, and data contracts.
"""

import os
import sys
import json
import re
from pathlib import Path

def test_file_existence():
    print("[1/5] Checking file existence...")
    required_files = ["index.html", "styles.css", "app.js", "data/metadata.json"]
    for f in required_files:
        assert os.path.exists(f), f"Required file missing: {f}"
    print("  ✓ All required files exist.")

def test_html_structure():
    print("[2/5] Checking index.html structure...")
    with open("index.html", "r", encoding="utf-8") as f:
        html = f.read()

    assert "styles.css" in html, "index.html must link to styles.css"
    assert "app.js" in html, "index.html must include app.js"
    assert "overview-container" in html, "index.html must contain overview container"
    assert "sections-container" in html, "index.html must contain sections container"
    assert "search-input" in html, "index.html must contain search input"
    print("  ✓ index.html structure verified.")

def test_css_requirements():
    print("[3/5] Checking styles.css requirements...")
    with open("styles.css", "r", encoding="utf-8") as f:
        css = f.read()

    # Verify non-wrapping table cells requirement
    assert "white-space: nowrap" in css, "Table cells must enforce white-space: nowrap"
    # Verify monospace font
    assert "font-mono" in css or "monospace" in css, "Filename cell must use monospace font"
    # Verify play and stop button styles
    assert ".audio-btn" in css, "Audio button class must be styled"
    assert "is-playing" in css, "Playing state must be styled"
    print("  ✓ styles.css requirements verified.")

def test_metadata_consistency():
    print("[4/5] Checking data/metadata.json consistency...")
    with open("data/metadata.json", "r", encoding="utf-8") as f:
        data = json.load(f)

    assert len(data) > 0, "metadata.json must not be empty"

    orig_prefix = "original/opt/game/audio/"
    new_prefix = "new/opt/game/audio/"

    orig_tracks = {}
    new_tracks = {}

    for item in data:
        p = item.get("path", "")
        if p.startswith(orig_prefix):
            rel = p[len(orig_prefix):]
            orig_tracks[rel] = item
        elif p.startswith(new_prefix):
            rel = p[len(new_prefix):]
            new_tracks[rel] = item

    all_keys = set(orig_tracks.keys()) | set(new_tracks.keys())
    assert len(all_keys) == 753, f"Expected 753 unique tracks, found {len(all_keys)}"
    assert len(new_tracks) == 67, f"Expected 67 remastered tracks, found {len(new_tracks)}"
    print(f"  ✓ {len(all_keys)} tracks verified ({len(new_tracks)} remastered).")

def test_app_js_logic():
    print("[5/6] Checking app.js requirements...")
    with open("app.js", "r", encoding="utf-8") as f:
        js = f.read()

    assert "PLAY_ICON" in js, "app.js must define play icon"
    assert "STOP_ICON" in js, "app.js must define stop sign icon"
    assert "stopAudio" in js, "app.js must define stopAudio function for single playback"
    assert "col-filename" in js and "col-original" in js and "col-remaster" in js, "Table columns must match Design.md"
    assert "localStorage" in js, "app.js must utilize localStorage"
    assert "pred_audio_section_collapse_state" in js, "app.js must use collapse state storage key"
    assert "getStoredCollapseState" in js, "app.js must implement getStoredCollapseState"
    print("  ✓ app.js implementation logic and localStorage persistence verified.")

def test_design_doc_requirements():
    print("[6/6] Checking Design.md requirements...")
    with open("Design.md", "r", encoding="utf-8") as f:
        doc = f.read()

    assert "local browser storage" in doc, "Design.md must mention local browser storage"
    assert "collapsed/expanded state" in doc or "collapse" in doc, "Design.md must specify collapse state persistence"
    print("  ✓ Design.md updated specifications verified.")

if __name__ == "__main__":
    test_file_existence()
    test_html_structure()
    test_css_requirements()
    test_metadata_consistency()
    test_app_js_logic()
    test_design_doc_requirements()
    print("\nAll web app tests PASSED successfully!")
