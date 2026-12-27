#!/usr/bin/env python3
"""
Fetches issues with the 'audio-feedback' label from GitHub and compiles them into data/issues.json.
Can run in GitHub Actions using the GH CLI or GITHUB_TOKEN.
"""

import os
import sys
import json
import subprocess
import urllib.request
from pathlib import Path

def fetch_issues_gh_cli():
    try:
        cmd = [
            "gh", "issue", "list",
            "--label", "audio-feedback",
            "--state", "all",
            "--json", "id,number,title,state,updatedAt,comments,url",
            "--limit", "500"
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        raw_issues = json.loads(result.stdout)
        return raw_issues
    except Exception as e:
        print(f"gh CLI extraction failed or unavailable: {e}")
        return None

def fetch_issues_rest_api():
    repo = os.environ.get("GITHUB_REPOSITORY", "bjorg/Pred")
    token = os.environ.get("GITHUB_TOKEN")
    url = f"https://api.github.com/repos/{repo}/issues?labels=audio-feedback&state=all&per_page=100"

    headers = {
        "Accept": "application/vnd.github.v3+json",
        "User-Agent": "Pred-Audio-Extractor"
    }
    if token:
        headers["Authorization"] = f"token {token}"

    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            formatted = []
            for item in data:
                # Exclude pull requests (GitHub API returns PRs in issues endpoint)
                if "pull_request" in item:
                    continue
                formatted.append({
                    "id": item.get("id"),
                    "number": item.get("number"),
                    "title": item.get("title"),
                    "state": item.get("state"),
                    "updatedAt": item.get("updated_at"),
                    "comments": item.get("comments", 0),
                    "url": item.get("html_url")
                })
            return formatted
    except Exception as e:
        print(f"REST API extraction failed: {e}")
        return None

def main():
    output_path = Path("data/issues.json")
    output_path.parent.mkdir(parents=True, exist_ok=True)

    issues = fetch_issues_gh_cli()
    if issues is None:
        issues = fetch_issues_rest_api()

    if issues is None:
        if output_path.exists():
            print("Could not fetch latest issues; preserving existing data/issues.json.")
            return
        issues = []

    # Parse audio track association from issue title
    # Expected title pattern: "Audio: [relPath or filename] - Description"
    processed_issues = []
    for issue in issues:
        title = issue.get("title", "")
        track_ref = ""
        # Match pattern "Audio: filename.ogg" or "Audio: [filename.ogg]" or "Audio: folder/filename.ogg"
        if "audio:" in title.lower():
            after_audio = title.split(":", 1)[1].strip()
            # Extract first word or brackets
            if after_audio.startswith("[") and "]" in after_audio:
                track_ref = after_audio[1:after_audio.index("]")].strip()
            else:
                track_ref = after_audio.split()[0].strip()

        processed_issues.append({
            "id": issue.get("id"),
            "number": issue.get("number"),
            "title": title,
            "track": track_ref,
            "state": issue.get("state"),
            "updatedAt": issue.get("updatedAt"),
            "comments": issue.get("comments", 0),
            "url": issue.get("url")
        })

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(processed_issues, f, indent=2)

    print(f"Saved {len(processed_issues)} issues to {output_path}")

if __name__ == "__main__":
    main()
