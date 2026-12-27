/**
 * Audio Remastering Manager
 * Core Application Logic with State Management & GitHub Issues Integration
 */

(function () {
  'use strict';

  // Storage Keys & Constants
  const STORAGE_KEY_COLLAPSE = 'pred_audio_section_collapse_state';
  const STORAGE_KEY_AUTH = 'pred_github_auth_confirmed_at';
  const STORAGE_KEY_NOTES_SEEN = 'pred_audio_notes_seen';
  const GITHUB_SESSION_EXPIRY_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
  const GITHUB_REPO = 'bjorg/Pred';
  const GITHUB_BRANCH = 'github-app';

  // State
  let metadataList = [];
  let exclusionsList = [];
  let issuesList = [];
  let processedData = null;
  let currentAudio = null;
  let currentBtn = null;
  let isSearching = false;
  let pendingAuthAction = null;

  // DOM Elements
  const overviewContainer = document.getElementById('overview-container');
  const sectionsContainer = document.getElementById('sections-container');
  const searchInput = document.getElementById('search-input');
  const btnExpandAll = document.getElementById('btn-expand-all');
  const btnCollapseAll = document.getElementById('btn-collapse-all');
  const miniPlayerBar = document.getElementById('mini-player-bar');
  const miniPlayerTitle = document.getElementById('mini-player-title');
  const miniPlayerBadge = document.getElementById('mini-player-badge');
  const miniPlayerStopBtn = document.getElementById('mini-player-stop');
  const btnBackToTop = document.getElementById('btn-back-to-top');

  // Modal Elements
  const authModal = document.getElementById('github-auth-modal');
  const authCloseBtn = document.getElementById('modal-close-btn');
  const authCancelBtn = document.getElementById('modal-cancel-btn');
  const authConfirmBtn = document.getElementById('modal-confirm-btn');
  const authRecheckBtn = document.getElementById('auth-recheck-btn');

  // SVG Icons
  const PLAY_ICON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;
  const STOP_ICON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86L7.86 2zM16 16V8H8v8h8z"/></svg>`;
  const CHEVRON_ICON = `<svg class="chevron-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>`;

  /**
   * GitHub Authentication Session Management (14-Day Cadence)
   */
  function isGitHubAuthConfirmed() {
    const stored = localStorage.getItem(STORAGE_KEY_AUTH);
    if (!stored) return false;
    const age = Date.now() - parseInt(stored, 10);
    return age < GITHUB_SESSION_EXPIRY_MS;
  }

  function setGitHubAuthConfirmed() {
    localStorage.setItem(STORAGE_KEY_AUTH, Date.now().toString());
    updateAuthStatusChip();
  }

  function updateAuthStatusChip() {
    const dot = document.getElementById('auth-dot');
    const text = document.getElementById('auth-status-text');
    const stored = localStorage.getItem(STORAGE_KEY_AUTH);

    if (stored) {
      const age = Date.now() - parseInt(stored, 10);
      const remainingMs = GITHUB_SESSION_EXPIRY_MS - age;
      if (remainingMs > 0) {
        const daysRemaining = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
        if (dot) dot.className = 'auth-dot confirmed';
        if (text) text.textContent = `GitHub: Confirmed (~${daysRemaining}d remaining)`;
        return;
      }
    }

    if (dot) dot.className = 'auth-dot';
    if (text) text.textContent = 'GitHub: Login Not Confirmed';
  }

  function requireGitHubAuth(actionDescription, onConfirmed) {
    if (isGitHubAuthConfirmed()) {
      onConfirmed();
      return;
    }

    pendingAuthAction = onConfirmed;
    const descEl = document.getElementById('modal-action-desc');
    if (descEl) descEl.textContent = actionDescription;
    if (authModal) authModal.hidden = false;
  }

  function closeAuthModal() {
    if (authModal) authModal.hidden = true;
    pendingAuthAction = null;
  }

  /**
   * Section Collapse Persistence
   */
  function getStoredCollapseState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_COLLAPSE);
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      console.warn('Could not read collapse state from localStorage:', e);
      return {};
    }
  }

  function saveStoredCollapseState(state) {
    try {
      localStorage.setItem(STORAGE_KEY_COLLAPSE, JSON.stringify(state));
    } catch (e) {
      console.warn('Could not save collapse state to localStorage:', e);
    }
  }

  function setSectionCollapse(folderKey, isOpen) {
    const state = getStoredCollapseState();
    state[folderKey] = isOpen;
    saveStoredCollapseState(state);
  }

  /**
   * Audio Feedback Notes Seen Persistence
   */
  function getSeenNotesState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_NOTES_SEEN);
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  }

  function markNoteAsSeen(issueId, updatedAt) {
    const seen = getSeenNotesState();
    seen[issueId] = updatedAt;
    try {
      localStorage.setItem(STORAGE_KEY_NOTES_SEEN, JSON.stringify(seen));
    } catch (e) {}

    // Refresh UI badges
    if (processedData) {
      renderOverview(processedData);
      renderSections(processedData);
    }
  }

  function hasUnreadNotes(issues) {
    if (!issues || issues.length === 0) return false;
    const seen = getSeenNotesState();
    return issues.some(issue => {
      const lastSeen = seen[issue.id];
      if (!lastSeen) return true;
      return new Date(issue.updatedAt) > new Date(lastSeen);
    });
  }

  /**
   * Formatting Helpers
   */
  function formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  function getFolderName(folder) {
    return folder === '.' ? 'Root Diagnostic & Service' : folder;
  }

  function getFolderAnchorId(folder) {
    const clean = getFolderName(folder).toLowerCase();
    return 'section-' + clean.replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  }

  /**
   * Process Metadata, Exclusions, and GitHub Issues
   */
  function processMetadata(data, exclusions, issues) {
    const origMap = new Map();
    const newMap = new Map();
    const exclusionsSet = new Set(exclusions || []);

    const ORIG_PREFIX = 'original/opt/game/audio/';
    const NEW_PREFIX = 'new/opt/game/audio/';

    for (const item of data) {
      if (item.path.startsWith(ORIG_PREFIX)) {
        const rel = item.path.substring(ORIG_PREFIX.length);
        origMap.set(rel, item);
      } else if (item.path.startsWith(NEW_PREFIX)) {
        const rel = item.path.substring(NEW_PREFIX.length);
        newMap.set(rel, item);
      }
    }

    // Map issues by track relPath and filename
    const issuesMap = new Map();
    for (const issue of (issues || [])) {
      const key = issue.track || issue.filename;
      if (!key) continue;
      if (!issuesMap.has(key)) {
        issuesMap.set(key, []);
      }
      issuesMap.get(key).push(issue);
    }

    const allKeys = Array.from(new Set([...origMap.keys(), ...newMap.keys()])).sort();
    const folders = new Map();

    for (const rel of allKeys) {
      const lastSlash = rel.lastIndexOf('/');
      const folder = lastSlash === -1 ? '.' : rel.substring(0, lastSlash);
      const filename = lastSlash === -1 ? rel : rel.substring(lastSlash + 1);

      if (!folders.has(folder)) {
        folders.set(folder, []);
      }

      // Check for matching issues by relative path or filename
      const allTrackIssues = issuesMap.get(rel) || issuesMap.get(filename) || [];

      // Separate feedback issues from exclude issues
      const feedbackIssues = allTrackIssues.filter(i => i.type !== 'exclude' && !i.title.toLowerCase().startsWith('exclude:'));
      const excludeIssues = allTrackIssues.filter(i => i.type === 'exclude' || i.title.toLowerCase().startsWith('exclude:'));

      // Check if there is an active open exclusion issue or if present in exclusions.json
      const openExclusionIssue = excludeIssues.find(i => i.state === 'open') || null;
      const isExcluded = openExclusionIssue !== null || exclusionsSet.has(rel) || exclusionsSet.has(filename);

      folders.get(folder).push({
        filename,
        relPath: rel,
        orig: origMap.get(rel) || null,
        remaster: newMap.get(rel) || null,
        isExcluded,
        exclusionIssue: openExclusionIssue || excludeIssues[0] || null,
        issues: feedbackIssues
      });
    }

    const sortedFolders = Array.from(folders.keys()).sort((a, b) => {
      if (a === '.') return -1;
      if (b === '.') return 1;
      return a.localeCompare(b);
    });

    let totalRemastered = 0;
    let totalExcluded = 0;

    for (const folder of sortedFolders) {
      const items = folders.get(folder);
      for (const item of items) {
        if (item.remaster !== null) {
          totalRemastered++;
        } else if (item.isExcluded) {
          totalExcluded++;
        }
      }
    }

    const totalCompleted = totalRemastered + totalExcluded;

    return {
      allKeys,
      folders,
      sortedFolders,
      totalTracks: allKeys.length,
      totalRemastered,
      totalExcluded,
      totalCompleted,
      totalPending: allKeys.length - totalCompleted
    };
  }

  /**
   * Render Overview Navigation and Statistics
   */
  function renderOverview(processed) {
    const pct = processed.totalTracks > 0
      ? ((processed.totalCompleted / processed.totalTracks) * 100).toFixed(1)
      : 0;

    let navItemsHtml = '';
    for (const folder of processed.sortedFolders) {
      const items = processed.folders.get(folder);
      const remasteredCount = items.filter(i => i.remaster !== null).length;
      const excludedCount = items.filter(i => i.remaster === null && i.isExcluded).length;
      const totalCount = items.length;
      const anchorId = getFolderAnchorId(folder);
      const folderTitle = getFolderName(folder);

      // Check if folder has any unread notes
      const folderHasUnread = items.some(i => hasUnreadNotes(i.issues));

      const remasterBadge = remasteredCount > 0
        ? `<span class="count-badge remastered" title="Remastered tracks">🟢 ${remasteredCount}</span>`
        : `<span class="count-badge remastered zero">—</span>`;

      const excludedBadge = excludedCount > 0
        ? `<span class="count-badge" style="background: rgba(14, 165, 233, 0.15); color: #38bdf8;" title="Excluded">🛡️ ${excludedCount}</span>`
        : '';

      const unreadIndicator = folderHasUnread
        ? `<span class="nav-unread-dot" title="Folder contains unread notes">🔴</span>`
        : '';

      navItemsHtml += `
        <a href="#${anchorId}" class="nav-item" data-folder="${folder}">
          <span class="nav-folder-name" title="${folderTitle}">${folderTitle}${unreadIndicator}</span>
          <div class="nav-counts">
            <span class="count-badge total" title="Total tracks">${totalCount}</span>
            ${remasterBadge}
            ${excludedBadge}
          </div>
        </a>
      `;
    }

    overviewContainer.innerHTML = `
      <div class="overview-card">
        <div class="stat-grid">
          <div class="stat-box">
            <div class="stat-label">Total Tracks</div>
            <div class="stat-value">${processed.totalTracks}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Remastered</div>
            <div class="stat-value highlight-green">
              ${processed.totalRemastered}
              <span class="stat-sub">(${((processed.totalRemastered / processed.totalTracks) * 100).toFixed(1)}%)</span>
            </div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Original Retained</div>
            <div class="stat-value" style="color: #38bdf8;">
              ${processed.totalExcluded}
              <span class="stat-sub">(${((processed.totalExcluded / processed.totalTracks) * 100).toFixed(1)}%)</span>
            </div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Pending Action</div>
            <div class="stat-value">${processed.totalPending}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Total Folders</div>
            <div class="stat-value">${processed.sortedFolders.length}</div>
          </div>
        </div>

        <div class="progress-container">
          <div class="progress-header">
            <span>Overall Catalog Completion (Remastered + Retained)</span>
            <span><strong>${processed.totalCompleted}</strong> of ${processed.totalTracks} addressed (${pct}%)</span>
          </div>
          <div class="progress-bar-bg">
            <div class="progress-bar-fill" style="width: ${pct}%"></div>
          </div>
        </div>

        <div class="nav-section">
          <div class="nav-title">
            <span>Directory Quick Navigation</span>
            <span style="font-size: 0.7rem; font-weight: normal; color: var(--text-dim);">Jump directly to section</span>
          </div>
          <div class="nav-grid">
            ${navItemsHtml}
          </div>
        </div>
      </div>
    `;

    overviewContainer.querySelectorAll('.nav-item').forEach(link => {
      link.addEventListener('click', () => {
        const targetId = link.getAttribute('href').substring(1);
        const targetElem = document.getElementById(targetId);
        if (targetElem) {
          const details = targetElem.querySelector('details');
          if (details) details.open = true;
        }
      });
    });
  }

  /**
   * Render Folder Sections and Comparison Tables
   */
  function renderSections(processed) {
    const collapseState = getStoredCollapseState();
    let sectionsHtml = '';

    for (const folder of processed.sortedFolders) {
      const items = processed.folders.get(folder);
      const totalCount = items.length;
      const remasteredCount = items.filter(i => i.remaster !== null).length;
      const excludedCount = items.filter(i => i.remaster === null && i.isExcluded).length;
      const anchorId = getFolderAnchorId(folder);
      const folderTitle = getFolderName(folder);

      const isOpen = collapseState[folder] !== undefined ? collapseState[folder] : true;
      const openAttr = isOpen ? 'open' : '';

      let rowsHtml = '';
      for (const item of items) {
        // Original column
        let origCell = '<span class="empty-cell">—</span>';
        if (item.orig) {
          const dur = item.orig.duration_formatted || `${item.orig.duration_seconds || 0}s`;
          const br = item.orig.bitrate_kbps ? `${item.orig.bitrate_kbps} kbps` : '—';
          const size = formatBytes(item.orig.file_size_bytes);
          const fullPath = item.orig.path;

          origCell = `
            <div class="meta-content">
              <button class="audio-btn" data-src="${fullPath}" data-name="${item.filename}" data-type="original" title="Play Original">
                ${PLAY_ICON}
              </button>
              <div class="meta-info">
                <span class="meta-duration">${dur}</span>
                <span class="meta-bitrate">· ${br}</span>
                <span class="meta-size">· ${size}</span>
              </div>
            </div>
          `;
        }

        // Remaster column with GitHub Issues-Based Exclusion & Undo logic
        let remasterCell = '';
        if (item.remaster) {
          const dur = item.remaster.duration_formatted || `${item.remaster.duration_seconds || 0}s`;
          const br = item.remaster.bitrate_kbps ? `${item.remaster.bitrate_kbps} kbps` : '—';
          const size = formatBytes(item.remaster.file_size_bytes);
          const fullPath = item.remaster.path;

          remasterCell = `
            <div class="meta-content">
              <button class="audio-btn" data-src="${fullPath}" data-name="${item.filename}" data-type="remaster" title="Play Remastered">
                ${PLAY_ICON}
              </button>
              <div class="meta-info">
                <span class="meta-duration">${dur}</span>
                <span class="meta-bitrate high-quality">· ${br}</span>
                <span class="meta-size">· ${size}</span>
              </div>
            </div>
          `;
        } else if (item.isExcluded) {
          const issueUrl = item.exclusionIssue ? item.exclusionIssue.url : `https://github.com/${GITHUB_REPO}/issues?q=${encodeURIComponent('is:issue is:open label:audio-exclude "' + item.relPath + '"')}`;
          remasterCell = `
            <div class="meta-content">
              <span class="badge-retained" title="Original file marked as Excluded">🛡️ Original Retained</span>
              <button class="action-btn undo-btn" data-action="undo-exclusion" data-track="${item.relPath}" data-url="${issueUrl}" title="Undo Exclude: Close this issue on GitHub to reopen for remastering">
                Undo
              </button>
            </div>
          `;
        } else {
          remasterCell = `
            <div class="meta-content">
              <span class="empty-cell">—</span>
              <button class="action-btn exclude-btn" data-action="exclude" data-track="${item.relPath}" data-filename="${item.filename}" title="Mark as Excluded: Open a GitHub issue to retain original audio">
                Exclude
              </button>
            </div>
          `;
        }

        // Notes & Feedback Badges
        let notesHtml = '';
        const trackHasUnread = hasUnreadNotes(item.issues);
        const unreadDot = trackHasUnread ? `<span class="unread-dot" title="Unread note"></span>` : '';

        if (item.issues.length > 0) {
          const firstIssue = item.issues[0];
          const isResolved = item.issues.every(i => i.state === 'closed');
          const statusClass = isResolved ? 'resolved' : 'open';
          const statusText = isResolved
            ? `💬 ${item.issues.length} (Resolved)`
            : `💬 ${item.issues.length} Note${item.issues.length > 1 ? 's' : ''}`;

          notesHtml = `
            <div class="note-container">
              ${unreadDot}
              <a href="${firstIssue.url}" target="_blank" rel="noopener" class="note-badge ${statusClass}" data-action="view-note" data-issue-id="${firstIssue.id}" data-issue-updated="${firstIssue.updatedAt}" title="${firstIssue.title}">
                ${statusText}
              </a>
              <button class="action-btn note-btn" data-action="add-note" data-track="${item.relPath}" data-filename="${item.filename}" title="Add new feedback note on GitHub Issues">
                +
              </button>
            </div>
          `;
        } else {
          notesHtml = `
            <button class="action-btn note-btn muted" data-action="add-note" data-track="${item.relPath}" data-filename="${item.filename}" title="Add feedback note on GitHub Issues">
              💬 Add Note
            </button>
          `;
        }

        rowsHtml += `
          <tr data-filename="${item.filename.toLowerCase()}">
            <td class="filename-cell">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;">
                <span>${item.filename}</span>
                ${notesHtml}
              </div>
            </td>
            <td class="col-original">${origCell}</td>
            <td class="col-remaster">${remasterCell}</td>
          </tr>
        `;
      }

      const statusTag = remasteredCount > 0
        ? `🟢 ${remasteredCount} remastered`
        : '⚪ baseline';

      const excludedTag = excludedCount > 0
        ? ` • 🛡️ ${excludedCount} retained`
        : '';

      sectionsHtml += `
        <section id="${anchorId}" class="folder-section" data-folder="${folder.toLowerCase()}">
          <details ${openAttr} data-folder="${folder}">
            <summary class="folder-summary">
              <div class="folder-title-group">
                ${CHEVRON_ICON}
                <span class="folder-name">${folderTitle}</span>
              </div>
              <div class="folder-meta">
                <span class="folder-stat">${totalCount} files</span>
                <span class="folder-stat">${statusTag}${excludedTag}</span>
              </div>
            </summary>
            <div class="table-wrapper">
              <table class="audio-table">
                <thead>
                  <tr>
                    <th class="col-filename">Filename</th>
                    <th class="col-original">Original</th>
                    <th class="col-remaster">Remaster</th>
                  </tr>
                </thead>
                <tbody>
                  ${rowsHtml}
                </tbody>
              </table>
            </div>
          </details>
        </section>
      `;
    }

    sectionsContainer.innerHTML = sectionsHtml;

    // Attach listeners
    sectionsContainer.querySelectorAll('details').forEach(details => {
      details.addEventListener('toggle', () => {
        if (isSearching) return;
        const folder = details.getAttribute('data-folder');
        if (folder) setSectionCollapse(folder, details.open);
      });
    });

    sectionsContainer.querySelectorAll('.audio-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleAudioToggle(btn);
      });
    });

    // Delegate Exclude, Undo, and Note actions
    sectionsContainer.querySelectorAll('[data-action]').forEach(el => {
      el.addEventListener('click', (e) => {
        const action = el.getAttribute('data-action');
        if (action === 'exclude') {
          e.preventDefault();
          const track = el.getAttribute('data-track');
          const filename = el.getAttribute('data-filename');
          handleExcludeAction(track, filename);
        } else if (action === 'undo-exclusion') {
          e.preventDefault();
          const track = el.getAttribute('data-track');
          const url = el.getAttribute('data-url');
          handleUndoExclusionAction(track, url);
        } else if (action === 'add-note') {
          e.preventDefault();
          const track = el.getAttribute('data-track');
          const filename = el.getAttribute('data-filename');
          handleAddNoteAction(track, filename);
        } else if (action === 'view-note') {
          const issueId = el.getAttribute('data-issue-id');
          const updatedAt = el.getAttribute('data-issue-updated');
          if (issueId && updatedAt) {
            markNoteAsSeen(issueId, updatedAt);
          }
        }
      });
    });
  }

  /**
   * Action Handlers with 14-Day Login Confirmation Cadence
   */
  function handleExcludeAction(track, filename) {
    requireGitHubAuth('opening a GitHub issue to mark this file as Excluded', () => {
      const title = encodeURIComponent(`Exclude: [${track}]`);
      const labels = encodeURIComponent('audio-exclude');
      const body = encodeURIComponent(
        `### Exclude from Remastering\n` +
        `- **Track:** \`${track}\`\n` +
        `- **Filename:** \`${filename || track.split('/').pop()}\`\n\n` +
        `### Rationale:\n` +
        `Original audio file quality is sufficient and no remaster is needed.\n\n` +
        `*(Closing this issue will automatically reopen the track for remastering.)*`
      );
      const url = `https://github.com/${GITHUB_REPO}/issues/new?title=${title}&labels=${labels}&body=${body}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    });
  }

  function handleUndoExclusionAction(track, issueUrl) {
    requireGitHubAuth('closing the exclusion issue on GitHub', () => {
      const url = issueUrl || `https://github.com/${GITHUB_REPO}/issues?q=${encodeURIComponent('is:issue is:open label:audio-exclude "' + track + '"')}`;
      window.open(url, '_blank', 'noopener,noreferrer');
      alert(`Opening the GitHub issue for "${track}".\n\nTo undo the exclusion and reopen this track for remastering, simply click "Close issue" on GitHub!`);
    });
  }

  function handleAddNoteAction(track, filename) {
    requireGitHubAuth('creating an audio feedback issue on GitHub', () => {
      const title = encodeURIComponent(`Audio: [${track}] - `);
      const labels = encodeURIComponent('audio-feedback');
      const body = encodeURIComponent(
        `### Audio File Feedback\n` +
        `- **Track:** \`${track}\`\n` +
        `- **Filename:** \`${filename}\`\n\n` +
        `### Feedback & Notes:\n` +
        `<!-- Describe audio issues, remaster requests, or sound adjustments here -->\n`
      );
      const url = `https://github.com/${GITHUB_REPO}/issues/new?title=${title}&labels=${labels}&body=${body}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    });
  }

  /**
   * Audio Playback Engine
   */
  function handleAudioToggle(btn) {
    const src = btn.getAttribute('data-src');
    const name = btn.getAttribute('data-name');
    const type = btn.getAttribute('data-type');

    if (currentBtn === btn) {
      stopAudio();
      return;
    }

    stopAudio();

    const audio = new Audio(encodeURI(src));
    currentAudio = audio;
    currentBtn = btn;

    btn.classList.add('is-playing');
    btn.innerHTML = STOP_ICON;
    btn.title = `Stop ${name}`;

    const tr = btn.closest('tr');
    if (tr) tr.classList.add('row-playing');

    showMiniPlayer(name, type);

    audio.addEventListener('ended', stopAudio);
    audio.addEventListener('error', (e) => {
      console.error('Audio playback error:', e);
      stopAudio();
    });

    audio.play().catch(err => {
      console.warn('Playback interrupted:', err);
      stopAudio();
    });
  }

  function stopAudio() {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }

    if (currentBtn) {
      currentBtn.classList.remove('is-playing');
      currentBtn.innerHTML = PLAY_ICON;
      const name = currentBtn.getAttribute('data-name') || '';
      const type = currentBtn.getAttribute('data-type') || 'audio';
      currentBtn.title = `Play ${type === 'remaster' ? 'Remastered' : 'Original'}: ${name}`;

      const tr = currentBtn.closest('tr');
      if (tr) tr.classList.remove('row-playing');
      currentBtn = null;
    }

    hideMiniPlayer();
  }

  function showMiniPlayer(name, type) {
    if (!miniPlayerBar) return;
    miniPlayerTitle.textContent = name;
    miniPlayerBadge.textContent = type === 'remaster' ? 'Remastered' : 'Original';
    miniPlayerBadge.className = `mini-player-badge badge-${type}`;
    miniPlayerBar.classList.add('active');
  }

  function hideMiniPlayer() {
    if (!miniPlayerBar) return;
    miniPlayerBar.classList.remove('active');
  }

  if (miniPlayerStopBtn) {
    miniPlayerStopBtn.addEventListener('click', stopAudio);
  }

  /**
   * Search / Filter Handler
   */
  function handleSearch(query) {
    const q = query.trim().toLowerCase();
    isSearching = q.length > 0;
    const sections = sectionsContainer.querySelectorAll('.folder-section');

    if (!q) {
      const state = getStoredCollapseState();
      for (const section of sections) {
        section.style.display = '';
        const details = section.querySelector('details');
        const folder = details?.getAttribute('data-folder');
        if (details && folder) {
          details.open = state[folder] !== undefined ? state[folder] : true;
        }
        const rows = section.querySelectorAll('tbody tr');
        for (const row of rows) row.style.display = '';
      }
      return;
    }

    for (const section of sections) {
      const folderName = section.getAttribute('data-folder');
      const rows = section.querySelectorAll('tbody tr');
      let visibleRowsCount = 0;

      const folderMatches = folderName.includes(q);

      for (const row of rows) {
        const filename = row.getAttribute('data-filename');
        if (folderMatches || filename.includes(q)) {
          row.style.display = '';
          visibleRowsCount++;
        } else {
          row.style.display = 'none';
        }
      }

      if (visibleRowsCount > 0) {
        section.style.display = '';
        const details = section.querySelector('details');
        if (details) details.open = true;
      } else {
        section.style.display = 'none';
      }
    }
  }

  // Toolbar & Global Events
  if (btnExpandAll) {
    btnExpandAll.addEventListener('click', () => {
      const state = getStoredCollapseState();
      sectionsContainer.querySelectorAll('details').forEach(d => {
        d.open = true;
        const folder = d.getAttribute('data-folder');
        if (folder) state[folder] = true;
      });
      saveStoredCollapseState(state);
    });
  }

  if (btnCollapseAll) {
    btnCollapseAll.addEventListener('click', () => {
      const state = getStoredCollapseState();
      sectionsContainer.querySelectorAll('details').forEach(d => {
        d.open = false;
        const folder = d.getAttribute('data-folder');
        if (folder) state[folder] = false;
      });
      saveStoredCollapseState(state);
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      handleSearch(e.target.value);
    });
  }

  if (btnBackToTop) {
    window.addEventListener('scroll', () => {
      if (window.scrollY > 400) {
        btnBackToTop.classList.add('visible');
      } else {
        btnBackToTop.classList.remove('visible');
      }
    });

    btnBackToTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // Modal Events
  if (authCloseBtn) authCloseBtn.addEventListener('click', closeAuthModal);
  if (authCancelBtn) authCancelBtn.addEventListener('click', closeAuthModal);
  if (authConfirmBtn) {
    authConfirmBtn.addEventListener('click', () => {
      setGitHubAuthConfirmed();
      const action = pendingAuthAction;
      closeAuthModal();
      if (action) action();
    });
  }

  if (authRecheckBtn) {
    authRecheckBtn.addEventListener('click', () => {
      requireGitHubAuth('confirming your login session', () => {
        alert('GitHub login confirmation refreshed for 14 days!');
      });
    });
  }

  /**
   * Application Initialization
   */
  async function init() {
    updateAuthStatusChip();

    try {
      // Fetch metadata, exclusions, and issues in parallel
      const [metaResp, exclResp, issuesResp] = await Promise.all([
        fetch('data/metadata.json'),
        fetch('data/exclusions.json').catch(() => null),
        fetch('data/issues.json').catch(() => null)
      ]);

      if (!metaResp.ok) {
        throw new Error(`Failed to load metadata: ${metaResp.status}`);
      }

      metadataList = await metaResp.json();
      exclusionsList = (exclResp && exclResp.ok) ? await exclResp.json() : [];
      issuesList = (issuesResp && issuesResp.ok) ? await issuesResp.json() : [];

      processedData = processMetadata(metadataList, exclusionsList, issuesList);

      renderOverview(processedData);
      renderSections(processedData);
    } catch (err) {
      console.error('Initialization error:', err);
      overviewContainer.innerHTML = '';
      sectionsContainer.innerHTML = `
        <div class="error-box">
          <h3 style="color: #ef4444; margin-bottom: 0.5rem;">Failed to load audio catalog</h3>
          <p>${err.message}</p>
          <p style="margin-top: 1rem; font-size: 0.8rem; color: var(--text-dim);">
            Please ensure <code>data/metadata.json</code> is accessible.
          </p>
        </div>
      `;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
