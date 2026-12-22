/* Folio v2 — Library Organization, Series Grouping, Reading Stats, Storage Manager & Full .folio Vault Backup */
(function () {
  'use strict';

  const STATS_KEY = 'folio_reading_stats_v1';

  function getApp() {
    return window.FolioApp;
  }

  function todayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function loadStats() {
    try {
      const raw = localStorage.getItem(STATS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          parsed.days = parsed.days || {};
          return parsed;
        }
      }
    } catch (e) {}
    return { days: {}, totalMinutes: 0, totalPages: 0 };
  }

  function saveStats(stats) {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch (e) {}
  }

  function recordPagesRead(count) {
    const n = Math.max(1, Math.min(50, Number(count) || 1));
    const stats = loadStats();
    const key = todayKey();
    stats.days[key] = stats.days[key] || { pages: 0, minutes: 0 };
    stats.days[key].pages += n;
    stats.totalPages = (stats.totalPages || 0) + n;
    saveStats(stats);
  }

  function recordReadingMinutes(mins) {
    const m = Number(mins) || 0;
    if (m <= 0) return;
    const stats = loadStats();
    const key = todayKey();
    stats.days[key] = stats.days[key] || { pages: 0, minutes: 0 };
    stats.days[key].minutes += m;
    stats.totalMinutes = (stats.totalMinutes || 0) + m;
    saveStats(stats);
  }

  function computeStreak(stats) {
    let streak = 0;
    const d = new Date();
    for (let i = 0; i < 365; i++) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${day}`;
      const entry = stats.days && stats.days[key];
      if (entry && (entry.pages > 0 || entry.minutes > 0)) {
        streak++;
      } else if (i > 0) {
        break;
      }
      d.setDate(d.getDate() - 1);
    }
    return streak;
  }

  // Active reading session timer (ticks every 60s while any reader is open)
  let readingTimerInterval = null;
  function startReadingTimer() {
    stopReadingTimer();
    readingTimerInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        recordReadingMinutes(1);
      }
    }, 60000);
  }
  function stopReadingTimer() {
    if (readingTimerInterval) {
      clearInterval(readingTimerInterval);
      readingTimerInterval = null;
    }
  }

  // ==================== SHELVES & SERIES ====================
  function ensureDefaultShelves() {
    const app = getApp();
    if (!app) return [];
    if (!Array.isArray(app.state.settings.shelves) || app.state.settings.shelves.length === 0) {
      app.state.settings.shelves = ['Manga', 'Study', 'Novels', 'Favorites'];
      app.saveSettings();
    }
    return app.state.settings.shelves;
  }

  function renderShelfBar() {
    const app = getApp();
    const bar = document.getElementById('shelfBar');
    if (!app || !bar) return;
    const shelves = ensureDefaultShelves();
    const activeShelf = app.state.activeShelf || 'all';

    const pillCls = (active) =>
      active
        ? 'h-8 px-3 rounded-full text-xs font-semibold whitespace-nowrap transition btn-accent shadow-sm'
        : 'h-8 px-3 rounded-full text-xs font-medium whitespace-nowrap transition surface border text-sub hover:text-main';

    let html = `<button type="button" data-shelf="all" class="${pillCls(activeShelf === 'all')}">All Shelves</button>`;
    shelves.forEach((sh) => {
      const count = app.state.items.filter((it) => it.shelf === sh).length;
      html += `<button type="button" data-shelf="${app.escapeHtml(sh)}" class="${pillCls(activeShelf === sh)}">${app.escapeHtml(sh)}${count ? ` <span class="opacity-70">(${count})</span>` : ''}</button>`;
    });
    html += `<button type="button" id="addShelfInlineBtn" class="h-8 px-2.5 rounded-full text-xs font-medium whitespace-nowrap subtle text-sub hover:text-main inline-flex items-center gap-1"><i data-lucide="folder-plus" class="w-3.5 h-3.5"></i><span>New Shelf</span></button>`;

    bar.innerHTML = html;
    bar.querySelectorAll('[data-shelf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        app.state.activeShelf = btn.getAttribute('data-shelf');
        renderShelfBar();
        app.renderLibrary();
      });
    });

    const addBtn = document.getElementById('addShelfInlineBtn');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        const name = prompt('New shelf name (e.g. Textbooks, Comics, Research):');
        if (!name || !name.trim()) return;
        const clean = name.trim().slice(0, 32);
        const list = ensureDefaultShelves();
        if (!list.includes(clean)) {
          list.push(clean);
          app.saveSettings();
          renderShelfBar();
          populateShelfSelects();
          app.showToast(`Created shelf "${clean}"`);
        }
      });
    }
    app.refreshIcons();
  }

  function populateShelfSelects() {
    const app = getApp();
    if (!app) return;
    const shelves = ensureDefaultShelves();
    ['editBookShelfInput', 'pdfShelfInput'].forEach((id) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      const prev = sel.value;
      sel.innerHTML = '<option value="">No Shelf</option>' + shelves.map((s) => `<option value="${app.escapeHtml(s)}">${app.escapeHtml(s)}</option>`).join('');
      if (prev) sel.value = prev;
    });
  }

  // ==================== SERIES GROUPING & NEXT VOLUME ====================
  function getNextVolumeInSeries(currentItem) {
    const app = getApp();
    if (!app || !currentItem || !currentItem.series) return null;
    const seriesName = currentItem.series.trim().toLowerCase();
    const vols = app.state.items
      .filter((it) => it.series && it.series.trim().toLowerCase() === seriesName)
      .sort((a, b) => (Number(a.volume) || 9999) - (Number(b.volume) || 9999) || a.title.localeCompare(b.title));
    const idx = vols.findIndex((v) => v.id === currentItem.id);
    if (idx >= 0 && idx + 1 < vols.length) return vols[idx + 1];
    return null;
  }

  function updateNextVolumeBanner(currentItem, currentPage, totalPages) {
    const banner = document.getElementById('nextVolumeBanner');
    if (!banner) return;
    const nextVol = getNextVolumeInSeries(currentItem);
    if (nextVol && totalPages > 0 && currentPage >= totalPages) {
      document.getElementById('nextVolumeTitle').textContent = nextVol.title;
      banner.classList.remove('hidden');
      const btn = document.getElementById('nextVolumeGoBtn');
      if (btn) {
        btn.onclick = () => {
          banner.classList.add('hidden');
          getApp().openBook(nextVol.id);
        };
      }
    } else {
      banner.classList.add('hidden');
    }
  }

  function openSeriesModal(seriesName) {
    const app = getApp();
    const modal = document.getElementById('seriesModal');
    if (!app || !modal) return;
    const vols = app.state.items
      .filter((it) => it.series && it.series.trim().toLowerCase() === seriesName.trim().toLowerCase())
      .sort((a, b) => (Number(a.volume) || 9999) - (Number(b.volume) || 9999) || a.title.localeCompare(b.title));

    document.getElementById('seriesModalTitle').textContent = seriesName;
    document.getElementById('seriesModalSub').textContent = `${vols.length} volume${vols.length === 1 ? '' : 's'}`;
    const listEl = document.getElementById('seriesVolumeList');

    listEl.innerHTML = vols.map((v) => {
      const pct = app.computePercent(v);
      const volBadge = v.volume ? `Vol. ${v.volume}` : (v.type || 'pdf').toUpperCase();
      return `
        <div class="surface border rounded-xl p-3 flex items-center gap-3">
          ${app.renderCoverMarkup(v, true)}
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-1.5 mb-0.5">
              <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold subtle text-sub">${app.escapeHtml(volBadge)}</span>
              <span class="text-xs font-semibold text-main truncate">${app.escapeHtml(v.title)}</span>
            </div>
            <p class="text-[11px] text-muted-c mb-1.5">${app.escapeHtml(app.formatProgressLabel(v))} · ${pct}%</p>
            <div class="h-1.5 rounded-full subtle overflow-hidden">
              <div class="h-full rounded-full" style="background-color: var(--accent); width: ${pct}%;"></div>
            </div>
          </div>
          <button type="button" data-series-open="${v.id}" class="h-9 px-3 rounded-xl btn-accent text-xs font-semibold shrink-0">Read</button>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-series-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        modal.classList.add('hidden');
        app.openBook(btn.getAttribute('data-series-open'));
      });
    });

    modal.classList.remove('hidden');
    app.refreshIcons();
  }

  // ==================== EDIT BOOK & CUSTOM COVER ====================
  let editingBookId = null;
  let pendingCoverDataUrl = null;

  function resizeCoverImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxW = 320;
          const maxH = 440;
          const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * ratio));
          canvas.height = Math.max(1, Math.round(img.height * ratio));
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function openEditBookModal(id) {
    const app = getApp();
    const item = app.state.items.find((x) => x.id === id);
    if (!item) return;
    editingBookId = id;
    pendingCoverDataUrl = null;
    populateShelfSelects();

    document.getElementById('editBookTitleInput').value = item.title || '';
    document.getElementById('editBookAuthorInput').value = item.author || '';
    document.getElementById('editBookTagInput').value = item.tag || '';
    document.getElementById('editBookShelfInput').value = item.shelf || '';
    document.getElementById('editBookSeriesInput').value = item.series || '';
    document.getElementById('editBookVolumeInput').value = item.volume || '';
    document.getElementById('editCoverPreview').innerHTML = app.renderCoverMarkup(item, true);
    document.getElementById('editBookModal').classList.remove('hidden');
    app.refreshIcons();
  }

  // ==================== READING STATS MODAL ====================
  function openStatsModal() {
    const app = getApp();
    const modal = document.getElementById('statsModal');
    if (!app || !modal) return;

    const stats = loadStats();
    const today = stats.days[todayKey()] || { pages: 0, minutes: 0 };
    const streak = computeStreak(stats);
    const finishedCount = app.state.items.filter((i) => i.status === 'finished').length;
    const totalHighlights = app.state.items.reduce((acc, i) => acc + (Array.isArray(i.highlights) ? i.highlights.length : 0), 0);

    document.getElementById('statTodayPages').textContent = today.pages;
    document.getElementById('statStreakDays').textContent = `${streak}d`;
    document.getElementById('statTotalMinutes').textContent = `${stats.totalMinutes || 0}m`;
    document.getElementById('statFinishedBooks').textContent = finishedCount;
    document.getElementById('statTotalHighlights').textContent = totalHighlights;

    // 14-day bar chart
    const chartEl = document.getElementById('statsChartBars');
    const days = [];
    const d = new Date();
    for (let i = 13; i >= 0; i--) {
      const dt = new Date(d);
      dt.setDate(d.getDate() - i);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      const label = dt.toLocaleDateString(undefined, { weekday: 'narrow' });
      const pages = (stats.days[key] && stats.days[key].pages) || 0;
      days.push({ key, label, pages });
    }
    const maxPages = Math.max(10, ...days.map((x) => x.pages));
    chartEl.innerHTML = days.map((x) => {
      const h = x.pages > 0 ? Math.max(10, Math.round((x.pages / maxPages) * 100)) : 4;
      return `
        <div class="flex-1 flex flex-col items-center gap-1" title="${x.key}: ${x.pages} pages">
          <div class="w-full h-24 flex items-end justify-center">
            <div class="w-full max-w-[18px] rounded-t-md transition-all" style="height: ${h}%; background-color: ${x.pages > 0 ? 'var(--accent)' : 'var(--border-color)'};"></div>
          </div>
          <span class="text-[10px] text-muted-c">${x.label}</span>
        </div>
      `;
    }).join('');

    modal.classList.remove('hidden');
    app.refreshIcons();
  }

  // ==================== STORAGE DASHBOARD ====================
  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  async function renderStorageDashboard() {
    const app = getApp();
    const container = document.getElementById('storageBookList');
    const summaryEl = document.getElementById('storageQuotaSummary');
    const barEl = document.getElementById('storageQuotaBar');
    if (!app || !container || !summaryEl) return;

    let usageText = '';
    if (navigator.storage && navigator.storage.estimate) {
      try {
        const est = await navigator.storage.estimate();
        const used = est.usage || 0;
        const quota = est.quota || 0;
        const pct = quota > 0 ? Math.min(100, (used / quota) * 100) : 0;
        usageText = `${formatBytes(used)} used${quota ? ` of ${formatBytes(quota)} (${pct.toFixed(1)}%)` : ''}`;
        if (barEl) barEl.style.width = `${Math.max(2, pct)}%`;
      } catch (e) {}
    }

    const binaryItems = app.state.items.filter((i) => i.type === 'pdf' || i.type === 'epub' || i.type === 'cbz');
    const totalFilesSize = binaryItems.reduce((acc, i) => acc + (i.fileSize || 0), 0);
    summaryEl.textContent = usageText || `${formatBytes(totalFilesSize)} across ${binaryItems.length} local file(s)`;

    if (binaryItems.length === 0) {
      container.innerHTML = `<p class="text-xs text-muted-c italic">No local book binaries stored yet.</p>`;
      return;
    }

    const sorted = [...binaryItems].sort((a, b) => (b.fileSize || 0) - (a.fileSize || 0));
    container.innerHTML = sorted.map((it) => {
      const offloaded = !it.fileSize || it.offloaded;
      return `
        <div class="surface border rounded-xl p-2.5 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <p class="text-xs font-semibold text-main truncate">${app.escapeHtml(it.title)}</p>
            <p class="text-[11px] text-muted-c">${(it.type || 'pdf').toUpperCase()} · ${offloaded ? 'Offloaded (notes kept)' : formatBytes(it.fileSize)}</p>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            ${!offloaded ? `<button type="button" data-offload-id="${it.id}" class="h-7 px-2.5 rounded-lg subtle text-[11px] font-medium text-sub hover:text-main" title="Remove file binary but keep notes & progress">Offload</button>` : ''}
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('[data-offload-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-offload-id');
        const item = app.state.items.find((x) => x.id === id);
        if (!item) return;
        await app.dbDeleteBlob(id);
        item.fileSize = 0;
        item.offloaded = true;
        await app.dbPutItem(item);
        app.showToast(`Offloaded binary for "${item.title}" (notes & progress kept)`);
        renderStorageDashboard();
        app.renderLibrary();
      });
    });
  }

  // ==================== FULL .FOLIO VAULT BACKUP & RESTORE ====================
  async function exportFullVault() {
    const app = getApp();
    if (!app) return;
    if (typeof window.JSZip === 'undefined') {
      app.showToast('JSZip is still loading — connect once online to cache it.');
      return;
    }
    const btn = document.getElementById('exportFullVaultBtn');
    const orig = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Packing .folio vault...';
    }
    try {
      const zip = new window.JSZip();
      const manifest = {
        version: 2,
        exportedAt: new Date().toISOString(),
        settings: Object.assign({}, app.state.settings, { pinHash: null }),
        stats: loadStats(),
        items: app.state.items
      };
      zip.file('vault.json', JSON.stringify(manifest, null, 2));

      let bundledCount = 0;
      for (const item of app.state.items) {
        if (item.type === 'pdf' || item.type === 'epub' || item.type === 'cbz') {
          const buf = await app.dbGetBlob(item.id);
          if (buf && buf.byteLength > 0) {
            zip.file(`files/${item.id}`, buf);
            bundledCount++;
          }
        }
      }

      const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `folio-vault-${todayKey()}.folio`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      app.showToast(`Exported .folio vault (${app.state.items.length} items, ${bundledCount} book files)`);
    } catch (err) {
      console.error(err);
      app.showToast('Failed to export .folio vault.');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = orig;
        app.refreshIcons();
      }
    }
  }

  async function importFullVault(file) {
    const app = getApp();
    if (!app || !file) return;
    if (typeof window.JSZip === 'undefined') {
      app.showToast('JSZip is still loading — connect once online to cache it.');
      return;
    }
    try {
      const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
      const manifestFile = zip.file('vault.json');
      if (!manifestFile) {
        app.showToast('Invalid .folio archive (missing vault.json).');
        return;
      }
      const data = JSON.parse(await manifestFile.async('string'));
      if (!data || !Array.isArray(data.items)) {
        app.showToast('Invalid .folio vault format.');
        return;
      }

      if (data.stats && data.stats.days) {
        const cur = loadStats();
        Object.assign(cur.days, data.stats.days);
        cur.totalPages = Math.max(cur.totalPages || 0, data.stats.totalPages || 0);
        cur.totalMinutes = Math.max(cur.totalMinutes || 0, data.stats.totalMinutes || 0);
        saveStats(cur);
      }

      if (data.settings && Array.isArray(data.settings.shelves)) {
        const merged = new Set([...(app.state.settings.shelves || []), ...data.settings.shelves]);
        app.state.settings.shelves = Array.from(merged);
        app.saveSettings();
      }

      let restoredFiles = 0;
      for (const incoming of data.items) {
        if (!incoming.id || !incoming.title) continue;
        const binEntry = zip.file(`files/${incoming.id}`);
        if (binEntry) {
          const ab = await binEntry.async('arraybuffer');
          await app.dbPutBlob(incoming.id, ab);
          incoming.fileSize = ab.byteLength;
          incoming.offloaded = false;
          restoredFiles++;
        }
        const existsIdx = app.state.items.findIndex((x) => x.id === incoming.id);
        if (existsIdx >= 0) {
          app.state.items[existsIdx] = Object.assign(app.state.items[existsIdx], incoming);
          await app.dbPutItem(app.state.items[existsIdx]);
        } else {
          app.state.items.push(incoming);
          await app.dbPutItem(incoming);
        }
      }

      renderShelfBar();
      populateShelfSelects();
      renderStorageDashboard();
      app.renderLibrary();
      app.showToast(`Restored ${data.items.length} items & ${restoredFiles} book files from .folio`);
    } catch (err) {
      console.error(err);
      app.showToast('Could not read .folio archive.');
    }
  }

  // ==================== WIRE EVENTS ====================
  function initVaultModule() {
    const app = getApp();
    if (!app) return;

    ensureDefaultShelves();
    renderShelfBar();
    populateShelfSelects();

    // Stats button
    const statsBtn = document.getElementById('statsHeaderBtn');
    if (statsBtn) statsBtn.addEventListener('click', openStatsModal);
    const closeStatsBtn = document.getElementById('closeStatsBtn');
    if (closeStatsBtn) closeStatsBtn.addEventListener('click', () => document.getElementById('statsModal').classList.add('hidden'));

    // Series modal close
    const closeSeriesBtn = document.getElementById('closeSeriesModalBtn');
    if (closeSeriesBtn) closeSeriesBtn.addEventListener('click', () => document.getElementById('seriesModal').classList.add('hidden'));

    // Group Series toggle
    const groupBtn = document.getElementById('groupSeriesBtn');
    if (groupBtn) {
      groupBtn.addEventListener('click', () => {
        app.state.groupSeries = !app.state.groupSeries;
        groupBtn.classList.toggle('btn-accent', app.state.groupSeries);
        groupBtn.classList.toggle('surface', !app.state.groupSeries);
        app.renderLibrary();
      });
    }

    // Edit Book Modal
    const closeEditBtn = document.getElementById('closeEditBookBtn');
    if (closeEditBtn) closeEditBtn.addEventListener('click', () => document.getElementById('editBookModal').classList.add('hidden'));

    const coverFileInput = document.getElementById('editCoverFileInput');
    if (coverFileInput) {
      coverFileInput.addEventListener('change', async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        try {
          pendingCoverDataUrl = await resizeCoverImage(f);
          document.getElementById('editCoverPreview').innerHTML = `<img src="${pendingCoverDataUrl}" class="w-12 h-16 object-cover rounded-lg border" style="border-color: var(--border-color);" />`;
          app.showToast('Custom cover ready — click Save Changes');
        } catch (err) {
          app.showToast('Could not read image file.');
        }
        e.target.value = '';
      });
    }

    const editForm = document.getElementById('editBookForm');
    if (editForm) {
      editForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const item = app.state.items.find((x) => x.id === editingBookId);
        if (!item) return;
        item.title = document.getElementById('editBookTitleInput').value.trim() || item.title;
        item.author = document.getElementById('editBookAuthorInput').value.trim();
        item.tag = document.getElementById('editBookTagInput').value.trim();
        item.shelf = document.getElementById('editBookShelfInput').value;
        item.series = document.getElementById('editBookSeriesInput').value.trim();
        const volRaw = document.getElementById('editBookVolumeInput').value.trim();
        item.volume = volRaw ? Number(volRaw) : null;
        if (pendingCoverDataUrl) {
          item.thumbnailDataUrl = pendingCoverDataUrl;
        }
        await app.dbPutItem(item);
        document.getElementById('editBookModal').classList.add('hidden');
        renderShelfBar();
        app.renderLibrary();
        app.showToast(`Updated "${item.title}"`);
      });
    }

    // Full .folio export/import buttons
    const expVaultBtn = document.getElementById('exportFullVaultBtn');
    if (expVaultBtn) expVaultBtn.addEventListener('click', exportFullVault);

    const impVaultBtn = document.getElementById('importFullVaultBtn');
    const impVaultInput = document.getElementById('importFullVaultInput');
    if (impVaultBtn && impVaultInput) {
      impVaultBtn.addEventListener('click', () => impVaultInput.click());
      impVaultInput.addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (f) importFullVault(f);
        e.target.value = '';
      });
    }

    // Refresh storage dashboard whenever Settings modal opens
    const settingsBtn = document.getElementById('settingsBtn');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', () => {
        setTimeout(renderStorageDashboard, 50);
      });
    }
  }

  window.FolioVault = {
    init: initVaultModule,
    renderShelfBar,
    populateShelfSelects,
    openEditBookModal,
    openSeriesModal,
    openStatsModal,
    renderStorageDashboard,
    recordPagesRead,
    startReadingTimer,
    stopReadingTimer,
    updateNextVolumeBanner,
    getNextVolumeInSeries
  };
})();
