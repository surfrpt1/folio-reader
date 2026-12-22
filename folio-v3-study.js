/* Folio v3 — Flashcards (SM-2), EPUB Search & Highlights, Annotated PDF Export, Library Digest, Reading Ruler, Custom Themes & 30-Day Trash */
(function () {
  'use strict';

  const TRASH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

  function getApp() {
    return window.FolioApp;
  }

  function downloadFile(filename, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  // ==================== CUSTOM THEMES ====================
  function applyV3Theme(theme) {
    const app = getApp();
    if (!app) return;
    const t = theme || app.state.settings.theme || 'light';
    app.state.settings.theme = t;
    app.saveSettings();
    if (['oled', 'sage', 'midnight'].includes(t)) {
      document.documentElement.setAttribute('data-folio-theme', t);
      document.documentElement.classList.toggle('dark', t === 'oled' || t === 'midnight');
    } else {
      document.documentElement.removeAttribute('data-folio-theme');
      if (t === 'dark') {
        document.documentElement.classList.add('dark');
        document.documentElement.setAttribute('data-theme', 'dark');
      } else if (t === 'sepia') {
        document.documentElement.classList.remove('dark');
        document.documentElement.setAttribute('data-theme', 'sepia');
      } else {
        document.documentElement.classList.remove('dark');
        document.documentElement.removeAttribute('data-theme');
      }
    }
    document.querySelectorAll('[data-v3-theme]').forEach((btn) => {
      const active = btn.getAttribute('data-v3-theme') === t;
      btn.classList.toggle('btn-accent', active);
      btn.classList.toggle('surface', !active);
    });
  }

  // ==================== READING RULER / FOCUS BAND ====================
  let rulerActive = false;
  function setRulerY(clientY) {
    const band = document.getElementById('readingRulerBand');
    const handle = document.getElementById('readingRulerHandle');
    if (!band || !handle) return;
    const h = 84;
    const clamped = Math.max(48, Math.min(window.innerHeight - h - 48, clientY - h / 2));
    band.style.top = `${clamped}px`;
    handle.style.top = `${clamped + h / 2 - 18}px`;
  }
  function toggleRuler() {
    rulerActive = !rulerActive;
    document.getElementById('readingRulerOverlay')?.classList.toggle('hidden', !rulerActive);
    ['pdfRulerToggleBtn', 'epubRulerToggleBtn'].forEach((id) => {
      const b = document.getElementById(id);
      if (b) {
        b.classList.toggle('btn-accent', rulerActive);
        b.classList.toggle('surface', !rulerActive);
      }
    });
  }
  function hideRuler() {
    rulerActive = false;
    document.getElementById('readingRulerOverlay')?.classList.add('hidden');
  }

  // ==================== EPUB SEARCH & IN-TEXT HIGHLIGHTS ====================
  let pendingEpubSelection = '';

  function getActiveEpubBook() {
    const app = getApp();
    if (!app) return null;
    const item = app.getActiveBook();
    return item && item.type === 'epub' ? item : null;
  }

  function renderEpubHighlights() {
    const app = getApp();
    const list = document.getElementById('epubHighlightList');
    const item = getActiveEpubBook();
    if (!app || !list || !item) return;
    const hls = Array.isArray(item.highlights) ? item.highlights : [];
    if (hls.length === 0) {
      list.innerHTML = `<p class="text-[11px] text-muted-c italic">No highlights yet.</p>`;
      return;
    }
    list.innerHTML = [...hls].sort((a, b) => (a.page || 1) - (b.page || 1)).map((h) => `
      <div class="surface border rounded-xl p-2 flex items-start gap-2">
        <span class="w-2.5 h-2.5 rounded-full mt-1 shrink-0" style="background-color:${h.color || '#FDE047'};"></span>
        <div class="flex-1 min-w-0">
          <p class="text-[10px] font-semibold text-main">Ch ${h.page || 1}</p>
          <p class="text-xs text-sub break-words">${app.escapeHtml(h.text)}</p>
        </div>
        <button type="button" data-epub-hl-del="${h.id}" class="text-muted-c hover:text-red-500 text-xs px-1">✕</button>
      </div>
    `).join('');
    list.querySelectorAll('[data-epub-hl-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        item.highlights = (item.highlights || []).filter((x) => x.id !== btn.getAttribute('data-epub-hl-del'));
        await app.dbPutItem(item);
        renderEpubHighlights();
      });
    });
  }

  async function runEpubSearch(query) {
    const app = getApp();
    const item = getActiveEpubBook();
    const status = document.getElementById('epubSearchStatus');
    const resultsEl = document.getElementById('epubSearchResults');
    if (!app || !item || !status || !resultsEl) return;
    const q = (query || '').trim().toLowerCase();
    if (!q) {
      status.textContent = '';
      resultsEl.innerHTML = '';
      return;
    }
    if (typeof window.JSZip === 'undefined') {
      status.textContent = 'JSZip not loaded.';
      return;
    }
    status.textContent = 'Searching EPUB chapters...';
    resultsEl.innerHTML = '';
    try {
      const buf = await app.dbGetBlob(item.id);
      if (!buf) { status.textContent = 'EPUB file missing locally.'; return; }
      const zip = await window.JSZip.loadAsync(buf);
      const htmlFiles = Object.values(zip.files)
        .filter((f) => !f.dir && /\.(xhtml|html|htm)$/i.test(f.name) && !/nav|toc/i.test(f.name.split('/').pop()))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      const matches = [];
      for (let i = 0; i < htmlFiles.length; i++) {
        const txt = (await htmlFiles[i].async('string')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        const idx = txt.toLowerCase().indexOf(q);
        if (idx >= 0) {
          const s = Math.max(0, idx - 30);
          const e = Math.min(txt.length, idx + q.length + 50);
          matches.push({ ch: i + 1, name: htmlFiles[i].name.split('/').pop(), snippet: txt.slice(s, e) });
        }
      }
      status.textContent = matches.length ? `${matches.length} chapter match(es)` : `No matches for "${query}"`;
      resultsEl.innerHTML = matches.map((m) => `
        <button type="button" data-epub-jump-ch="${m.ch}" class="w-full text-left p-2 rounded-lg surface border hover:opacity-85">
          <p class="text-[10px] font-semibold" style="color:var(--accent);">Ch ${m.ch}</p>
          <p class="text-[11px] text-sub line-clamp-2">…${app.escapeHtml(m.snippet)}…</p>
        </button>
      `).join('');
      resultsEl.querySelectorAll('[data-epub-jump-ch]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ch = Number(btn.getAttribute('data-epub-jump-ch'));
          const slider = document.getElementById('epubChapterSlider');
          if (slider) {
            slider.value = ch;
            slider.dispatchEvent(new Event('change'));
          }
        });
      });
    } catch (e) {
      status.textContent = 'Search failed.';
    }
  }

  // ==================== EXPORT ANNOTATED PDF (pdf-lib) ====================
  function hexToRgbNorm(hex) {
    const clean = (hex || '#DC2626').replace('#', '');
    const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
    return {
      r: ((n >> 16) & 255) / 255,
      g: ((n >> 8) & 255) / 255,
      b: (n & 255) / 255
    };
  }

  async function exportAnnotatedPdf() {
    const app = getApp();
    const item = app && app.getActiveBook();
    if (!item || item.type !== 'pdf') {
      app?.showToast('Open a PDF to export annotated copy.');
      return;
    }
    if (typeof window.PDFLib === 'undefined') {
      app.showToast('pdf-lib is still loading — connect once online to cache it.');
      return;
    }
    const inkPages = Object.keys(item.ink || {});
    if (inkPages.length === 0) {
      app.showToast('No ink drawings on this PDF yet.');
      return;
    }
    app.showToast('Flattening ink into PDF...');
    try {
      const buf = await app.dbGetBlob(item.id);
      if (!buf) { app.showToast('PDF binary not found locally.'); return; }
      const pdfDoc = await window.PDFLib.PDFDocument.load(buf);
      const pages = pdfDoc.getPages();

      for (const pKey of inkPages) {
        const pIdx = Number(pKey) - 1;
        if (pIdx < 0 || pIdx >= pages.length) continue;
        const page = pages[pIdx];
        const { width, height } = page.getSize();
        const strokes = item.ink[pKey] || [];
        for (const s of strokes) {
          if (!s.points || s.points.length < 2) continue;
          const c = hexToRgbNorm(s.color);
          const color = window.PDFLib.rgb(c.r, c.g, c.b);
          const thickness = s.tool === 'highlighter' ? Math.max(8, width * 0.018) : Math.max(1.5, width * 0.003);
          const opacity = s.tool === 'highlighter' ? 0.34 : 1.0;
          for (let i = 1; i < s.points.length; i++) {
            const [x1, y1] = s.points[i - 1];
            const [x2, y2] = s.points[i];
            page.drawLine({
              start: { x: x1 * width, y: (1 - y1) * height },
              end: { x: x2 * width, y: (1 - y2) * height },
              thickness,
              color,
              opacity
            });
          }
        }
      }

      const bytes = await pdfDoc.save();
      const safeName = item.title.replace(/[^a-z0-9-_]+/gi, '-').slice(0, 48);
      downloadFile(`${safeName}-annotated.pdf`, new Blob([bytes], { type: 'application/pdf' }), 'application/pdf');
      app.showToast('Exported annotated PDF!');
    } catch (e) {
      app.showToast('Could not export annotated PDF.');
    }
  }

  // ==================== LIBRARY DIGEST & ANKI CSV ====================
  function exportLibraryDigest() {
    const app = getApp();
    if (!app) return;
    const activeBooks = app.state.items.filter((i) => !i.deletedAt);
    const lines = ['# Folio Study Digest', `Exported: ${new Date().toLocaleDateString()}`, ''];
    let count = 0;
    activeBooks.forEach((b) => {
      const hasContent = (b.highlights && b.highlights.length) || (b.bookmarks && b.bookmarks.length) || (b.notes && b.notes.trim());
      if (!hasContent) return;
      count++;
      lines.push(`## ${b.title}`);
      if (b.author) lines.push(`*${b.author}*`);
      if (b.highlights && b.highlights.length) {
        lines.push('### Highlights');
        [...b.highlights].sort((a, c) => (a.page || 1) - (c.page || 1)).forEach((h) => {
          lines.push(`- **${b.type === 'epub' ? 'Ch' : 'Page'} ${h.page || 1}:** ${h.text}`);
        });
      }
      if (b.bookmarks && b.bookmarks.length) {
        lines.push('### Bookmarks');
        b.bookmarks.forEach((bm) => lines.push(`- **Page ${bm.page}**${bm.note ? ` — ${bm.note}` : ''}`));
      }
      if (b.notes && b.notes.trim()) {
        lines.push('### Notes');
        lines.push(b.notes.trim());
      }
      lines.push('');
    });
    if (count === 0) {
      app.showToast('No highlights, bookmarks, or notes found to export.');
      return;
    }
    downloadFile(`folio-study-digest-${new Date().toISOString().slice(0, 10)}.md`, lines.join('\n'), 'text/markdown');
    app.showToast(`Exported digest (${count} book${count === 1 ? '' : 's'})`);
  }

  function exportAnkiCsv() {
    const app = getApp();
    if (!app) return;
    const rows = [];
    app.state.items.filter((i) => !i.deletedAt).forEach((b) => {
      (b.highlights || []).forEach((h) => {
        const front = `"${(h.text || '').replace(/"/g, '""')}"`;
        const loc = `${b.type === 'epub' ? 'Ch' : 'Page'} ${h.page || 1}`;
        const back = `"${(`${b.title}${b.author ? ' — ' + b.author : ''} (${loc})`).replace(/"/g, '""')}"`;
        rows.push(`${front},${back},"folio"`);
      });
    });
    if (rows.length === 0) {
      app.showToast('Save some highlights first to export Anki cards.');
      return;
    }
    downloadFile(`folio-anki-${new Date().toISOString().slice(0, 10)}.csv`, rows.join('\n'), 'text/csv');
    app.showToast(`Exported ${rows.length} Anki flashcards`);
  }

  // ==================== FLASHCARDS (SM-2) ====================
  let deck = [];
  let currentCard = null;

  function buildDeck() {
    const app = getApp();
    const now = Date.now();
    const cards = [];
    app.state.items.filter((i) => !i.deletedAt).forEach((item) => {
      (item.highlights || []).forEach((h) => {
        const sr = h.sr || { interval: 0, ease: 2.5, due: 0, reps: 0 };
        cards.push({ item, highlight: h, sr, isDue: !sr.due || sr.due <= now });
      });
    });
    cards.sort((a, b) => (a.sr.due || 0) - (b.sr.due || 0));
    return cards;
  }

  function showNextFlashcard() {
    deck = buildDeck();
    const dueCount = deck.filter((c) => c.isDue).length;
    const sumEl = document.getElementById('flashcardDueSummary');
    if (sumEl) sumEl.textContent = `${dueCount} due · ${deck.length} total highlight card(s)`;

    const meta = document.getElementById('flashcardMeta');
    const front = document.getElementById('flashcardFront');
    const back = document.getElementById('flashcardBack');
    const revealRow = document.getElementById('flashcardRevealRow');
    const gradeRow = document.getElementById('flashcardGradeRow');

    if (deck.length === 0) {
      currentCard = null;
      meta.textContent = 'Empty Deck';
      front.textContent = 'Save highlights inside any PDF or EPUB to review them here as flashcards.';
      back.classList.add('hidden');
      revealRow.classList.add('hidden');
      gradeRow.classList.add('hidden');
      return;
    }

    currentCard = deck.find((c) => c.isDue) || deck[0];
    meta.textContent = `${currentCard.item.type === 'epub' ? 'EPUB' : 'PDF'} · ${currentCard.isDue ? 'DUE NOW' : 'REVIEW'}`;
    front.textContent = currentCard.highlight.text;
    back.innerHTML = `<p class="font-semibold text-main">${getApp().escapeHtml(currentCard.item.title)}</p><p>${currentCard.item.type === 'epub' ? 'Chapter' : 'Page'} ${currentCard.highlight.page || 1}${currentCard.item.author ? ' · ' + getApp().escapeHtml(currentCard.item.author) : ''}</p>`;
    back.classList.add('hidden');
    revealRow.classList.remove('hidden');
    gradeRow.classList.add('hidden');
  }

  async function gradeCurrentCard(grade) {
    if (!currentCard) return;
    const sr = currentCard.sr || { interval: 0, ease: 2.5, reps: 0 };
    const DAY = 86400000;
    if (grade === 'again') {
      sr.reps = 0;
      sr.interval = 0;
      sr.ease = Math.max(1.3, (sr.ease || 2.5) - 0.2);
      sr.due = Date.now() + 5 * 60000;
    } else if (grade === 'hard') {
      sr.reps = (sr.reps || 0) + 1;
      sr.interval = Math.max(0.5, (sr.interval || 0.5) * 1.2);
      sr.due = Date.now() + sr.interval * DAY;
    } else {
      sr.reps = (sr.reps || 0) + 1;
      sr.interval = sr.reps === 1 ? 1 : sr.reps === 2 ? 3 : Math.round((sr.interval || 1) * (sr.ease || 2.5));
      sr.due = Date.now() + sr.interval * DAY;
    }
    currentCard.highlight.sr = sr;
    await getApp().dbPutItem(currentCard.item);
    showNextFlashcard();
  }

  // ==================== 30-DAY RECENTLY DELETED (TRASH) ====================
  async function purgeExpiredTrash() {
    const app = getApp();
    if (!app) return;
    const now = Date.now();
    const expired = app.state.items.filter((i) => i.deletedAt && now - i.deletedAt > TRASH_TTL_MS);
    for (const it of expired) {
      await app.dbDeleteBlob(it.id);
      if (typeof app.dbDeleteItem === 'function') await app.dbDeleteItem(it.id);
    }
    if (expired.length > 0) {
      app.state.items = app.state.items.filter((i) => !expired.some((e) => e.id === i.id));
    }
  }

  function renderTrashList() {
    const app = getApp();
    const list = document.getElementById('trashBookList');
    if (!app || !list) return;
    const trashed = app.state.items.filter((i) => !!i.deletedAt);
    if (trashed.length === 0) {
      list.innerHTML = `<p class="text-xs text-muted-c italic">Trash is empty.</p>`;
      return;
    }
    list.innerHTML = trashed.map((it) => {
      const daysLeft = Math.max(0, Math.ceil((TRASH_TTL_MS - (Date.now() - it.deletedAt)) / 86400000));
      return `
        <div class="surface border rounded-xl p-2.5 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <p class="text-xs font-semibold text-main truncate">${app.escapeHtml(it.title)}</p>
            <p class="text-[11px] text-muted-c">${daysLeft}d left</p>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-restore-id="${it.id}" class="h-7 px-2.5 rounded-lg subtle text-[11px] font-semibold text-main">Restore</button>
            <button type="button" data-purge-id="${it.id}" class="h-7 px-2 rounded-lg text-[11px] font-semibold text-red-500 hover:bg-red-500/10">Delete</button>
          </div>
        </div>
      `;
    }).join('');

    list.querySelectorAll('[data-restore-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const it = app.state.items.find((x) => x.id === btn.getAttribute('data-restore-id'));
        if (!it) return;
        delete it.deletedAt;
        await app.dbPutItem(it);
        renderTrashList();
        app.renderLibrary();
        app.showToast(`Restored "${it.title}"`);
      });
    });
    list.querySelectorAll('[data-purge-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-purge-id');
        await app.dbDeleteBlob(id);
        if (typeof app.dbDeleteItem === 'function') await app.dbDeleteItem(id);
        app.state.items = app.state.items.filter((x) => x.id !== id);
        renderTrashList();
        app.showToast('Permanently deleted');
      });
    });
  }

  // ==================== INIT ====================
  function initV3Study() {
    const app = getApp();
    if (!app) return;

    purgeExpiredTrash();
    applyV3Theme(app.state.settings.theme || 'light');

    // Theme buttons
    document.querySelectorAll('[data-v3-theme]').forEach((btn) => {
      btn.addEventListener('click', () => applyV3Theme(btn.getAttribute('data-v3-theme')));
    });

    // Reading Ruler drag handle
    document.getElementById('pdfRulerToggleBtn')?.addEventListener('click', toggleRuler);
    document.getElementById('epubRulerToggleBtn')?.addEventListener('click', toggleRuler);
    const handle = document.getElementById('readingRulerHandle');
    if (handle) {
      let dragging = false;
      handle.addEventListener('pointerdown', (e) => { dragging = true; handle.setPointerCapture(e.pointerId); e.stopPropagation(); });
      handle.addEventListener('pointermove', (e) => { if (dragging) { setRulerY(e.clientY); e.stopPropagation(); } });
      handle.addEventListener('pointerup', () => { dragging = false; });
      handle.addEventListener('pointercancel', () => { dragging = false; });
    }

    // Export Annotated PDF
    document.getElementById('pdfExportAnnotatedBtn')?.addEventListener('click', exportAnnotatedPdf);

    // Library Digest & Anki CSV
    document.getElementById('exportLibraryDigestBtn')?.addEventListener('click', exportLibraryDigest);
    document.getElementById('exportAnkiCsvBtn')?.addEventListener('click', exportAnkiCsv);
    document.getElementById('flashcardExportCsvBtn')?.addEventListener('click', exportAnkiCsv);
    document.getElementById('flashcardExportDigestBtn')?.addEventListener('click', exportLibraryDigest);

    // Flashcards modal
    document.getElementById('flashcardsHeaderBtn')?.addEventListener('click', () => {
      showNextFlashcard();
      document.getElementById('flashcardsModal')?.classList.remove('hidden');
      app.refreshIcons();
    });
    document.getElementById('closeFlashcardsBtn')?.addEventListener('click', () => {
      document.getElementById('flashcardsModal')?.classList.add('hidden');
    });
    document.getElementById('flashcardFlipBtn')?.addEventListener('click', () => {
      document.getElementById('flashcardBack')?.classList.remove('hidden');
      document.getElementById('flashcardRevealRow')?.classList.add('hidden');
      document.getElementById('flashcardGradeRow')?.classList.remove('hidden');
    });
    document.querySelectorAll('[data-sr-grade]').forEach((btn) => {
      btn.addEventListener('click', () => gradeCurrentCard(btn.getAttribute('data-sr-grade')));
    });

    // EPUB Search & Highlights
    document.getElementById('epubSearchForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      runEpubSearch(document.getElementById('epubSearchInput')?.value);
    });
    document.getElementById('epubSettingsBtn')?.addEventListener('click', renderEpubHighlights);
    document.getElementById('epubExportMdBtn')?.addEventListener('click', () => {
      const item = getActiveEpubBook();
      if (!item) return;
      const lines = [`# ${item.title}`, item.author ? `**Author:** ${item.author}` : '', ''];
      if (item.highlights && item.highlights.length) {
        lines.push('## Highlights');
        item.highlights.forEach((h) => lines.push(`- **Ch ${h.page || 1}:** ${h.text}`));
        lines.push('');
      }
      if (item.notes && item.notes.trim()) {
        lines.push('## Notes', item.notes.trim());
      }
      downloadFile(`${item.title.replace(/[^a-z0-9-_]+/gi, '-').slice(0, 48)}-notes.md`, lines.join('\n'), 'text/markdown');
      app.showToast('Exported EPUB notes & highlights');
    });

    // EPUB text selection -> floating highlight pill
    const pill = document.getElementById('epubSelectionPill');
    const epubArea = document.getElementById('epubContentBody');
    if (pill && epubArea) {
      const checkSel = () => {
        const sel = window.getSelection();
        const txt = (sel ? sel.toString() : '').trim();
        if (txt.length >= 3 && getActiveEpubBook()) {
          pendingEpubSelection = txt;
          const rect = sel.getRangeAt(0).getBoundingClientRect();
          pill.style.left = `${Math.max(12, Math.min(window.innerWidth - 200, rect.left))}px`;
          pill.style.top = `${Math.max(60, rect.top - 48)}px`;
          pill.classList.remove('hidden');
        } else {
          pill.classList.add('hidden');
        }
      };
      epubArea.addEventListener('mouseup', () => setTimeout(checkSel, 40));
      epubArea.addEventListener('touchend', () => setTimeout(checkSel, 120));
      pill.querySelectorAll('[data-epub-hl-color]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const item = getActiveEpubBook();
          if (!item || !pendingEpubSelection) return;
          item.highlights = Array.isArray(item.highlights) ? item.highlights : [];
          item.highlights.push({
            id: app.generateId(),
            page: item.currentPage || 1,
            color: btn.getAttribute('data-epub-hl-color'),
            text: pendingEpubSelection,
            createdAt: Date.now()
          });
          await app.dbPutItem(item);
          pendingEpubSelection = '';
          pill.classList.add('hidden');
          try { window.getSelection()?.removeAllRanges(); } catch (e) {}
          renderEpubHighlights();
          app.showToast('Saved highlight to chapter');
        });
      });
    }

    // Trash controls inside Settings modal
    document.getElementById('settingsBtn')?.addEventListener('click', () => setTimeout(renderTrashList, 60));
    document.getElementById('emptyTrashBtn')?.addEventListener('click', async () => {
      const trashed = app.state.items.filter((i) => !!i.deletedAt);
      for (const it of trashed) {
        await app.dbDeleteBlob(it.id);
        if (typeof app.dbDeleteItem === 'function') await app.dbDeleteItem(it.id);
      }
      app.state.items = app.state.items.filter((i) => !i.deletedAt);
      renderTrashList();
      app.showToast('Trash emptied');
    });
  }

  window.FolioV3Study = {
    init: initV3Study,
    applyV3Theme,
    hideRuler,
    renderTrashList,
    renderEpubHighlights
  };
})();
