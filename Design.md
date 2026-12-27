# Design Document

This app is used to manage the incremental remastering of .ogg audio files.

The app is hosted using GitHub Pages. All operations should be completed by either using JavaScript in the browser, local browser storage, and by integrating with the GitHub API. There should be no additional server-side capabilities required in its implementation.

## View

The app layout should be compact and optimized for convenient eye-scanning.

The top of the page should act as an overview and navigation help. It should show links to each section with the count of original and remastered files in each.

The audio files are grouped together into sections that correspond to the folders they occur in. Folders without any audio files are omitted. Each section lists the number of files it contains and the number of remastered files.

The section also contains a table with the following columns:
* `Filename`: The original filename using a fixed-width font.
* `Original`: A play icon and the metadata about the original file.
* `Remaster`: A play icon and the metadata about the remastered file.

The contents of the table cells should never wrap.

The play icon acts as a button to play the corresponding .ogg file in the browser without navigating away. While a file plays, the corresponding play icon changes to a stop sign. Only one file can be played at any given point in time. Playing another file while one is already plays immediately stops the current playback, changes the icon back, and starts the playback of the most recently pressed play icon.

The title of each section should have an option to collapse it so that its table is hidden until clicked again. The collapsed/expanded state of each section is remembered across reloads using local browser storage.

## Folders

* `original/`: this folder contains the original audio files to be converted.
* `new/`: this folder contains the replacement files. It mimics the same folder structure as the `original/` folder but only contains the replacement files.
* `data/`: this folder contains data stored by the app.
* `scripts/`: this folder contains any scripts to run the app.

## Actions

The metadata is automatically refreshed via GitHub Action whenever new audio files are committed. The metadata includes the duration, bitrate, and byte size of each audio file. 

## State Management

The application manages two types of extended state using a combination of GitHub and local browser storage. Because this is a static site, actions that modify global state require the user to interact with GitHub.

**Authentication Reminder:** Before making the "Exclude" or "Add Note" actions available, the UI prompts the user to confirm they are logged into GitHub, as these actions rely on opening GitHub issues. This confirmation is remembered in local browser storage with a timestamp and is only required as often as GitHub expires their standard login session cookie (14 days). During this 14-day window, the user is not prompted again.

### 1. "Excluded" (Exclusions)
Users can mark an original file as "Excluded" to indicate it does not need a remaster.
*   **Action:** Clicking an "Exclude" button in the app opens a new browser tab with a pre-filled GitHub Issue titled `Exclude: [relPath]` and labeled `audio-exclude`.
*   **Undo Action:** The UI links directly to the open exclusion issue on GitHub. Closing the issue undoes the exclusion, reopening the track for remastering.
*   **Global State (Action-Baked):** A GitHub Action periodically extracts all open issues with the `audio-exclude` label and compiles them directly into `data/exclusions.json`. Casual users never edit JSON files or create pull requests manually.
*   **Display:** Excluded files display a badge (e.g., "Original Retained") in the Remaster column instead of an empty indicator, and they count toward the total completion progress in the overview.

### 2. Audio Notes & Feedback
Users can attach notes or feedback to specific audio files leveraging GitHub Issues.
*   **Action:** Clicking an "Add Note" button opens a new tab to create a GitHub Issue with a pre-filled title (e.g., `Audio: [filename.ogg]`) and a specific label (e.g., `audio-feedback`).
*   **Global State (Action-Baked):** A GitHub Action periodically fetches all open/closed issues with the `audio-feedback` label and compiles them into a static `data/issues.json` file. This avoids runtime API rate limits for unauthenticated visitors.
*   **Display:** The UI maps these issues to the corresponding audio file rows. It displays a note count and indicates if the issue is resolved (closed on GitHub).
*   **Local Unread State:** The app uses local browser storage to save a map of Issue IDs to their last-seen timestamps. When `data/issues.json` is loaded, the app compares the issue's last update time against the local storage timestamp. New or updated issues trigger an "Unread Note" indicator on the row, which bubbles up to the folder navigation links at the top of the page. Clicking the note marks it as read in local storage.
 
