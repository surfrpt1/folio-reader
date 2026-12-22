/* Folio v3 — Dynamic UI & CSS Injector (Read Aloud, Flashcards, EPUB Search/Highlights, Reading Ruler, Custom Themes, Trash) */
(function () {
  'use strict';

  function injectV3UI() {
    if (document.getElementById('folioV3Style')) return;

    // 1. Extra CSS (Custom Themes: OLED, Sage, Midnight + TTS highlight + Reading Ruler)
    const style = document.createElement('style');
    style.id = 'folioV3Style';
    style.textContent = `
      html[data-folio-theme="oled"] {
        --bg-app: #000000;
        --bg-surface: #0A0A0A;
        --bg-subtle: #141414;
        --text-primary: #F5F5F4;
        --text-secondary: #A8A29E;
        --text-muted: #78716C;
        --border-color: #262626;
        --accent: #E88D67;
        --accent-soft: rgba(232, 141, 103, 0.16);
      }
      html[data-folio-theme="sage"] {
        --bg-app: #EEF3EE;
        --bg-surface: #F7FAF7;
        --bg-subtle: #E1EAE1;
        --text-primary: #1F2D21;
        --text-secondary: #435645;
        --text-muted: #6C806E;
        --border-color: #CBD9CC;
        --accent: #2F6F4E;
        --accent-soft: rgba(47, 111, 78, 0.12);
      }
      html[data-folio-theme="midnight"] {
        --bg-app: #0B1220;
        --bg-surface: #111A2E;
        --bg-subtle: #192540;
        --text-primary: #E2E8F0;
        --text-secondary: #94A3B8;
        --text-muted: #64748B;
        --border-color: #243252;
        --accent: #60A5FA;
        --accent-soft: rgba(96, 165, 250, 0.16);
      }
      .tts-active-block {
        background-color: var(--accent-soft) !important;
        border-left: 3px solid var(--accent);
        padding-left: 10px;
        border-radius: 6px;
        transition: background-color 0.2s ease;
      }
      #readingRulerOverlay {
        position: fixed;
        inset: 0;
        z-index: 25;
        pointer-events: none;
      }
      #readingRulerBand {
        position: fixed;
        left: 0;
        right: 0;
        height: 84px;
        border-top: 2px solid var(--accent);
        border-bottom: 2px solid var(--accent);
        background: transparent;
        box-shadow: 0 0 0 2000px rgba(0, 0, 0, 0.42);
        pointer-events: none;
        touch-action: none;
      }
      #readingRulerHandle {
        position: fixed;
        right: 12px;
        width: 40px;
        height: 36px;
        border-radius: 9999px;
        background-color: var(--accent);
        color: #fff;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 16px;
        font-weight: 700;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
        pointer-events: auto;
        cursor: ns-resize;
        touch-action: none;
        z-index: 26;
      }
    `;
    document.head.appendChild(style);

    // 2. Flashcards button in Library Header
    const statsBtn = document.getElementById('statsHeaderBtn');
    if (statsBtn && !document.getElementById('flashcardsHeaderBtn')) {
      statsBtn.insertAdjacentHTML('beforebegin', `
        <button id="flashcardsHeaderBtn" type="button" title="Flashcards & Active Recall" class="h-10 px-3 rounded-xl surface border flex items-center gap-1.5 text-sm font-medium text-sub hover:text-main transition">
          <i data-lucide="brain" class="w-4 h-4"></i>
          <span class="hidden lg:inline">Study</span>
        </button>
      `);
    }

    // 3. Read Aloud (TTS) & Reading Ruler buttons in PDF Reader Top HUD
    const pdfToolsBtn = document.getElementById('pdfToolsDrawerBtn');
    if (pdfToolsBtn && !document.getElementById('pdfTtsToggleBtn')) {
      pdfToolsBtn.insertAdjacentHTML('beforebegin', `
        <button id="pdfTtsToggleBtn" type="button" title="Read Aloud (Offline TTS)" class="h-9 w-9 rounded-xl surface border flex items-center justify-center text-main hover:opacity-80 transition">
          <i data-lucide="volume-2" class="w-4 h-4"></i>
        </button>
        <button id="pdfRulerToggleBtn" type="button" title="Reading Ruler / Focus Band" class="h-9 w-9 rounded-xl surface border flex items-center justify-center text-main hover:opacity-80 transition">
          <i data-lucide="scan-line" class="w-4 h-4"></i>
        </button>
      `);
    }

    // 4. Read Aloud & Reading Ruler buttons in EPUB Reader Top HUD
    const epubTocBtn = document.getElementById('epubTocBtn');
    if (epubTocBtn && !document.getElementById('epubTtsToggleBtn')) {
      epubTocBtn.insertAdjacentHTML('beforebegin', `
        <button id="epubTtsToggleBtn" type="button" title="Read Aloud (Offline TTS)" class="h-9 w-9 rounded-xl surface border flex items-center justify-center text-main hover:opacity-80 transition">
          <i data-lucide="volume-2" class="w-4 h-4"></i>
        </button>
        <button id="epubRulerToggleBtn" type="button" title="Reading Ruler / Focus Band" class="h-9 w-9 rounded-xl surface border flex items-center justify-center text-main hover:opacity-80 transition">
          <i data-lucide="scan-line" class="w-4 h-4"></i>
        </button>
      `);
    }

    // 5. Export Annotated PDF button inside #pdfInkToolbar
    const inkDoneBtn = document.getElementById('pdfInkDoneBtn');
    if (inkDoneBtn && !document.getElementById('pdfExportAnnotatedBtn')) {
      inkDoneBtn.insertAdjacentHTML('beforebegin', `
        <button type="button" id="pdfExportAnnotatedBtn" class="h-8 px-2.5 rounded-lg surface border text-xs font-semibold text-main hover:opacity-80" title="Flatten ink strokes into a downloadable PDF">Export PDF</button>
      `);
    }

    // 6. EPUB Search & Highlights inside #epubSettingsDrawer
    const epubScratchpad = document.getElementById('epubScratchpad');
    if (epubScratchpad && !document.getElementById('epubSearchInput')) {
      const wrap = epubScratchpad.parentElement;
      wrap.insertAdjacentHTML('beforebegin', `
        <div class="pt-2 border-t space-y-2" style="border-color: var(--border-color);">
          <p class="text-[11px] font-semibold uppercase text-muted-c">Search in EPUB</p>
          <form id="epubSearchForm" class="flex items-center gap-1.5">
            <input id="epubSearchInput" type="text" placeholder="Search chapters..." class="flex-1 h-8 px-2.5 rounded-lg surface border text-xs text-main focus:outline-none" />
            <button type="submit" class="h-8 px-2.5 rounded-lg btn-accent text-xs font-semibold shrink-0">Find</button>
          </form>
          <p id="epubSearchStatus" class="text-[11px] text-muted-c"></p>
          <div id="epubSearchResults" class="space-y-1.5 max-h-40 overflow-y-auto"></div>
        </div>
        <div class="pt-2 border-t space-y-2" style="border-color: var(--border-color);">
          <div class="flex items-center justify-between">
            <p class="text-[11px] font-semibold uppercase text-muted-c">Highlights</p>
            <button type="button" id="epubExportMdBtn" class="text-[11px] font-semibold hover:underline" style="color: var(--accent);">Export .md</button>
          </div>
          <p class="text-[11px] text-muted-c">Select text inside a chapter to highlight it.</p>
          <div id="epubHighlightList" class="space-y-1.5"></div>
        </div>
      `);
    }

    // 7. Custom Themes + Library Digest + Recently Deleted (Trash) inside Settings Modal
    const expVaultBtn = document.getElementById('exportFullVaultBtn');
    if (expVaultBtn && !document.getElementById('trashSectionBox')) {
      const vaultSection = expVaultBtn.closest('.space-y-2\\.5') || expVaultBtn.parentElement.parentElement;
      vaultSection.insertAdjacentHTML('beforebegin', `
        <div class="space-y-2.5">
          <h4 class="font-semibold text-sm text-main flex items-center gap-1.5">
            <i data-lucide="palette" class="w-4 h-4"></i>
            <span>Custom App Themes</span>
          </h4>
          <div class="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            <button type="button" data-v3-theme="light" class="h-8 rounded-lg surface border text-xs font-medium text-main">Paper</button>
            <button type="button" data-v3-theme="sepia" class="h-8 rounded-lg surface border text-xs font-medium text-main">Sepia</button>
            <button type="button" data-v3-theme="dark" class="h-8 rounded-lg surface border text-xs font-medium text-main">Dark</button>
            <button type="button" data-v3-theme="oled" class="h-8 rounded-lg surface border text-xs font-medium text-main">OLED</button>
            <button type="button" data-v3-theme="sage" class="h-8 rounded-lg surface border text-xs font-medium text-main">Sage</button>
            <button type="button" data-v3-theme="midnight" class="h-8 rounded-lg surface border text-xs font-medium text-main">Midnight</button>
          </div>
        </div>

        <div class="space-y-2.5 pt-2 border-t" style="border-color: var(--border-color);">
          <h4 class="font-semibold text-sm text-main flex items-center gap-1.5">
            <i data-lucide="book-text" class="w-4 h-4"></i>
            <span>Study Digest Export</span>
          </h4>
          <p class="text-xs text-sub">Combine all highlights, bookmarks, and notes from your entire library (or active shelf) into one Markdown file.</p>
          <div class="flex flex-wrap gap-2">
            <button id="exportLibraryDigestBtn" type="button" class="h-9 px-3.5 rounded-xl surface border text-xs font-semibold text-main hover:opacity-80">Export Library Digest (.md)</button>
            <button id="exportAnkiCsvBtn" type="button" class="h-9 px-3.5 rounded-xl surface border text-xs font-semibold text-main hover:opacity-80">Export Anki Cards (.csv)</button>
          </div>
        </div>
      `);

      const storageBlock = document.getElementById('storageBookList')?.parentElement;
      if (storageBlock) {
        storageBlock.insertAdjacentHTML('afterend', `
          <div id="trashSectionBox" class="space-y-2.5 pt-2 border-t" style="border-color: var(--border-color);">
            <div class="flex items-center justify-between">
              <h4 class="font-semibold text-sm text-main flex items-center gap-1.5">
                <i data-lucide="trash-2" class="w-4 h-4"></i>
                <span>Recently Deleted (30 Days)</span>
              </h4>
              <button id="emptyTrashBtn" type="button" class="text-[11px] font-semibold text-red-500 hover:underline">Empty Trash</button>
            </div>
            <div id="trashBookList" class="space-y-2 max-h-40 overflow-y-auto"></div>
          </div>
        `);
      }
    }

    // 8. Global floating overlays: TTS Mini-Player, Reading Ruler, EPUB Selection Highlight Pill, Flashcards Modal
    const toast = document.getElementById('toast');
    if (toast && !document.getElementById('ttsMiniPlayer')) {
      toast.insertAdjacentHTML('beforebegin', `
        <div id="readingRulerOverlay" class="hidden">
          <div id="readingRulerBand" style="top: 40%;"></div>
          <button id="readingRulerHandle" type="button" style="top: calc(40% + 24px);" title="Drag Reading Ruler">≡</button>
        </div>

        <div id="epubSelectionPill" class="hidden fixed z-50 surface border rounded-full px-2.5 py-1.5 shadow-xl flex items-center gap-1.5">
          <span class="text-[10px] font-semibold text-muted-c px-1">Highlight:</span>
          <button type="button" data-epub-hl-color="#FDE047" class="w-5 h-5 rounded-full" style="background:#FDE047;"></button>
          <button type="button" data-epub-hl-color="#86EFAC" class="w-5 h-5 rounded-full" style="background:#86EFAC;"></button>
          <button type="button" data-epub-hl-color="#93C5FD" class="w-5 h-5 rounded-full" style="background:#93C5FD;"></button>
          <button type="button" data-epub-hl-color="#F9A8D4" class="w-5 h-5 rounded-full" style="background:#F9A8D4;"></button>
        </div>

        <div id="ttsMiniPlayer" class="hidden fixed bottom-20 left-1/2 -translate-x-1/2 z-50 w-[min(94vw,460px)] surface border rounded-2xl p-3 shadow-2xl space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="text-[10px] uppercase font-semibold tracking-wider text-muted-c">Read Aloud · Offline TTS</p>
              <p id="ttsStatusText" class="text-xs font-medium text-main truncate">Ready</p>
            </div>
            <button id="ttsCloseBtn" type="button" class="w-7 h-7 rounded-lg subtle flex items-center justify-center text-sub hover:text-main shrink-0">✕</button>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <button id="ttsPrevBtn" type="button" class="h-8 px-2.5 rounded-lg subtle text-xs font-semibold text-main">⏮</button>
            <button id="ttsPlayPauseBtn" type="button" class="h-8 px-3.5 rounded-lg btn-accent text-xs font-semibold">Play</button>
            <button id="ttsNextBtn" type="button" class="h-8 px-2.5 rounded-lg subtle text-xs font-semibold text-main">⏭</button>
            <select id="ttsSpeedSelect" class="h-8 px-2 rounded-lg surface border text-xs text-main">
              <option value="0.75">0.75×</option>
              <option value="1" selected>1.0×</option>
              <option value="1.25">1.25×</option>
              <option value="1.5">1.5×</option>
              <option value="1.75">1.75×</option>
              <option value="2">2.0×</option>
            </select>
            <select id="ttsSleepSelect" class="h-8 px-2 rounded-lg surface border text-xs text-main">
              <option value="0" selected>Timer Off</option>
              <option value="15">15m</option>
              <option value="30">30m</option>
              <option value="60">60m</option>
            </select>
            <span id="ttsSleepLabel" class="text-[11px] font-semibold" style="color: var(--accent);"></span>
          </div>
          <select id="ttsVoiceSelect" class="w-full h-8 px-2 rounded-lg surface border text-xs text-main truncate"></select>
        </div>

        <div id="flashcardsModal" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div class="surface border rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div class="px-5 py-4 border-b flex items-center justify-between" style="border-color: var(--border-color);">
              <div>
                <h3 class="font-serif-editorial text-lg font-semibold text-main">Active Recall Flashcards</h3>
                <p id="flashcardDueSummary" class="text-xs text-muted-c">Loading deck...</p>
              </div>
              <button id="closeFlashcardsBtn" type="button" class="w-8 h-8 rounded-lg subtle flex items-center justify-center text-sub"><i data-lucide="x" class="w-4 h-4"></i></button>
            </div>
            <div class="p-5 flex-1 overflow-y-auto space-y-4">
              <div id="flashcardStage" class="subtle border rounded-2xl p-5 min-h-[180px] flex flex-col justify-between gap-3">
                <p id="flashcardMeta" class="text-[11px] font-semibold uppercase tracking-wider text-muted-c"></p>
                <p id="flashcardFront" class="text-base font-medium text-main leading-relaxed whitespace-pre-wrap"></p>
                <div id="flashcardBack" class="hidden pt-3 border-t text-xs text-sub space-y-1" style="border-color: var(--border-color);"></div>
              </div>
              <div id="flashcardRevealRow" class="flex justify-center">
                <button id="flashcardFlipBtn" type="button" class="h-10 px-6 rounded-xl btn-accent text-sm font-semibold">Show Source &amp; Answer</button>
              </div>
              <div id="flashcardGradeRow" class="hidden grid grid-cols-3 gap-2">
                <button type="button" data-sr-grade="again" class="h-10 rounded-xl bg-red-500/15 text-red-600 text-xs font-semibold">Again (Soon)</button>
                <button type="button" data-sr-grade="hard" class="h-10 rounded-xl bg-amber-500/15 text-amber-600 text-xs font-semibold">Hard (12h)</button>
                <button type="button" data-sr-grade="good" class="h-10 rounded-xl bg-emerald-500/15 text-emerald-600 text-xs font-semibold">Good (Next)</button>
              </div>
              <div class="flex items-center justify-between pt-2 border-t text-xs" style="border-color: var(--border-color);">
                <button id="flashcardExportCsvBtn" type="button" class="font-semibold hover:underline" style="color: var(--accent);">Export Anki .csv</button>
                <button id="flashcardExportDigestBtn" type="button" class="font-semibold text-sub hover:text-main">Export Study Digest (.md)</button>
              </div>
            </div>
          </div>
        </div>
      `);
    }
  }

  window.FolioV3UI = { inject: injectV3UI };
})();
