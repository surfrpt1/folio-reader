/* Folio v2 — PDF Study Tools, Smart Dark Mode, Auto-Crop, Highlights, Thumbnail Scrubber, Pinch-to-Zoom & Apple Pencil Ink */
(function () {
  'use strict';

  function getApp() {
    return window.FolioApp;
  }

  // ==================== SMART DARK MODE & AUTO-MARGIN CROP ====================
  function applyVisualFilters() {
    const app = getApp();
    if (!app) return;
    const container = document.getElementById('pdfCanvasContainer');
    if (!container) return;

    const smartDark = app.state.settings.smartDarkMode || 'off'; // 'off' | 'warm' | 'invert'
    const autoCrop = !!app.state.settings.autoMarginCrop;

    container.classList.toggle('smart-dark-warm', smartDark === 'warm');
    container.classList.toggle('smart-dark-invert', smartDark === 'invert');
    container.classList.toggle('auto-crop-active', autoCrop);

    document.querySelectorAll('[data-smart-dark]').forEach((btn) => {
      const active = btn.getAttribute('data-smart-dark') === smartDark;
      btn.classList.toggle('btn-accent', active);
      btn.classList.toggle('surface', !active);
    });

    const cropBtn = document.getElementById('autoMarginCropToggle');
    if (cropBtn) {
      cropBtn.classList.toggle('btn-accent', autoCrop);
      cropBtn.classList.toggle('surface', !autoCrop);
      cropBtn.textContent = autoCrop ? 'On (Trimmed)' : 'Off';
    }
  }

  // ==================== PDF TABLE OF CONTENTS (OUTLINE) ====================
  async function loadPdfOutline(doc) {
    const app = getApp();
    const tocList = document.getElementById('pdfTocList');
    if (!app || !tocList) return;

    if (!doc || typeof doc.getOutline !== 'function') {
      tocList.innerHTML = `<p class="text-xs text-muted-c italic">No Table of Contents available for this format.</p>`;
      return;
    }

    try {
      const outline = await doc.getOutline();
      if (!outline || outline.length === 0) {
        tocList.innerHTML = `<p class="text-xs text-muted-c italic">This PDF has no embedded outline / chapters.</p>`;
        return;
      }

      const flat = [];
      async function walk(items, depth) {
        for (const entry of items) {
          let pageNum = null;
          try {
            let dest = entry.dest;
            if (typeof dest === 'string') dest = await doc.getDestination(dest);
            if (Array.isArray(dest) && dest[0]) {
              const ref = dest[0];
              if (typeof ref === 'number') pageNum = ref + 1;
              else pageNum = (await doc.getPageIndex(ref)) + 1;
            }
          } catch (e) {}
          flat.push({ title: entry.title || 'Untitled', pageNum, depth });
          if (entry.items && entry.items.length > 0 && depth < 3) {
            await walk(entry.items, depth + 1);
          }
        }
      }
      await walk(outline, 0);

      tocList.innerHTML = flat.map((node) => {
        const pad = Math.min(36, node.depth * 12);
        return `
          <button type="button" data-toc-page="${node.pageNum || 1}" class="w-full text-left py-2 px-2.5 rounded-lg hover:opacity-80 transition flex items-center justify-between gap-2 text-xs surface border" style="padding-left: ${10 + pad}px;">
            <span class="truncate text-main ${node.depth === 0 ? 'font-semibold' : ''}">${app.escapeHtml(node.title)}</span>
            ${node.pageNum ? `<span class="text-[10px] font-semibold text-muted-c shrink-0">p.${node.pageNum}</span>` : ''}
          </button>
        `;
      }).join('');

      tocList.querySelectorAll('[data-toc-page]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const p = Number(btn.getAttribute('data-toc-page'));
          app.goToPdfPage(p);
          document.getElementById('pdfToolsDrawer').classList.add('hidden');
        });
      });
    } catch (err) {
      tocList.innerHTML = `<p class="text-xs text-muted-c italic">Could not read outline.</p>`;
    }
  }

  // ==================== IN-PDF FULL-TEXT SEARCH ====================
  let searchTextCache = new Map();
  let searchMatches = [];
  let searchIndex = -1;

  function resetSearchCache() {
    searchTextCache.clear();
    searchMatches = [];
    searchIndex = -1;
    const status = document.getElementById('pdfSearchStatus');
    const results = document.getElementById('pdfSearchResults');
    if (status) status.textContent = '';
    if (results) results.innerHTML = '';
  }

  async function runPdfSearch(query) {
    const app = getApp();
    const doc = app && app.getPdfDoc();
    const status = document.getElementById('pdfSearchStatus');
    const resultsEl = document.getElementById('pdfSearchResults');
    if (!app || !doc || !status || !resultsEl) return;

    const q = (query || '').trim().toLowerCase();
    if (!q) {
      resetSearchCache();
      return;
    }

    if (doc.isCbz) {
      status.textContent = 'Text search is available for PDFs.';
      return;
    }

    status.textContent = 'Searching pages...';
    resultsEl.innerHTML = '';
    searchMatches = [];
    searchIndex = -1;

    const total = doc.numPages;
    for (let p = 1; p <= total; p++) {
      let pageText = searchTextCache.get(p);
      if (pageText === undefined) {
        try {
          const page = await doc.getPage(p);
          const tc = await page.getTextContent();
          pageText = tc.items.map((it) => it.str || '').join(' ').replace(/\s+/g, ' ');
        } catch (e) {
          pageText = '';
        }
        searchTextCache.set(p, pageText);
      }
      const lower = pageText.toLowerCase();
      let idx = lower.indexOf(q);
      if (idx >= 0) {
        const start = Math.max(0, idx - 35);
        const end = Math.min(pageText.length, idx + q.length + 55);
        const snippet = (start > 0 ? '…' : '') + pageText.slice(start, end) + (end < pageText.length ? '…' : '');
        searchMatches.push({ page: p, snippet });
      }
    }

    if (searchMatches.length === 0) {
      status.textContent = `No matches for "${query}"`;
      resultsEl.innerHTML = `<p class="text-xs text-muted-c italic">Try another keyword.</p>`;
      return;
    }

    searchIndex = 0;
    status.textContent = `${searchMatches.length} page${searchMatches.length === 1 ? '' : 's'} matched`;
    resultsEl.innerHTML = searchMatches.map((m, i) => `
      <button type="button" data-search-idx="${i}" class="w-full text-left p-2.5 rounded-xl surface border hover:opacity-85 transition space-y-0.5">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-semibold" style="color: var(--accent);">Page ${m.page}</span>
        </div>
        <p class="text-xs text-sub line-clamp-2">${app.escapeHtml(m.snippet)}</p>
      </button>
    `).join('');

    resultsEl.querySelectorAll('[data-search-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        searchIndex = Number(btn.getAttribute('data-search-idx'));
        app.goToPdfPage(searchMatches[searchIndex].page);
      });
    });

    app.goToPdfPage(searchMatches[0].page);
  }

  function stepSearchMatch(delta) {
    const app = getApp();
    if (!app || searchMatches.length === 0) return;
    searchIndex = (searchIndex + delta + searchMatches.length) % searchMatches.length;
    const match = searchMatches[searchIndex];
    const status = document.getElementById('pdfSearchStatus');
    if (status) status.textContent = `Match ${searchIndex + 1} / ${searchMatches.length} (Page ${match.page})`;
    app.goToPdfPage(match.page);
  }

  // ==================== COLOR HIGHLIGHTS & MARKDOWN EXPORT ====================
  let selectedHighlightColor = '#FDE047';

  function renderHighlights(item) {
    const app = getApp();
    const list = document.getElementById('pdfHighlightList');
    if (!app || !list || !item) return;

    const highlights = Array.isArray(item.highlights) ? item.highlights : [];
    if (highlights.length === 0) {
      list.innerHTML = `<p class="text-xs text-muted-c italic">No highlights saved yet.</p>`;
      return;
    }

    const sorted = [...highlights].sort((a, b) => a.page - b.page);
    list.innerHTML = sorted.map((h) => `
      <div class="surface border rounded-xl p-2.5 flex items-start gap-2.5">
        <span class="w-2.5 h-2.5 rounded-full mt-1 shrink-0" style="background-color: ${h.color || '#FDE047'};"></span>
        <button type="button" data-hl-jump="${h.page}" class="flex-1 text-left min-w-0">
          <p class="text-[11px] font-semibold text-main">Page ${h.page}</p>
          <p class="text-xs text-sub break-words">${app.escapeHtml(h.text)}</p>
        </button>
        <button type="button" data-hl-del="${h.id}" class="text-muted-c hover:text-red-500 p-0.5 shrink-0" title="Remove highlight">
          <i data-lucide="x" class="w-3.5 h-3.5"></i>
        </button>
      </div>
    `).join('');

    list.querySelectorAll('[data-hl-jump]').forEach((btn) => {
      btn.addEventListener('click', () => app.goToPdfPage(Number(btn.getAttribute('data-hl-jump'))));
    });
    list.querySelectorAll('[data-hl-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const hid = btn.getAttribute('data-hl-del');
        item.highlights = (item.highlights || []).filter((x) => x.id !== hid);
        await app.dbPutItem(item);
        renderHighlights(item);
      });
    });
    app.refreshIcons();
  }

  function exportNotesAsMarkdown() {
    const app = getApp();
    const item = app && app.getActiveBook();
    if (!item) return;

    const lines = [
      `# ${item.title}`,
      item.author ? `**Author:** ${item.author}` : '',
      `**Progress:** ${app.formatProgressLabel(item)} (${app.computePercent(item)}%)`,
      ''
    ].filter((l) => l !== '');

    if (item.highlights && item.highlights.length > 0) {
      lines.push('## Highlights');
      [...item.highlights].sort((a, b) => a.page - b.page).forEach((h) => {
        lines.push(`- **Page ${h.page}:** ${h.text}`);
      });
      lines.push('');
    }

    if (item.bookmarks && item.bookmarks.length > 0) {
      lines.push('## Bookmarks');
      [...item.bookmarks].sort((a, b) => a.page - b.page).forEach((b) => {
        lines.push(`- **Page ${b.page}**${b.note ? ` — ${b.note}` : ''}`);
      });
      lines.push('');
    }

    if (item.notes && item.notes.trim()) {
      lines.push('## Book Notes');
      lines.push(item.notes.trim());
      lines.push('');
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${item.title.replace(/[^a-z0-9-_]+/gi, '-').slice(0, 48)}-notes.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    app.showToast('Exported notes & highlights as Markdown');
  }

  // ==================== VISUAL THUMBNAIL SCRUBBER ====================
  let thumbObserver = null;
  let thumbRendered = new Set();

  function clearThumbScrubber() {
    if (thumbObserver) {
      thumbObserver.disconnect();
      thumbObserver = null;
    }
    thumbRendered.clear();
    const strip = document.getElementById('pdfThumbScrubberList');
    if (strip) strip.innerHTML = '';
  }

  function buildThumbScrubber() {
    const app = getApp();
    const doc = app && app.getPdfDoc();
    const strip = document.getElementById('pdfThumbScrubberList');
    if (!app || !doc || !strip) return;

    clearThumbScrubber();
    const cur = app.getCurrentPage();

    const frag = document.createDocumentFragment();
    for (let p = 1; p <= doc.numPages; p++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `thumb-slot shrink-0 flex flex-col items-center gap-1 p-1 rounded-lg border transition ${p === cur ? 'ring-2' : 'surface'}`;
      btn.style.borderColor = p === cur ? 'var(--accent)' : 'var(--border-color)';
      btn.dataset.thumbPage = String(p);
      btn.innerHTML = `
        <div class="w-12 h-16 rounded bg-stone-200/60 dark:bg-stone-800/60 overflow-hidden flex items-center justify-center">
          <canvas width="48" height="64" class="w-full h-full object-contain"></canvas>
        </div>
        <span class="text-[10px] font-medium text-muted-c">${p}</span>
      `;
      btn.addEventListener('click', () => {
        app.goToPdfPage(p);
      });
      frag.appendChild(btn);
    }
    strip.appendChild(frag);

    thumbObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const p = Number(entry.target.dataset.thumbPage);
        if (thumbRendered.has(p)) return;
        thumbRendered.add(p);
        renderThumbCanvas(p, entry.target.querySelector('canvas'));
      });
    }, { root: strip, rootMargin: '0px 240px 0px 240px' });

    strip.querySelectorAll('.thumb-slot').forEach((el) => thumbObserver.observe(el));

    // Scroll active thumbnail into view
    const activeSlot = strip.querySelector(`[data-thumb-page="${cur}"]`);
    if (activeSlot) activeSlot.scrollIntoView({ inline: 'center', behavior: 'instant' });
  }

  async function renderThumbCanvas(pageNum, canvas) {
    const app = getApp();
    const doc = app && app.getPdfDoc();
    if (!doc || !canvas) return;
    try {
      const page = await doc.getPage(pageNum);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(96 / base.width, 128 / base.height);
      const vp = page.getViewport({ scale });
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
    } catch (e) {}
  }

  function highlightActiveThumb(pageNum) {
    const strip = document.getElementById('pdfThumbScrubberList');
    if (!strip || strip.closest('#pdfThumbScrubberBar').classList.contains('hidden')) return;
    strip.querySelectorAll('.thumb-slot').forEach((el) => {
      const active = Number(el.dataset.thumbPage) === pageNum;
      el.style.borderColor = active ? 'var(--accent)' : 'var(--border-color)';
      el.classList.toggle('ring-2', active);
    });
  }

  // ==================== PINCH-TO-ZOOM & DOUBLE-TAP SMART ZOOM ====================
  function bindTouchZoomGestures() {
    const container = document.getElementById('pdfCanvasContainer');
    if (!container) return;

    let pinchStartDist = 0;
    let pinchActive = false;
    let pinchRatio = 1;

    function getTouchDist(touches) {
      const dx = touches[0].clientX - touches[1].clientX;
      const dy = touches[0].clientY - touches[1].clientY;
      return Math.hypot(dx, dy);
    }

    container.addEventListener('touchstart', (e) => {
      if (inkActive) return;
      if (e.touches.length === 2) {
        pinchActive = true;
        pinchStartDist = getTouchDist(e.touches);
        pinchRatio = 1;
      }
    }, { passive: true });

    container.addEventListener('touchmove', (e) => {
      if (inkActive || !pinchActive || e.touches.length !== 2 || pinchStartDist <= 0) return;
      e.preventDefault();
      const dist = getTouchDist(e.touches);
      pinchRatio = Math.max(0.6, Math.min(2.4, dist / pinchStartDist));
      const target = document.getElementById('pdfCanvasWrapper').classList.contains('hidden')
        ? document.getElementById('pdfStripContainer')
        : document.getElementById('pdfCanvasWrapper');
      if (target) {
        target.style.transformOrigin = 'center top';
        target.style.transform = `scale(${pinchRatio.toFixed(3)})`;
      }
    }, { passive: false });

    container.addEventListener('touchend', (e) => {
      if (pinchActive && e.touches.length < 2) {
        pinchActive = false;
        const target = document.getElementById('pdfCanvasWrapper').classList.contains('hidden')
          ? document.getElementById('pdfStripContainer')
          : document.getElementById('pdfCanvasWrapper');
        if (target) target.style.transform = '';
        const app = getApp();
        if (app && Math.abs(pinchRatio - 1) > 0.08) {
          const nextScale = Math.max(0.6, Math.min(3.0, Number((app.getPdfScale() * pinchRatio).toFixed(2))));
          app.setPdfScale(nextScale);
        }
        pinchRatio = 1;
        return;
      }

    }, { passive: true });
  }

  // ==================== APPLE PENCIL / FREEHAND INK OVERLAY ====================
  let inkActive = false;
  let inkTool = 'pen'; // 'pen' | 'highlighter' | 'eraser'
  let inkColor = '#DC2626';
  let inkDrawing = false;
  let activeStroke = null;

  function syncInkCanvasSize() {
    const inkCanvas = document.getElementById('pdfInkOverlay');
    const mainCanvas = document.getElementById('pdfCanvas');
    if (!inkCanvas || !mainCanvas) return;
    const w = mainCanvas.clientWidth || mainCanvas.width;
    const h = mainCanvas.clientHeight || mainCanvas.height;
    if (w > 0 && h > 0) {
      inkCanvas.width = w;
      inkCanvas.height = h;
      inkCanvas.style.width = `${w}px`;
      inkCanvas.style.height = `${h}px`;
      redrawInkForCurrentPage();
    }
  }

  function redrawInkForCurrentPage() {
    const app = getApp();
    const inkCanvas = document.getElementById('pdfInkOverlay');
    if (!app || !inkCanvas) return;
    const ctx = inkCanvas.getContext('2d');
    ctx.clearRect(0, 0, inkCanvas.width, inkCanvas.height);

    const item = app.getActiveBook();
    const page = app.getCurrentPage();
    const strokes = (item && item.ink && item.ink[page]) || [];
    for (const s of strokes) {
      drawStroke(ctx, s, inkCanvas.width, inkCanvas.height);
    }
  }

  function drawStroke(ctx, stroke, w, h) {
    if (!stroke.points || stroke.points.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (stroke.tool === 'highlighter') {
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = Math.max(10, w * 0.022);
    } else {
      ctx.globalAlpha = 1.0;
      ctx.lineWidth = Math.max(2, w * 0.004);
    }
    ctx.strokeStyle = stroke.color || '#DC2626';
    ctx.beginPath();
    ctx.moveTo(stroke.points[0][0] * w, stroke.points[0][1] * h);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i][0] * w, stroke.points[i][1] * h);
    }
    ctx.stroke();
    ctx.restore();
  }

  async function saveInkStrokes(strokes) {
    const app = getApp();
    const item = app && app.getActiveBook();
    if (!item) return;
    const page = app.getCurrentPage();
    item.ink = item.ink || {};
    if (strokes.length === 0) {
      delete item.ink[page];
    } else {
      item.ink[page] = strokes;
    }
    await app.dbPutItem(item);
  }

  function setInkMode(enabled) {
    const app = getApp();
    const toolbar = document.getElementById('pdfInkToolbar');
    const inkCanvas = document.getElementById('pdfInkOverlay');
    const toggleBtn = document.getElementById('pdfInkToggleBtn');
    if (!app || !toolbar || !inkCanvas) return;

    if (enabled && app.state.settings.readerMode === 'strip') {
      // Switch smoothly to Single Page mode for precise ink overlay
      app.state.settings.readerMode = 'single';
      app.saveSettings();
      app.syncReaderSettingsUI();
      app.renderActiveReaderMode(app.getCurrentPage());
      app.showToast('Switched to Single Page mode for Apple Pencil / Ink');
    }

    inkActive = enabled;
    toolbar.classList.toggle('hidden', !enabled);
    inkCanvas.classList.toggle('pointer-events-none', !enabled);
    inkCanvas.style.touchAction = enabled ? 'none' : 'auto';
    if (toggleBtn) {
      toggleBtn.classList.toggle('btn-accent', enabled);
      toggleBtn.classList.toggle('surface', !enabled);
    }
    if (enabled) {
      setTimeout(syncInkCanvasSize, 80);
    }
  }

  function bindInkEvents() {
    const inkCanvas = document.getElementById('pdfInkOverlay');
    if (!inkCanvas) return;

    function getNormPt(e) {
      const rect = inkCanvas.getBoundingClientRect();
      return [
        Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
        Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)))
      ];
    }

    ['click', 'touchstart', 'touchmove', 'touchend'].forEach((evtName) => {
      inkCanvas.addEventListener(evtName, (e) => {
        if (!inkActive) return;
        e.stopPropagation();
        if (evtName !== 'click') e.preventDefault();
      }, { passive: false });
    });

    const inkToolbar = document.getElementById('pdfInkToolbar');
    if (inkToolbar) {
      ['click', 'pointerdown', 'touchstart', 'touchend'].forEach((evtName) => {
        inkToolbar.addEventListener(evtName, (e) => e.stopPropagation());
      });
    }

    inkCanvas.addEventListener('pointerdown', (e) => {
      if (!inkActive) return;
      e.preventDefault(); e.stopPropagation();
      inkCanvas.setPointerCapture(e.pointerId);
      const pt = getNormPt(e);

      if (inkTool === 'eraser') {
        const app = getApp();
        const item = app && app.getActiveBook();
        const page = app && app.getCurrentPage();
        if (!item || !item.ink || !item.ink[page]) return;
        const before = item.ink[page].length;
        const filtered = item.ink[page].filter((s) =>
          !s.points.some(([px, py]) => Math.hypot(px - pt[0], py - pt[1]) < 0.035)
        );
        if (filtered.length !== before) {
          saveInkStrokes(filtered).then(redrawInkForCurrentPage);
        }
        return;
      }

      inkDrawing = true;
      activeStroke = { tool: inkTool, color: inkColor, points: [pt] };
    });

    inkCanvas.addEventListener('pointermove', (e) => {
      if (!inkActive || !inkDrawing || !activeStroke) return;
      e.preventDefault(); e.stopPropagation();
      const pt = getNormPt(e);
      activeStroke.points.push(pt);
      redrawInkForCurrentPage();
      drawStroke(inkCanvas.getContext('2d'), activeStroke, inkCanvas.width, inkCanvas.height);
    });

    const finishStroke = async () => {
      if (!inkDrawing || !activeStroke) return;
      inkDrawing = false;
      const app = getApp();
      const item = app && app.getActiveBook();
      if (item && activeStroke.points.length >= 2) {
        const page = app.getCurrentPage();
        item.ink = item.ink || {};
        const list = Array.isArray(item.ink[page]) ? [...item.ink[page]] : [];
        list.push(activeStroke);
        await saveInkStrokes(list);
      }
      activeStroke = null;
      redrawInkForCurrentPage();
    };

    inkCanvas.addEventListener('pointerup', finishStroke);
    inkCanvas.addEventListener('pointercancel', finishStroke);

    // Ink toolbar controls
    document.querySelectorAll('[data-ink-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        inkTool = btn.getAttribute('data-ink-tool');
        document.querySelectorAll('[data-ink-tool]').forEach((b) => {
          const on = b.getAttribute('data-ink-tool') === inkTool;
          b.classList.toggle('btn-accent', on);
          b.classList.toggle('subtle', !on);
        });
      });
    });

    document.querySelectorAll('[data-ink-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        inkColor = btn.getAttribute('data-ink-color');
        document.querySelectorAll('[data-ink-color]').forEach((b) => {
          b.classList.toggle('ring-2', b.getAttribute('data-ink-color') === inkColor);
        });
      });
    });

    const undoBtn = document.getElementById('pdfInkUndoBtn');
    if (undoBtn) {
      undoBtn.addEventListener('click', async () => {
        const app = getApp();
        const item = app && app.getActiveBook();
        const page = app && app.getCurrentPage();
        if (!item || !item.ink || !item.ink[page] || item.ink[page].length === 0) return;
        const list = item.ink[page].slice(0, -1);
        await saveInkStrokes(list);
        redrawInkForCurrentPage();
      });
    }

    const clearBtn = document.getElementById('pdfInkClearBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', async () => {
        await saveInkStrokes([]);
        redrawInkForCurrentPage();
        getApp().showToast('Cleared ink on this page');
      });
    }

    const doneBtn = document.getElementById('pdfInkDoneBtn');
    if (doneBtn) doneBtn.addEventListener('click', () => setInkMode(false));
  }

  // ==================== INIT ====================
  function initPdfTools() {
    const app = getApp();
    if (!app) return;

    applyVisualFilters();
    bindTouchZoomGestures();
    bindInkEvents();

    // Smart Dark Mode buttons
    document.querySelectorAll('[data-smart-dark]').forEach((btn) => {
      btn.addEventListener('click', () => {
        app.state.settings.smartDarkMode = btn.getAttribute('data-smart-dark');
        app.saveSettings();
        applyVisualFilters();
      });
    });

    // Auto-Margin Crop toggle
    const cropBtn = document.getElementById('autoMarginCropToggle');
    if (cropBtn) {
      cropBtn.addEventListener('click', () => {
        app.state.settings.autoMarginCrop = !app.state.settings.autoMarginCrop;
        app.saveSettings();
        applyVisualFilters();
      });
    }

    // TOC & Search Drawer toggle
    const toolsBtn = document.getElementById('pdfToolsDrawerBtn');
    const toolsDrawer = document.getElementById('pdfToolsDrawer');
    if (toolsBtn && toolsDrawer) {
      toolsBtn.addEventListener('click', () => {
        document.getElementById('pdfNotesDrawer').classList.add('hidden');
        document.getElementById('pdfReaderSettingsDrawer').classList.add('hidden');
        toolsDrawer.classList.toggle('hidden');
        if (!toolsDrawer.classList.contains('hidden')) {
          loadPdfOutline(app.getPdfDoc());
        }
      });
    }
    const closeToolsBtn = document.getElementById('closePdfToolsDrawerBtn');
    if (closeToolsBtn && toolsDrawer) {
      closeToolsBtn.addEventListener('click', () => toolsDrawer.classList.add('hidden'));
    }

    // Search form
    const searchForm = document.getElementById('pdfSearchForm');
    if (searchForm) {
      searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        runPdfSearch(document.getElementById('pdfSearchInput').value);
      });
    }
    const prevMatchBtn = document.getElementById('pdfSearchPrevBtn');
    if (prevMatchBtn) prevMatchBtn.addEventListener('click', () => stepSearchMatch(-1));
    const nextMatchBtn = document.getElementById('pdfSearchNextBtn');
    if (nextMatchBtn) nextMatchBtn.addEventListener('click', () => stepSearchMatch(1));

    // Highlights
    document.querySelectorAll('[data-hl-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedHighlightColor = btn.getAttribute('data-hl-color');
        document.querySelectorAll('[data-hl-color]').forEach((b) => {
          b.classList.toggle('ring-2', b.getAttribute('data-hl-color') === selectedHighlightColor);
        });
      });
    });

    const addHlBtn = document.getElementById('pdfAddHighlightBtn');
    if (addHlBtn) {
      addHlBtn.addEventListener('click', async () => {
        const item = app.getActiveBook();
        const input = document.getElementById('pdfHighlightInput');
        if (!item || !input) return;
        const text = input.value.trim();
        if (!text) {
          app.showToast('Enter a quote or highlight note first.');
          return;
        }
        item.highlights = Array.isArray(item.highlights) ? item.highlights : [];
        item.highlights.push({
          id: app.generateId(),
          page: app.getCurrentPage(),
          color: selectedHighlightColor,
          text,
          createdAt: Date.now()
        });
        await app.dbPutItem(item);
        input.value = '';
        renderHighlights(item);
        app.showToast(`Highlight saved on page ${app.getCurrentPage()}`);
      });
    }

    const expMdBtn = document.getElementById('pdfExportMdBtn');
    if (expMdBtn) expMdBtn.addEventListener('click', exportNotesAsMarkdown);

    // Thumbnail Scrubber toggle
    const thumbBtn = document.getElementById('pdfThumbToggleBtn');
    const thumbBar = document.getElementById('pdfThumbScrubberBar');
    if (thumbBtn && thumbBar) {
      thumbBtn.addEventListener('click', () => {
        const willOpen = thumbBar.classList.contains('hidden');
        thumbBar.classList.toggle('hidden', !willOpen);
        thumbBtn.classList.toggle('btn-accent', willOpen);
        thumbBtn.classList.toggle('surface', !willOpen);
        if (willOpen) buildThumbScrubber();
      });
    }

    // Ink toggle
    const inkBtn = document.getElementById('pdfInkToggleBtn');
    if (inkBtn) {
      inkBtn.addEventListener('click', () => setInkMode(!inkActive));
    }
  }

  window.FolioPdfTools = {
    init: initPdfTools,
    applyVisualFilters,
    loadPdfOutline,
    resetSearchCache,
    renderHighlights,
    clearThumbScrubber,
    highlightActiveThumb,
    syncInkCanvasSize,
    redrawInkForCurrentPage,
    setInkMode,
    isInkActive: () => inkActive
  };
})();
