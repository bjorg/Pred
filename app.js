/**
 * Audio Remastering Manager
 * Core Application Logic
 */

(function () {
  'use strict';

  // Constants & Storage
  const STORAGE_KEY_COLLAPSE = 'pred_audio_section_collapse_state';

  // State
  let metadataList = [];
  let processedData = null;
  let currentAudio = null;
  let currentBtn = null;
  let isSearching = false;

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

  // SVG Icons
  const PLAY_ICON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;
  const STOP_ICON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86L7.86 2zM16 16V8H8v8h8z"/></svg>`;
  const CHEVRON_ICON = `<svg class="chevron-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>`;

  /**
   * LocalStorage helpers for persisting section collapse state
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
   * Format bytes to human readable format
   */
  function formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  /**
   * Format folder display name
   */
  function getFolderName(folder) {
    return folder === '.' ? 'Root Diagnostic & Service' : folder;
  }

  /**
   * Generate valid HTML anchor ID from folder name
   */
  function getFolderAnchorId(folder) {
    const clean = getFolderName(folder).toLowerCase();
    return 'section-' + clean.replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  }

  /**
   * Process metadata into grouped folders and comparison maps
   */
  function processMetadata(data) {
    const origMap = new Map();
    const newMap = new Map();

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

    const allKeys = Array.from(new Set([...origMap.keys(), ...newMap.keys()])).sort();
    const folders = new Map();

    for (const rel of allKeys) {
      const lastSlash = rel.lastIndexOf('/');
      const folder = lastSlash === -1 ? '.' : rel.substring(0, lastSlash);
      const filename = lastSlash === -1 ? rel : rel.substring(lastSlash + 1);

      if (!folders.has(folder)) {
        folders.set(folder, []);
      }

      folders.get(folder).push({
        filename,
        relPath: rel,
        orig: origMap.get(rel) || null,
        remaster: newMap.get(rel) || null
      });
    }

    // Sort folders alphabetically, keeping Root Diagnostic & Service first
    const sortedFolders = Array.from(folders.keys()).sort((a, b) => {
      if (a === '.') return -1;
      if (b === '.') return 1;
      return a.localeCompare(b);
    });

    let totalRemastered = 0;
    for (const rel of allKeys) {
      if (newMap.has(rel)) {
        totalRemastered++;
      }
    }

    return {
      allKeys,
      folders,
      sortedFolders,
      totalTracks: allKeys.length,
      totalRemastered,
      totalOriginalOnly: allKeys.length - totalRemastered
    };
  }

  /**
   * Render overview navigation and statistics
   */
  function renderOverview(processed) {
    const pct = processed.totalTracks > 0
      ? ((processed.totalRemastered / processed.totalTracks) * 100).toFixed(1)
      : 0;

    let navItemsHtml = '';
    for (const folder of processed.sortedFolders) {
      const items = processed.folders.get(folder);
      const remasteredCount = items.filter(i => i.remaster !== null).length;
      const totalCount = items.length;
      const anchorId = getFolderAnchorId(folder);
      const folderTitle = getFolderName(folder);

      const remasterClass = remasteredCount > 0 ? 'count-badge remastered' : 'count-badge remastered zero';

      navItemsHtml += `
        <a href="#${anchorId}" class="nav-item" data-folder="${folder}">
          <span class="nav-folder-name" title="${folderTitle}">${folderTitle}</span>
          <div class="nav-counts">
            <span class="count-badge total" title="Total tracks">${totalCount}</span>
            <span class="${remasterClass}" title="Remastered tracks">${remasteredCount > 0 ? '🟢 ' + remasteredCount : '—'}</span>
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
              <span class="stat-sub">(${pct}%)</span>
            </div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Baseline Only</div>
            <div class="stat-value">${processed.totalOriginalOnly}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Audio Folders</div>
            <div class="stat-value">${processed.sortedFolders.length}</div>
          </div>
        </div>

        <div class="progress-container">
          <div class="progress-header">
            <span>Remastering Progress</span>
            <span><strong>${processed.totalRemastered}</strong> of ${processed.totalTracks} complete (${pct}%)</span>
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

    // Intercept clicks on nav-item to expand details if collapsed
    overviewContainer.querySelectorAll('.nav-item').forEach(link => {
      link.addEventListener('click', (e) => {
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
   * Render all folder sections and audio comparison tables
   */
  function renderSections(processed) {
    const collapseState = getStoredCollapseState();
    let sectionsHtml = '';

    for (const folder of processed.sortedFolders) {
      const items = processed.folders.get(folder);
      const totalCount = items.length;
      const remasteredCount = items.filter(i => i.remaster !== null).length;
      const anchorId = getFolderAnchorId(folder);
      const folderTitle = getFolderName(folder);

      // Restore collapse state: default to open unless explicitly false in storage
      const isOpen = collapseState[folder] !== undefined ? collapseState[folder] : true;
      const openAttr = isOpen ? 'open' : '';

      const statClass = remasteredCount > 0 ? 'folder-stat remastered-active' : 'folder-stat';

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

        // Remaster column
        let remasterCell = '<span class="empty-cell">—</span>';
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
        }

        rowsHtml += `
          <tr data-filename="${item.filename.toLowerCase()}">
            <td class="filename-cell">${item.filename}</td>
            <td class="col-original">${origCell}</td>
            <td class="col-remaster">${remasterCell}</td>
          </tr>
        `;
      }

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
                <span class="${statClass}">${remasteredCount > 0 ? '🟢 ' + remasteredCount + ' remastered' : '⚪ baseline'}</span>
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

    // Attach toggle listeners on each details element to persist collapse state
    sectionsContainer.querySelectorAll('details').forEach(details => {
      details.addEventListener('toggle', () => {
        if (isSearching) return; // Do not overwrite stored preferences during search filtering
        const folder = details.getAttribute('data-folder');
        if (folder) {
          setSectionCollapse(folder, details.open);
        }
      });
    });

    // Attach click listeners to all audio play buttons using delegation
    sectionsContainer.querySelectorAll('.audio-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleAudioToggle(btn);
      });
    });
  }

  /**
   * Handle Play / Stop audio toggling
   */
  function handleAudioToggle(btn) {
    const src = btn.getAttribute('data-src');
    const name = btn.getAttribute('data-name');
    const type = btn.getAttribute('data-type');

    // If clicking the currently playing button, stop it
    if (currentBtn === btn) {
      stopAudio();
      return;
    }

    // Stop previous audio playback immediately
    stopAudio();

    // Start playing new audio
    const audio = new Audio(encodeURI(src));
    currentAudio = audio;
    currentBtn = btn;

    btn.classList.add('is-playing');
    btn.innerHTML = STOP_ICON;
    btn.title = `Stop ${name}`;

    const tr = btn.closest('tr');
    if (tr) tr.classList.add('row-playing');

    showMiniPlayer(name, type);

    audio.addEventListener('ended', () => {
      stopAudio();
    });

    audio.addEventListener('error', (e) => {
      console.error('Audio playback error:', e);
      stopAudio();
    });

    audio.play().catch(err => {
      console.warn('Audio play request interrupted:', err);
      stopAudio();
    });
  }

  /**
   * Stop current audio playback and reset UI state
   */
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

  /**
   * Mini Player HUD
   */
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
      // Restore user-saved collapse state when search query is cleared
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
        if (details) details.open = true; // Auto-expand matching sections during search
      } else {
        section.style.display = 'none';
      }
    }
  }

  /**
   * Expand / Collapse All sections
   */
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

  /**
   * Back to top button scroll detection
   */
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

  /**
   * Initialize Application
   */
  async function init() {
    try {
      const response = await fetch('data/metadata.json');
      if (!response.ok) {
        throw new Error(`Failed to load metadata: ${response.status} ${response.statusText}`);
      }

      metadataList = await response.json();
      processedData = processMetadata(metadataList);

      renderOverview(processedData);
      renderSections(processedData);
    } catch (err) {
      console.error('Initialization error:', err);
      overviewContainer.innerHTML = '';
      sectionsContainer.innerHTML = `
        <div class="error-box">
          <h3 style="color: #ef4444; margin-bottom: 0.5rem;">Failed to load audio metadata</h3>
          <p>${err.message}</p>
          <p style="margin-top: 1rem; font-size: 0.8rem; color: var(--text-dim);">
            Please ensure <code>data/metadata.json</code> is accessible.
          </p>
        </div>
      `;
    }
  }

  // Run on page load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
