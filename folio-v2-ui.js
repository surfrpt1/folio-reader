/* Folio v2 — Dynamic UI & CSS Injector (keeps index.html lean and maintainable) */
(function () {
  'use strict';

  function injectV2UI() {
    if (document.getElementById('folioV2Style')) return;

    // 1. Extra CSS (Smart Dark Mode, Auto-Crop, EPUB typography)
    const style = document.createElement('style');
    style.id = 'folioV2Style';
    style.textContent = `
      html, body { touch-action: manipulation; }
      .smart-dark-warm canvas {
        filter: invert(0.9) hue-rotate(180deg) sepia(0.14) contrast(0.95) !important;
      }
      .smart-dark-invert canvas {
        filter: invert(0.94) hue-rotate(180deg) contrast(0.98) !important;
      }
      .auto-crop-active #pdfCanvasWrapper > div,
      .auto-crop-active .strip-page-slot {
        overflow: hidden;
      }
      .auto-crop-active #pdfCanvas,
      .auto-crop-active #pdfCanvasSecond,
      .auto-crop-active .strip-page-slot canvas {
        transform: scale(1.13);
        transform-origin: center center;
      }
      #epubContentBody p { margin-bottom: 1em; }
      #epubContentBody h1, #epubContentBody h2, #epubContentBody h3 {
        font-weight: 700; line-height: 1.3; margin: 1.4em 0 0.6em;
      }
      #epubContentBody img { max-width: 100%; height: auto; border-radius: 8px; margin: 1em auto; display: block; }
    `;
    document.head.appendChild(style);

    // 2. Stats button in Library Header
    const lockBtn = document.getElementById('lockHeaderBtn');
    if (lockBtn && !document.getElementById('statsHeaderBtn')) {
      lockBtn.insertAdjacentHTML('beforebegin', `
        <button id="statsHeaderBtn" type="button" title="Reading Stats & Streak" class="h-10 px-3 rounded-xl surface border flex items-center gap-1.5 text-sm font-medium text-sub hover:text-main transition">
          <i data-lucide="bar-chart-3" class="w-4 h-4"></i>
          <span class="hidden lg:inline">Stats</span>
        </button>
      `);
    }

    // 3. EPUB & CBZ filter tabs + Series toggle + Shelf bar
    const pdfTab = document.querySelector('#filterTabs [data-filter="pdf"]');
    if (pdfTab && !document.querySelector('#filterTabs [data-filter="epub"]')) {
      pdfTab.insertAdjacentHTML('afterend', `
        <button type="button" data-filter="epub" class="filter-tab h-9 px-3.5 rounded-xl text-sm font-medium whitespace-nowrap transition">EPUB</button>
        <button type="button" data-filter="cbz" class="filter-tab h-9 px-3.5 rounded-xl text-sm font-medium whitespace-nowrap transition">CBZ</button>
      `);
    }

    const sortSel = document.getElementById('sortSelect');
    if (sortSel && !document.getElementById('groupSeriesBtn')) {
      sortSel.insertAdjacentHTML('afterend', `
        <button id="groupSeriesBtn" type="button" title="Group multi-volume Series into stacks" class="h-9 px-3 rounded-xl surface border text-xs font-medium text-main whitespace-nowrap flex items-center gap-1.5 hover:opacity-85 transition">
          <i data-lucide="layers" class="w-3.5 h-3.5"></i>
          <span class="hidden sm:inline">Series</span>
        </button>
      `);
      const filterSection = sortSel.closest('section');
      if (filterSection && !document.getElementById('shelfBar')) {
        filterSection.insertAdjacentHTML('afterend', `<section id="shelfBar" class="flex items-center gap-1.5 overflow-x-auto pb-1"></section>`);
      }
    }

    // 4. PDF Reader Top HUD buttons (TOC/Search, Filmstrip, Apple Pencil Ink)
    const readerSettingsBtn = document.getElementById('pdfReaderSettingsBtn');
    if (readerSettingsBtn && !document.getElementById('pdfToolsDrawerBtn')) {
      readerSettingsBtn.insertAdjacentHTML('beforebegin', `
        <button id="pdfToolsDrawerBtn" type="button" title="Table of Contents & Search" class="h-9 px-2.5 rounded-xl surface border text-xs font-medium text-main flex items-center gap-1 hover:opacity-80 transition">
          <i data-lucide="list-tree" class="w-4 h-4"></i>
          <span class="hidden lg:inline">TOC / Search</span>
        </button>
        <button id="pdfThumbToggleBtn" type="button" title="Page Thumbnail Filmstrip" class="h-9 w-9 rounded-xl surface border flex items-center justify-center text-main hover:opacity-80 transition">
          <i data-lucide="gallery-horizontal-end" class="w-4 h-4"></i>
        </button>
        <button id="pdfInkToggleBtn" type="button" title="Apple Pencil & Ink Overlay" class="h-9 w-9 rounded-xl surface border flex items-center justify-center text-main hover:opacity-80 transition">
          <i data-lucide="pen-tool" class="w-4 h-4"></i>
        </button>
      `);
    }

    // 5. Ink Overlay Canvas on #pdfCanvas
    const pdfCanvas = document.getElementById('pdfCanvas');
    if (pdfCanvas && !document.getElementById('pdfInkOverlay')) {
      pdfCanvas.parentElement.classList.add('relative');
      pdfCanvas.insertAdjacentHTML('afterend', `<canvas id="pdfInkOverlay" class="pointer-events-none absolute inset-0 z-10"></canvas>`);
    }

    // 6. Floating Ink Toolbar, Next Volume Banner, TOC/Search Drawer
    const settingsDrawer = document.getElementById('pdfReaderSettingsDrawer');
    if (settingsDrawer && !document.getElementById('pdfToolsDrawer')) {
      settingsDrawer.insertAdjacentHTML('beforebegin', `
        <div id="pdfInkToolbar" class="hidden fixed top-20 left-1/2 -translate-x-1/2 z-30 surface border rounded-2xl px-3 py-2 shadow-xl flex items-center gap-2 flex-wrap">
          <button type="button" data-ink-tool="pen" class="h-8 px-2.5 rounded-lg btn-accent text-xs font-semibold">Pen</button>
          <button type="button" data-ink-tool="highlighter" class="h-8 px-2.5 rounded-lg subtle text-xs font-medium text-main">Highlight</button>
          <button type="button" data-ink-tool="eraser" class="h-8 px-2.5 rounded-lg subtle text-xs font-medium text-main">Eraser</button>
          <div class="flex items-center gap-1.5 px-1">
            <button type="button" data-ink-color="#DC2626" class="w-5 h-5 rounded-full ring-2 ring-offset-1" style="background:#DC2626;"></button>
            <button type="button" data-ink-color="#2563EB" class="w-5 h-5 rounded-full" style="background:#2563EB;"></button>
            <button type="button" data-ink-color="#FACC15" class="w-5 h-5 rounded-full" style="background:#FACC15;"></button>
            <button type="button" data-ink-color="#16A34A" class="w-5 h-5 rounded-full" style="background:#16A34A;"></button>
          </div>
          <button type="button" id="pdfInkUndoBtn" class="h-8 px-2 rounded-lg subtle text-xs text-sub hover:text-main">Undo</button>
          <button type="button" id="pdfInkClearBtn" class="h-8 px-2 rounded-lg subtle text-xs text-red-500">Clear</button>
          <button type="button" id="pdfInkDoneBtn" class="h-8 px-2.5 rounded-lg btn-accent text-xs font-semibold">Done</button>
        </div>

        <div id="nextVolumeBanner" class="hidden fixed bottom-20 left-1/2 -translate-x-1/2 z-30 surface border rounded-2xl px-4 py-2.5 shadow-xl flex items-center gap-3">
          <div class="min-w-0">
            <p class="text-[10px] uppercase font-semibold text-muted-c">End of Volume</p>
            <p id="nextVolumeTitle" class="text-xs font-semibold text-main truncate max-w-[200px]"></p>
          </div>
          <button id="nextVolumeGoBtn" type="button" class="h-8 px-3 rounded-xl btn-accent text-xs font-semibold shrink-0">Next Vol →</button>
        </div>

        <aside id="pdfToolsDrawer" class="hidden w-80 max-w-[88vw] border-l surface flex flex-col shrink-0 overflow-hidden z-20">
          <div class="p-4 border-b flex items-center justify-between" style="border-color: var(--border-color);">
            <h3 class="font-semibold text-sm text-main">Contents &amp; Search</h3>
            <button id="closePdfToolsDrawerBtn" type="button" class="w-8 h-8 rounded-lg subtle flex items-center justify-center text-sub hover:text-main"><i data-lucide="x" class="w-4 h-4"></i></button>
          </div>
          <div class="p-3.5 border-b space-y-2" style="border-color: var(--border-color);">
            <form id="pdfSearchForm" class="flex items-center gap-1.5">
              <input id="pdfSearchInput" type="text" placeholder="Search text in PDF..." class="flex-1 h-9 px-3 rounded-xl surface border text-xs text-main focus:outline-none" />
              <button type="submit" class="h-9 px-3 rounded-xl btn-accent text-xs font-semibold shrink-0">Find</button>
            </form>
            <div class="flex items-center justify-between text-[11px] text-muted-c">
              <span id="pdfSearchStatus"></span>
              <div class="flex items-center gap-1">
                <button type="button" id="pdfSearchPrevBtn" class="h-6 px-2 rounded subtle text-main">Prev</button>
                <button type="button" id="pdfSearchNextBtn" class="h-6 px-2 rounded subtle text-main">Next</button>
              </div>
            </div>
            <div id="pdfSearchResults" class="space-y-1.5 max-h-44 overflow-y-auto"></div>
          </div>
          <div class="flex-1 overflow-y-auto p-3.5 space-y-2">
            <p class="text-[11px] font-semibold uppercase tracking-wider text-muted-c">Table of Contents</p>
            <div id="pdfTocList" class="space-y-1.5"></div>
          </div>
        </aside>
      `);

      // Smart Dark Mode & Auto-Margin Crop inside Reader Settings Drawer
      settingsDrawer.insertAdjacentHTML('beforeend', `
        <div class="px-4 pb-4 space-y-4 border-t pt-4" style="border-color: var(--border-color);">
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-wider text-muted-c mb-2">Smart Dark Mode (Page Invert)</p>
            <div class="grid grid-cols-3 gap-1.5">
              <button type="button" data-smart-dark="off" class="h-8 rounded-lg surface border text-xs font-medium text-main">Off</button>
              <button type="button" data-smart-dark="warm" class="h-8 rounded-lg surface border text-xs font-medium text-main">Warm Dark</button>
              <button type="button" data-smart-dark="invert" class="h-8 rounded-lg surface border text-xs font-medium text-main">Deep Dark</button>
            </div>
          </div>
          <div class="flex items-center justify-between">
            <div>
              <p class="text-xs font-semibold text-main">Auto-Margin Crop</p>
              <p class="text-[11px] text-muted-c">Trim excess white page margins</p>
            </div>
            <button type="button" id="autoMarginCropToggle" class="h-8 px-3 rounded-lg surface border text-xs font-semibold text-main">Off</button>
          </div>
        </div>
      `);
    }

    // 7. Color Highlights & Export .md in #pdfNotesDrawer
    const scratchpad = document.getElementById('pdfScratchpad');
    if (scratchpad && !document.getElementById('pdfHighlightList')) {
      const wrap = scratchpad.parentElement;
      wrap.insertAdjacentHTML('beforebegin', `
        <div class="space-y-2 pt-2 border-t" style="border-color: var(--border-color);">
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wider text-muted-c">Highlights</p>
            <div class="flex items-center gap-1.5">
              <button type="button" data-hl-color="#FDE047" class="w-4 h-4 rounded-full ring-2 ring-offset-1" style="background:#FDE047;"></button>
              <button type="button" data-hl-color="#86EFAC" class="w-4 h-4 rounded-full" style="background:#86EFAC;"></button>
              <button type="button" data-hl-color="#93C5FD" class="w-4 h-4 rounded-full" style="background:#93C5FD;"></button>
              <button type="button" data-hl-color="#F9A8D4" class="w-4 h-4 rounded-full" style="background:#F9A8D4;"></button>
            </div>
          </div>
          <div class="flex gap-1.5">
            <input id="pdfHighlightInput" type="text" placeholder="Save quote / highlight for page..." class="flex-1 h-8 px-2.5 rounded-lg surface border text-xs text-main focus:outline-none" />
            <button type="button" id="pdfAddHighlightBtn" class="h-8 px-2.5 rounded-lg btn-accent text-xs font-semibold shrink-0">Add</button>
          </div>
          <div id="pdfHighlightList" class="space-y-1.5"></div>
        </div>
      `);
      const lbl = wrap.querySelector('label');
      if (lbl) {
        lbl.classList.add('flex', 'items-center', 'justify-between');
        lbl.insertAdjacentHTML('beforeend', `<button type="button" id="pdfExportMdBtn" class="text-[11px] font-semibold normal-case hover:underline" style="color: var(--accent);">Export .md</button>`);
      }
    }

    // 8. Visual Thumbnail Scrubber Bar above #pdfBottomHud
    const bottomHud = document.getElementById('pdfBottomHud');
    if (bottomHud && !document.getElementById('pdfThumbScrubberBar')) {
      bottomHud.insertAdjacentHTML('beforebegin', `
        <div id="pdfThumbScrubberBar" class="hidden relative z-20 border-t surface px-3 py-2 shrink-0">
          <div id="pdfThumbScrubberList" class="flex items-center gap-2 overflow-x-auto pb-1"></div>
        </div>
      `);
    }

    // 9. Upgrade Add Book Upload Form (accept PDF/EPUB/CBZ/ZIP + Shelf select)
    const fileInput = document.getElementById('pdfFileInput');
    if (fileInput) {
      fileInput.setAttribute('accept', 'application/pdf,.pdf,application/epub+zip,.epub,application/zip,.cbz,.zip');
    }
    const fileLbl = document.getElementById('pdfFileNameLabel');
    if (fileLbl) fileLbl.textContent = 'Tap to choose a PDF, EPUB, or CBZ/ZIP file';
    const submitBtn = document.getElementById('submitPdfBtn');
    if (submitBtn) submitBtn.innerHTML = '<span>Save Book</span>';
    const tagInput = document.getElementById('pdfTagInput');
    if (tagInput && !document.getElementById('pdfShelfInput')) {
      tagInput.parentElement.insertAdjacentHTML('afterend', `
        <div>
          <label for="pdfShelfInput" class="block text-xs font-medium text-sub mb-1">Shelf</label>
          <select id="pdfShelfInput" class="w-full h-10 px-3 rounded-xl surface border text-sm text-main focus:outline-none">
            <option value="">No Shelf</option>
          </select>
        </div>
      `);
    }

    // 10. Full .folio Vault Backup + Storage Manager inside Settings Modal
    const exportJsonBtn = document.getElementById('exportBackupBtn');
    if (exportJsonBtn && !document.getElementById('exportFullVaultBtn')) {
      const backupSection = exportJsonBtn.closest('.space-y-2\\.5') || exportJsonBtn.parentElement.parentElement;
      backupSection.insertAdjacentHTML('beforebegin', `
        <div class="space-y-2.5">
          <h4 class="font-semibold text-sm text-main flex items-center gap-1.5">
            <i data-lucide="archive" class="w-4 h-4"></i>
            <span>Full Vault Archive (.folio)</span>
          </h4>
          <p class="text-xs text-sub">Export or restore a complete <strong>.folio</strong> archive including all local PDF/EPUB/CBZ binaries, notes, highlights, ink drawings, and reading stats.</p>
          <div class="flex flex-wrap gap-2">
            <button id="exportFullVaultBtn" type="button" class="h-9 px-3.5 rounded-xl btn-accent text-xs font-semibold flex items-center gap-1.5">
              <i data-lucide="package" class="w-3.5 h-3.5"></i>
              <span>Export Full Vault (.folio)</span>
            </button>
            <button id="importFullVaultBtn" type="button" class="h-9 px-3.5 rounded-xl surface border text-xs font-semibold text-main flex items-center gap-1.5 hover:opacity-80">
              <i data-lucide="folder-up" class="w-3.5 h-3.5"></i>
              <span>Restore .folio Vault</span>
            </button>
            <input id="importFullVaultInput" type="file" accept=".folio,.zip,application/zip" class="hidden" />
          </div>
        </div>

        <div class="space-y-2.5 pt-2 border-t" style="border-color: var(--border-color);">
          <div class="flex items-center justify-between">
            <h4 class="font-semibold text-sm text-main flex items-center gap-1.5">
              <i data-lucide="hard-drive" class="w-4 h-4"></i>
              <span>On-Device Storage Manager</span>
            </h4>
            <span id="storageQuotaSummary" class="text-[11px] font-medium text-muted-c">Calculating...</span>
          </div>
          <div class="h-2 rounded-full subtle overflow-hidden">
            <div id="storageQuotaBar" class="h-full rounded-full transition-all" style="background-color: var(--accent); width: 4%;"></div>
          </div>
          <div id="storageBookList" class="space-y-2 max-h-48 overflow-y-auto pt-1"></div>
        </div>
      `);
    }

    // 11. Append EPUB Reader View, Edit Book Modal, Series Modal, Stats Modal before #toast
    const toast = document.getElementById('toast');
    if (toast && !document.getElementById('epubReaderView')) {
      toast.insertAdjacentHTML('beforebegin', `
        <div id="epubReaderView" class="hidden fixed inset-0 z-40 flex flex-col" style="background-color: var(--bg-app);">
          <div class="safe-top border-b surface shrink-0">
            <div class="h-14 px-3 sm:px-5 flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <button id="epubBackBtn" type="button" class="h-9 px-3 rounded-xl subtle text-sm font-medium text-main flex items-center gap-1.5 shrink-0">
                  <i data-lucide="arrow-left" class="w-4 h-4"></i>
                  <span class="hidden sm:inline">Library</span>
                </button>
                <h2 id="epubReaderTitle" class="text-sm font-semibold text-main truncate"></h2>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button id="epubTocBtn" type="button" class="h-9 px-3 rounded-xl surface border text-xs font-medium text-main flex items-center gap-1.5">
                  <i data-lucide="list" class="w-4 h-4"></i>
                  <span class="hidden sm:inline">Chapters</span>
                </button>
                <button id="epubSettingsBtn" type="button" class="h-9 px-3 rounded-xl surface border text-xs font-medium text-main flex items-center gap-1.5">
                  <i data-lucide="type" class="w-4 h-4"></i>
                  <span class="hidden sm:inline">Typography &amp; Notes</span>
                </button>
              </div>
            </div>
          </div>
          <div class="flex-1 flex overflow-hidden relative">
            <div id="epubScrollArea" class="flex-1 overflow-y-auto px-5 sm:px-10 py-8">
              <article id="epubContentBody" class="mx-auto pb-24"></article>
            </div>
            <aside id="epubTocDrawer" class="hidden w-80 max-w-[85vw] border-l surface flex flex-col shrink-0 overflow-hidden z-20">
              <div class="p-4 border-b flex items-center justify-between" style="border-color: var(--border-color);">
                <h3 class="font-semibold text-sm text-main">Table of Contents</h3>
                <button id="closeEpubTocBtn" type="button" class="w-8 h-8 rounded-lg subtle flex items-center justify-center text-sub"><i data-lucide="x" class="w-4 h-4"></i></button>
              </div>
              <div id="epubTocList" class="flex-1 overflow-y-auto p-3 space-y-1.5"></div>
            </aside>
            <aside id="epubSettingsDrawer" class="hidden w-80 max-w-[85vw] border-l surface flex flex-col shrink-0 overflow-hidden z-20">
              <div class="p-4 border-b flex items-center justify-between" style="border-color: var(--border-color);">
                <h3 class="font-semibold text-sm text-main">Typography &amp; Notes</h3>
                <button id="closeEpubSettingsBtn" type="button" class="w-8 h-8 rounded-lg subtle flex items-center justify-center text-sub"><i data-lucide="x" class="w-4 h-4"></i></button>
              </div>
              <div class="flex-1 overflow-y-auto p-4 space-y-4">
                <div>
                  <p class="text-[11px] font-semibold uppercase text-muted-c mb-1.5">Theme</p>
                  <div class="grid grid-cols-3 gap-1.5">
                    <button type="button" data-epub-theme="light" class="h-8 rounded-lg surface border text-xs font-medium text-main">Paper</button>
                    <button type="button" data-epub-theme="sepia" class="h-8 rounded-lg surface border text-xs font-medium text-main">Sepia</button>
                    <button type="button" data-epub-theme="dark" class="h-8 rounded-lg surface border text-xs font-medium text-main">Dark</button>
                  </div>
                </div>
                <div>
                  <p class="text-[11px] font-semibold uppercase text-muted-c mb-1.5">Font</p>
                  <div class="grid grid-cols-3 gap-1.5">
                    <button type="button" data-epub-font="serif" class="h-8 rounded-lg surface border text-xs font-medium text-main">Serif</button>
                    <button type="button" data-epub-font="sans" class="h-8 rounded-lg surface border text-xs font-medium text-main">Sans</button>
                    <button type="button" data-epub-font="system" class="h-8 rounded-lg surface border text-xs font-medium text-main">System</button>
                  </div>
                </div>
                <div class="flex items-center justify-between">
                  <span class="text-xs font-medium text-sub">Font Size</span>
                  <div class="flex items-center gap-2">
                    <button type="button" id="epubFontDecBtn" class="w-8 h-8 rounded-lg surface border text-sm font-bold text-main">-</button>
                    <span id="epubFontSizeLabel" class="text-xs font-semibold text-main w-10 text-center">18px</span>
                    <button type="button" id="epubFontIncBtn" class="w-8 h-8 rounded-lg surface border text-sm font-bold text-main">+</button>
                  </div>
                </div>
                <div class="flex items-center justify-between">
                  <span class="text-xs font-medium text-sub">Line Height</span>
                  <div class="flex items-center gap-2">
                    <button type="button" id="epubLhDecBtn" class="w-8 h-8 rounded-lg surface border text-sm font-bold text-main">-</button>
                    <span id="epubLineHeightLabel" class="text-xs font-semibold text-main w-10 text-center">1.7</span>
                    <button type="button" id="epubLhIncBtn" class="w-8 h-8 rounded-lg surface border text-sm font-bold text-main">+</button>
                  </div>
                </div>
                <div>
                  <p class="text-[11px] font-semibold uppercase text-muted-c mb-1.5">Margins</p>
                  <div class="grid grid-cols-3 gap-1.5">
                    <button type="button" data-epub-margin="compact" class="h-8 rounded-lg surface border text-xs font-medium text-main">Compact</button>
                    <button type="button" data-epub-margin="normal" class="h-8 rounded-lg surface border text-xs font-medium text-main">Normal</button>
                    <button type="button" data-epub-margin="wide" class="h-8 rounded-lg surface border text-xs font-medium text-main">Wide</button>
                  </div>
                </div>
                <div class="pt-2 border-t" style="border-color: var(--border-color);">
                  <label for="epubScratchpad" class="block text-[11px] font-semibold uppercase text-muted-c mb-1.5">Book Notes (Auto-Saved)</label>
                  <textarea id="epubScratchpad" rows="6" placeholder="Write chapter notes or quotes..." class="w-full p-2.5 rounded-xl surface border text-xs text-main focus:outline-none"></textarea>
                </div>
              </div>
            </aside>
          </div>
          <div class="safe-bottom px-4 py-3 border-t surface flex items-center gap-3 shrink-0">
            <button id="epubPrevBtn" type="button" class="h-9 px-3 rounded-xl subtle text-xs font-semibold text-main">Prev Ch</button>
            <input id="epubChapterSlider" type="range" min="1" max="1" value="1" class="folio-range flex-1" />
            <span id="epubChapterLabel" class="text-xs font-semibold text-main whitespace-nowrap">Ch 1 / 1</span>
            <button id="epubNextBtn" type="button" class="h-9 px-3 rounded-xl btn-accent text-xs font-semibold">Next Ch</button>
          </div>
        </div>

        <div id="editBookModal" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div class="surface border rounded-2xl w-full max-w-md max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div class="px-5 py-4 border-b flex items-center justify-between" style="border-color: var(--border-color);">
              <h3 class="font-serif-editorial text-lg font-semibold text-main">Edit Book Details</h3>
              <button id="closeEditBookBtn" type="button" class="w-8 h-8 rounded-lg subtle flex items-center justify-center text-sub"><i data-lucide="x" class="w-4 h-4"></i></button>
            </div>
            <form id="editBookForm" class="p-5 overflow-y-auto space-y-3.5">
              <div class="flex items-center gap-3">
                <div id="editCoverPreview" class="w-12 h-16 rounded-lg overflow-hidden shrink-0"></div>
                <div>
                  <label class="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl surface border text-xs font-medium text-main cursor-pointer hover:opacity-80">
                    <i data-lucide="image" class="w-3.5 h-3.5"></i>
                    <span>Upload Custom Cover</span>
                    <input id="editCoverFileInput" type="file" accept="image/*" class="hidden" />
                  </label>
                  <p class="text-[11px] text-muted-c mt-1">Auto-resized for fast iPad loading</p>
                </div>
              </div>
              <div>
                <label class="block text-xs font-medium text-sub mb-1">Title</label>
                <input id="editBookTitleInput" type="text" required class="w-full h-9 px-3 rounded-xl surface border text-sm text-main focus:outline-none" />
              </div>
              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label class="block text-xs font-medium text-sub mb-1">Author</label>
                  <input id="editBookAuthorInput" type="text" class="w-full h-9 px-3 rounded-xl surface border text-sm text-main focus:outline-none" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-sub mb-1">Tag</label>
                  <input id="editBookTagInput" type="text" class="w-full h-9 px-3 rounded-xl surface border text-sm text-main focus:outline-none" />
                </div>
              </div>
              <div>
                <label class="block text-xs font-medium text-sub mb-1">Shelf</label>
                <select id="editBookShelfInput" class="w-full h-9 px-3 rounded-xl surface border text-sm text-main focus:outline-none"></select>
              </div>
              <div class="grid grid-cols-3 gap-2.5">
                <div class="col-span-2">
                  <label class="block text-xs font-medium text-sub mb-1">Series Name</label>
                  <input id="editBookSeriesInput" type="text" placeholder="e.g. Berserk, Harrison's" class="w-full h-9 px-3 rounded-xl surface border text-sm text-main focus:outline-none" />
                </div>
                <div>
                  <label class="block text-xs font-medium text-sub mb-1">Vol #</label>
                  <input id="editBookVolumeInput" type="number" min="1" placeholder="1" class="w-full h-9 px-3 rounded-xl surface border text-sm text-main focus:outline-none" />
                </div>
              </div>
              <div class="flex justify-end gap-2 pt-2">
                <button type="submit" class="h-9 px-4 rounded-xl btn-accent text-xs font-semibold">Save Changes</button>
              </div>
            </form>
          </div>
        </div>

        <div id="seriesModal" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div class="surface border rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div class="px-5 py-4 border-b flex items-center justify-between" style="border-color: var(--border-color);">
              <div>
                <h3 id="seriesModalTitle" class="font-serif-editorial text-lg font-semibold text-main"></h3>
                <p id="seriesModalSub" class="text-xs text-muted-c"></p>
              </div>
              <button id="closeSeriesModalBtn" type="button" class="w-8 h-8 rounded-lg subtle flex items-center justify-center text-sub"><i data-lucide="x" class="w-4 h-4"></i></button>
            </div>
            <div id="seriesVolumeList" class="p-4 overflow-y-auto space-y-2.5"></div>
          </div>
        </div>

        <div id="statsModal" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div class="surface border rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div class="px-5 py-4 border-b flex items-center justify-between" style="border-color: var(--border-color);">
              <h3 class="font-serif-editorial text-lg font-semibold text-main">Reading Stats &amp; Streak</h3>
              <button id="closeStatsBtn" type="button" class="w-8 h-8 rounded-lg subtle flex items-center justify-center text-sub"><i data-lucide="x" class="w-4 h-4"></i></button>
            </div>
            <div class="p-5 space-y-4">
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div class="subtle rounded-xl p-3 text-center">
                  <p class="text-[11px] text-muted-c">Today</p>
                  <p id="statTodayPages" class="text-lg font-bold text-main">0</p>
                  <p class="text-[10px] text-muted-c">pages</p>
                </div>
                <div class="subtle rounded-xl p-3 text-center">
                  <p class="text-[11px] text-muted-c">Streak</p>
                  <p id="statStreakDays" class="text-lg font-bold" style="color: var(--accent);">0d</p>
                  <p class="text-[10px] text-muted-c">active</p>
                </div>
                <div class="subtle rounded-xl p-3 text-center">
                  <p class="text-[11px] text-muted-c">Time</p>
                  <p id="statTotalMinutes" class="text-lg font-bold text-main">0m</p>
                  <p class="text-[10px] text-muted-c">logged</p>
                </div>
                <div class="subtle rounded-xl p-3 text-center">
                  <p class="text-[11px] text-muted-c">Finished</p>
                  <p id="statFinishedBooks" class="text-lg font-bold text-main">0</p>
                  <p class="text-[10px] text-muted-c">books</p>
                </div>
              </div>
              <div>
                <div class="flex items-center justify-between mb-2">
                  <p class="text-xs font-semibold text-main">Last 14 Days</p>
                  <span class="text-[11px] text-muted-c"><span id="statTotalHighlights">0</span> highlights saved</span>
                </div>
                <div id="statsChartBars" class="flex items-end gap-1.5 pt-2"></div>
              </div>
            </div>
          </div>
        </div>
      `);
    }
  }

  window.FolioV2UI = { inject: injectV2UI };
})();
