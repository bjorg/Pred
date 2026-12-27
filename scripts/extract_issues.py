#!/usr/bin/env python3
"""
Fetches issues with 'audio-feedback' and 'audio-exclude' labels from GitHub.
- Compiles open 'audio-exclude' issues into data/exclusions.json.
- Compiles all audio feedback/exclusion issues into data/issues.json.
Can run in GitHub Actions using the GH CLI or GITHUB_TOKEN.
"""

import os
import sys
import json
import re
import subprocess
import urllib.request
from pathlib import Path

def fetch_issues_gh_cli(label=None):
    try:
        cmd = [
            "gh", "issue", "list",
            "--state", "all",
            "--json", "id,number,title,state,updatedAt,comments,url,labels",
            "--limit", "500"
        ]
        if label:
            cmd.extend(["--label", label])
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        return json.loads(result.stdout)
    except Exception as e:
        return None

def fetch_issues_rest_api(label=None):
    repo = os.environ.get("GITHUB_REPOSITORY", "bjorg/Pred")
    token = os.environ.get("GITHUB_TOKEN")
    base_url = f"https://api.github.com/repos/{repo}/issues?state=all&per_page=100"
    if label:
        base_url += f"&labels={label}"

    headers = {
        "Accept": "application/vnd.github.v3+json",
        "User-Agent": "Pred-Audio-Extractor"
    }
    if token:
        headers["Authorization"] = f"token {token}"

    all_items = []
    page = 1
    while True:
        url = f"{base_url}&page={page}"
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                if not data or not isinstance(data, list):
                    break
                for item in data:
                    if "pull_request" in item:
                        continue
                    label_names = [l.get("name") for l in item.get("labels", []) if isinstance(l, dict)]
                    all_items.append({
                        "id": item.get("id"),
                        "number": item.get("number"),
                        "title": item.get("title"),
                        "state": item.get("state"),
                        "updatedAt": item.get("updated_at"),
                        "comments": item.get("comments", 0),
                        "url": item.get("html_url"),
                        "labels": [{"name": n} for n in label_names]
                    })
                if len(data) < 100 or page >= 5:
                    break
                page += 1
        except Exception as e:
            if page == 1:
                return None
            break
    return all_items

def fetch_all_issues():
    # Attempt to fetch all issues without label restriction first
    items = fetch_issues_gh_cli()
    if items is None:
        items = fetch_issues_rest_api()

    # Fallback to fetching by specific labels if unfiltered fetch failed
    if items is None:
        labels = ["audio-feedback", "audio-exclude"]
        issues_by_id = {}
        for label in labels:
            lbl_items = fetch_issues_gh_cli(label)
            if lbl_items is None:
                lbl_items = fetch_issues_rest_api(label)
            if lbl_items:
                for issue in lbl_items:
                    issues_by_id[issue["id"]] = issue
        return list(issues_by_id.values())

    return items

def extract_track_from_title(title):
    # Match bracket pattern e.g. [folder/filename.ogg] or [filename.ogg]
    bracket_match = re.search(r"\[([^\]]+)\]", title)
    if bracket_match:
        return bracket_match.group(1).strip()
    # Fallback to text after colon
    if ":" in title:
        after_colon = title.split(":", 1)[1].strip()
        if after_colon:
            return after_colon.split()[0].strip()
    return ""

def main():
    issues_path = Path("data/issues.json")
    exclusions_path = Path("data/exclusions.json")
    issues_path.parent.mkdir(parents=True, exist_ok=True)

    raw_issues = fetch_all_issues()

    # If network/API failed and files already exist, retain them
    if not raw_issues and issues_path.exists():
        print("No issues fetched; preserving existing data files.")
        return

    processed_issues = []
    open_exclusions = set()

    for issue in raw_issues:
        title = issue.get("title", "")
        track_ref = extract_track_from_title(title)

        label_names = []
        for l in issue.get("labels", []):
            if isinstance(l, dict) and "name" in l:
                label_names.append(l["name"])
            elif isinstance(l, str):
                label_names.append(l)

        is_exclude = "audio-exclude" in label_names or title.lower().startswith("exclude:")
        is_feedback = "audio-feedback" in label_names or title.lower().startswith("audio:")

        # Ignore issues unrelated to audio exclusions or feedback
        if not is_exclude and not is_feedback:
            continue

        issue_type = "exclude" if is_exclude else "feedback"
        state = issue.get("state", "open").lower()

        # If it's an open exclusion issue, mark track as excluded
        if is_exclude and state == "open" and track_ref:
            open_exclusions.add(track_ref)

        processed_issues.append({
            "id": issue.get("id"),
            "number": issue.get("number"),
            "title": title,
            "track": track_ref,
            "type": issue_type,
            "state": state,
            "updatedAt": issue.get("updatedAt"),
            "comments": issue.get("comments", 0),
            "url": issue.get("url")
        })

    # Save data/issues.json
    with open(issues_path, "w", encoding="utf-8") as f:
        json.dump(processed_issues, f, indent=2)

    # If any open exclusions were found, save to data/exclusions.json
    # If none found, write empty list
    with open(exclusions_path, "w", encoding="utf-8") as f:
        json.dump(sorted(open_exclusions), f, indent=2)

    print(f"Extracted {len(processed_issues)} issues -> data/issues.json")
    print(f"Compiled {len(open_exclusions)} open exclusions -> data/exclusions.json")

if __name__ == "__main__":
    main()
