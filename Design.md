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
