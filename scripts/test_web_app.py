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
    print("[1/7] Checking file existence...")
    required_files = [
        "index.html",
        "styles.css",
        "app.js",
        "data/metadata.json",
        "data/exclusions.json",
        "data/issues.json",
        "scripts/extract_issues.py",
        "scripts/build_upd.py",
        ".github/workflows/release_upd.yml"
    ]
    for f in required_files:
        assert os.path.exists(f), f"Required file missing: {f}"
    print("  ✓ All required files exist.")

def test_html_structure():
    print("[2/6] Checking index.html structure...")
    with open("index.html", "r", encoding="utf-8") as f:
        html = f.read()

    assert "styles.css" in html, "index.html must link to styles.css"
    assert "app.js" in html, "index.html must include app.js"
    assert "overview-container" in html, "index.html must contain overview container"
    assert "sections-container" in html, "index.html must contain sections container"
    assert "search-input" in html, "index.html must contain search input"
    assert "github-auth-modal" in html, "index.html must contain github-auth-modal"
    assert "auth-status-chip" in html, "index.html must contain auth-status-chip"
    print("  ✓ index.html structure verified.")

def test_css_requirements():
    print("[3/6] Checking styles.css requirements...")
    with open("styles.css", "r", encoding="utf-8") as f:
        css = f.read()

    # Verify non-wrapping table cells requirement
    assert "white-space: nowrap" in css, "Table cells must enforce white-space: nowrap"
    # Verify monospace font
    assert "font-mono" in css or "monospace" in css, "Filename cell must use monospace font"
    # Verify play and stop button styles
    assert ".audio-btn" in css, "Audio button class must be styled"
    assert "is-playing" in css, "Playing state must be styled"
    # Verify state management styles
    assert ".badge-retained" in css, "Badge retained class must be styled"
    assert ".modal-backdrop" in css, "Modal backdrop must be styled"
    assert ".unread-dot" in css, "Unread dot must be styled"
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
    # State management & 14-day session cadence
    assert "pred_github_auth_confirmed_at" in js, "app.js must use auth confirmation storage key"
    assert "14 * 24 * 60 * 60 * 1000" in js or "1209600000" in js, "app.js must use 14-day expiry"
    assert "isGitHubAuthConfirmed" in js, "app.js must check 14-day GitHub auth confirmation"
    assert "GITHUB_BRANCH = 'github-app'" in js or "GITHUB_BRANCH = \"github-app\"" in js, "app.js must target github-app branch"
    assert "audio-exclude" in js, "app.js must use audio-exclude label for exclusions"
    assert "handleExcludeAction" in js, "app.js must implement handleExcludeAction"
    assert "handleUndoExclusionAction" in js, "app.js must implement handleUndoExclusionAction"
    assert "handleAddNoteAction" in js, "app.js must implement handleAddNoteAction"
    assert "markNoteAsSeen" in js, "app.js must implement markNoteAsSeen"

    with open("scripts/extract_issues.py", "r", encoding="utf-8") as f:
        extract_code = f.read()
    assert "audio-exclude" in extract_code, "extract_issues.py must extract audio-exclude issues"
    assert "exclusions.json" in extract_code, "extract_issues.py must compile exclusions.json"
    print("  ✓ app.js and extract_issues.py issue-based exclusion logic verified.")

def test_design_doc_requirements():
    print("[6/7] Checking Design.md requirements...")
    with open("Design.md", "r", encoding="utf-8") as f:
        doc = f.read()

    assert "local browser storage" in doc, "Design.md must mention local browser storage"
    assert "collapsed/expanded state" in doc or "collapse" in doc, "Design.md must specify collapse state persistence"
    assert "14 days" in doc or "cookie" in doc, "Design.md must mention cookie expiration cadence"
    print("  ✓ Design.md updated specifications verified.")

def test_upd_builder():
    print("[7/7] Checking .upd package builder and release workflow...")
    # Verify build_upd.py script requirements
    with open("scripts/build_upd.py", "r", encoding="utf-8") as f:
        build_code = f.read()

    assert "pbpp_predator_audio" in build_code, "build_upd.py must use pbpp_predator_audio prefix"
    assert "%Y%m%d%H%M%S" in build_code, "build_upd.py must use yyyyMMddHHmmss timestamp format"
    assert "allowed-audio.json" in build_code, "build_upd.py must reference allowed-audio.json"

    # Verify release_upd.yml workflow
    with open(".github/workflows/release_upd.yml", "r", encoding="utf-8") as f:
        workflow_code = f.read()

    assert "branches:" in workflow_code and "- main" in workflow_code, "Workflow must trigger on main branch"
    assert "gh release create" in workflow_code, "Workflow must create GitHub release"
    assert "scripts/build_upd.py" in workflow_code, "Workflow must execute build_upd.py"
    print("  ✓ .upd package builder and release workflow verified.")

def test_audio_metadata_workflow():
    print("[8/8] Checking audio_metadata.yml and issue extraction logic...")
    with open(".github/workflows/audio_metadata.yml", "r", encoding="utf-8") as f:
        workflow = f.read()

    assert "issues:" in workflow, "audio_metadata.yml must trigger on issues events"
    assert "data/exclusions.json" in workflow, "audio_metadata.yml must stage data/exclusions.json"
    assert "ref: github-app" in workflow, "audio_metadata.yml must check out github-app branch"
    assert "- github-app" in workflow, "audio_metadata.yml must trigger on github-app branch"
    push_section = workflow.split("push:")[1].split("paths:")[0]
    assert "- main" not in push_section, "audio_metadata.yml must not trigger on main branch push"

    # Test title extraction logic from extract_issues
    from extract_issues import extract_track_from_title
    assert extract_track_from_title("Exclude: [Service_Up.ogg]") == "Service_Up.ogg"
    assert extract_track_from_title("Exclude: [Modes/Green_Berets/intro.ogg]") == "Modes/Green_Berets/intro.ogg"
    assert extract_track_from_title("Audio: [Base SFX/shoot.ogg] - Loud") == "Base SFX/shoot.ogg"
    assert extract_track_from_title("Exclude: LeftRightTest.ogg") == "LeftRightTest.ogg"
    print("  ✓ audio_metadata.yml configuration and issue title parsing verified.")

if __name__ == "__main__":
    test_file_existence()
    test_html_structure()
    test_css_requirements()
    test_metadata_consistency()
    test_app_js_logic()
    test_design_doc_requirements()
    test_upd_builder()
    test_audio_metadata_workflow()
    print("\nAll web app and release tests PASSED successfully!")
