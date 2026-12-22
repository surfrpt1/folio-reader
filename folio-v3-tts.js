/* Folio v3.1 — Continuous Offline Read Aloud (Web Speech API) with Live Highlight & Auto-Scroll for EPUB & PDF */
(function () {
  'use strict';

  function getApp() {
    return window.FolioApp;
  }

  const tts = {
    open: false,
    playing: false,
    mode: null, // 'pdf' | 'epub'
    chunks: [], // { text, el?, box?: { x, y, w, h } }
    index: 0,
    rate: 1,
    voiceURI: '',
    sessionId: 0,
    currentUtterance: null,
    sleepTimerId: null,
    sleepEndAt: 0,
    sleepTickId: null,
    keepAliveId: null,
    activeEl: null
  };

  function getPdfHighlightBoxEl() {
    let box = document.getElementById('pdfTtsHighlightBox');
    if (box) return box;
    const canvas = document.getElementById('pdfCanvas');
    if (!canvas || !canvas.parentElement) return null;
    canvas.parentElement.classList.add('relative');
    box = document.createElement('div');
    box.id = 'pdfTtsHighlightBox';
    box.className = 'hidden pointer-events-none absolute z-10 rounded transition-all duration-200';
    box.style.backgroundColor = 'rgba(250, 204, 21, 0.34)';
    box.style.border = '2px solid var(--accent)';
    box.style.boxShadow = '0 0 0 3px rgba(250, 204, 21, 0.18)';
    canvas.parentElement.appendChild(box);
    return box;
  }

  function clearActiveHighlight() {
    if (tts.activeEl) {
      tts.activeEl.classList.remove('tts-active-block');
      tts.activeEl = null;
    }
    const box = document.getElementById('pdfTtsHighlightBox');
    if (box) box.classList.add('hidden');
  }

  function showPdfHighlightForChunk(chunk) {
    if (!chunk || !chunk.box) return;
    const canvas = document.getElementById('pdfCanvas');
    const container = document.getElementById('pdfCanvasContainer');
    const box = getPdfHighlightBoxEl();
    if (!canvas || !box) return;

    const w = canvas.clientWidth || canvas.offsetWidth;
    const h = canvas.clientHeight || canvas.offsetHeight;
    if (w <= 0 || h <= 0) return;

    const { x, y, width, height } = chunk.box;
    const padX = 4;
    const padY = 4;
    const left = Math.max(0, Math.round(x * w) - padX);
    const top = Math.max(0, Math.round(y * h) - padY);
    const boxW = Math.min(w - left, Math.max(24, Math.round(width * w) + padX * 2));
    const boxH = Math.min(h - top, Math.max(18, Math.round(height * h) + padY * 2));

    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
    box.style.width = `${boxW}px`;
    box.style.height = `${boxH}px`;
    box.classList.remove('hidden');

    if (container) {
      const boxRect = box.getBoundingClientRect();
      const contRect = container.getBoundingClientRect();
      const targetScroll = container.scrollTop + (boxRect.top - contRect.top) - contRect.height * 0.42;
      container.scrollTo({ top: Math.max(0, targetScroll), behavior: 'smooth' });
    }
  }

  function populateVoices() {
    const sel = document.getElementById('ttsVoiceSelect');
    if (!sel || !('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) {
      sel.innerHTML = '<option value="">Default Device Voice</option>';
      return;
    }
    const prev = tts.voiceURI || sel.value;
    sel.innerHTML = voices
      .map((v) => `<option value="${v.voiceURI}">${v.name} (${v.lang})${v.localService ? ' · Offline' : ''}</option>`)
      .join('');
    if (prev && voices.some((v) => v.voiceURI === prev)) {
      sel.value = prev;
    } else {
      const enLocal = voices.find((v) => v.lang.startsWith('en') && v.localService) || voices.find((v) => v.lang.startsWith('en')) || voices[0];
      if (enLocal) {
        sel.value = enLocal.voiceURI;
        tts.voiceURI = enLocal.voiceURI;
      }
    }
  }

  function splitTextIntoChunks(rawText) {
    const clean = (rawText || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    const sentences = clean.match(/[^.!?]+[.!?]*\s*/g) || [clean];
    const chunks = [];
    let buf = '';
    for (const s of sentences) {
      if ((buf + s).length > 180 && buf.trim()) {
        chunks.push({ text: buf.trim() });
        buf = s;
      } else {
        buf += s;
      }
    }
    if (buf.trim()) chunks.push({ text: buf.trim() });
    return chunks;
  }

  function collectEpubChunks() {
    const body = document.getElementById('epubContentBody');
    if (!body) return [];
    const blocks = Array.from(body.querySelectorAll('h1, h2, h3, h4, p, li, blockquote'))
      .filter((el) => (el.innerText || '').trim().length > 0);
    if (blocks.length === 0) {
      return splitTextIntoChunks(body.innerText || '');
    }
    return blocks.map((el) => ({ text: el.innerText.trim(), el }));
  }

  async function collectPdfChunks() {
    const app = getApp();
    const doc = app && app.getPdfDoc();
    if (!doc) return [];
    if (doc.isCbz) {
      app.showToast('Read Aloud is available for EPUB and text-based PDFs.');
      return [];
    }
    const pageNum = app.getCurrentPage();
    try {
      const page = await doc.getPage(pageNum);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const rawItems = (tc.items || []).filter((it) => it.str && it.str.trim());
      if (rawItems.length === 0) {
        app.showToast('No selectable text found on this PDF page (may be scanned).');
        return [];
      }

      // Group text items into visual lines with normalized bounding boxes (0..1)
      const lines = [];
      for (const it of rawItems) {
        const tx = it.transform || [1, 0, 0, 1, 0, 0];
        const xPdf = tx[4];
        const yPdf = tx[5];
        const fontH = Math.max(8, Math.abs(it.height || tx[3] || 12));
        const itemW = Math.max(4, it.width || (it.str.length * fontH * 0.45));

        // Convert PDF bottom-left coords to top-left normalized coords
        const x = Math.max(0, Math.min(1, xPdf / vp.width));
        const y = Math.max(0, Math.min(1, 1 - (yPdf + fontH) / vp.height));
        const w = Math.max(0.01, Math.min(1 - x, itemW / vp.width));
        const h = Math.max(0.01, Math.min(1 - y, (fontH * 1.3) / vp.height));

        const last = lines[lines.length - 1];
        if (last && Math.abs(last.y - y) < Math.max(0.016, h * 0.85)) {
          last.text += (last.text.endsWith(' ') || it.str.startsWith(' ') ? '' : ' ') + it.str;
          const right = Math.max(last.x + last.width, x + w);
          const bottom = Math.max(last.y + last.height, y + h);
          last.x = Math.min(last.x, x);
          last.y = Math.min(last.y, y);
          last.width = right - last.x;
          last.height = bottom - last.y;
        } else {
          lines.push({ text: it.str, x, y, width: w, height: h });
        }
      }

      // Merge nearby lines into comfortable ~180-char reading chunks with combined bounding box
      const chunks = [];
      let cur = null;
      for (const ln of lines) {
        const cleanText = ln.text.replace(/\s+/g, ' ').trim();
        if (!cleanText) continue;
        if (
          cur &&
          (cur.text.length + cleanText.length) < 190 &&
          (ln.y - (cur.box.y + cur.box.height)) < 0.035 &&
          !/[.!?]["']?$/.test(cur.text)
        ) {
          cur.text += ' ' + cleanText;
          const right = Math.max(cur.box.x + cur.box.width, ln.x + ln.width);
          const bottom = Math.max(cur.box.y + cur.box.height, ln.y + ln.height);
          cur.box.x = Math.min(cur.box.x, ln.x);
          cur.box.y = Math.min(cur.box.y, ln.y);
          cur.box.width = right - cur.box.x;
          cur.box.height = bottom - cur.box.y;
        } else {
          if (cur) chunks.push(cur);
          cur = { text: cleanText, box: { x: ln.x, y: ln.y, width: ln.width, height: ln.height } };
        }
      }
      if (cur) chunks.push(cur);
      return chunks;
    } catch (e) {
      app.showToast('Could not extract text from this page.');
      return [];
    }
  }

  function updateUi() {
    const playBtn = document.getElementById('ttsPlayPauseBtn');
    const status = document.getElementById('ttsStatusText');
    if (playBtn) playBtn.textContent = tts.playing ? 'Stop' : 'Play';
    if (status) {
      if (tts.chunks.length === 0) status.textContent = 'Ready — press Play to listen';
      else status.textContent = `${tts.playing ? 'Reading' : 'Stopped'} · Part ${Math.min(tts.index + 1, tts.chunks.length)} / ${tts.chunks.length}`;
    }
  }

  function startKeepAlive() {
    stopKeepAlive();
    tts.keepAliveId = setInterval(() => {
      if (tts.playing && 'speechSynthesis' in window && window.speechSynthesis.paused) {
        try { window.speechSynthesis.resume(); } catch (e) {}
      }
    }, 8000);
  }

  function stopKeepAlive() {
    if (tts.keepAliveId) {
      clearInterval(tts.keepAliveId);
      tts.keepAliveId = null;
    }
  }

  function cancelSpeechOnly() {
    tts.sessionId++;
    tts.currentUtterance = null;
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    clearActiveHighlight();
  }

  function highlightAndScrollChunk(chunk) {
    clearActiveHighlight();
    if (!chunk) return;
    if (tts.mode === 'epub' && chunk.el) {
      chunk.el.classList.add('tts-active-block');
      tts.activeEl = chunk.el;
      try {
        chunk.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch (e) {}
    } else if (tts.mode === 'pdf') {
      showPdfHighlightForChunk(chunk);
    }
  }

  function speakCurrentChunk(shouldCancelFirst) {
    if (!('speechSynthesis' in window)) {
      getApp()?.showToast('Read Aloud is not supported in this browser.');
      return;
    }
    if (!tts.playing) return;

    if (shouldCancelFirst) {
      cancelSpeechOnly();
    }
    const mySession = tts.sessionId;
    const chunk = tts.chunks[tts.index];

    if (!chunk) {
      // Auto-advance seamlessly to next page or chapter
      if (tts.mode === 'pdf') {
        const app = getApp();
        const doc = app && app.getPdfDoc();
        const cur = app ? app.getCurrentPage() : 1;
        if (doc && cur < doc.numPages) {
          app.goToPdfPage(cur + 1);
          setTimeout(async () => {
            if (!tts.playing || tts.sessionId !== mySession) return;
            tts.chunks = await collectPdfChunks();
            tts.index = 0;
            if (!tts.playing || tts.sessionId !== mySession) return;
            if (tts.chunks.length > 0) speakCurrentChunk(false);
            else {
              tts.index = 0;
              tts.chunks = [];
              if (cur + 1 < doc.numPages) speakCurrentChunk(false);
              else { tts.playing = false; stopKeepAlive(); updateUi(); }
            }
          }, 550);
          return;
        }
      } else if (tts.mode === 'epub') {
        const nextBtn = document.getElementById('epubNextBtn');
        const label = document.getElementById('epubChapterLabel')?.textContent || '';
        const m = label.match(/(\d+)\s*\/\s*(\d+)/);
        if (nextBtn && m && Number(m[1]) < Number(m[2])) {
          nextBtn.click();
          setTimeout(() => {
            if (!tts.playing || tts.sessionId !== mySession) return;
            tts.chunks = collectEpubChunks();
            tts.index = 0;
            if (tts.chunks.length > 0) speakCurrentChunk(false);
            else { tts.playing = false; stopKeepAlive(); updateUi(); }
          }, 550);
          return;
        }
      }
      tts.playing = false;
      stopKeepAlive();
      clearActiveHighlight();
      updateUi();
      return;
    }

    highlightAndScrollChunk(chunk);

    const utter = new SpeechSynthesisUtterance(chunk.text);
    // Hold strong reference so iOS Safari never garbage-collects before onend fires
    tts.currentUtterance = utter;
    utter.rate = tts.rate;
    const voices = window.speechSynthesis.getVoices() || [];
    const chosen = voices.find((v) => v.voiceURI === tts.voiceURI);
    if (chosen) utter.voice = chosen;

    let advanced = false;
    const advance = () => {
      if (advanced) return;
      advanced = true;
      if (!tts.playing || tts.sessionId !== mySession) return;
      tts.index++;
      // Small yield avoids iOS Safari dropping consecutive speak() calls
      setTimeout(() => {
        if (!tts.playing || tts.sessionId !== mySession) return;
        speakCurrentChunk(false);
      }, 60);
    };

    utter.onend = advance;
    utter.onerror = (evt) => {
      if (!tts.playing || tts.sessionId !== mySession) return;
      const errCode = (evt && evt.error) || '';
      if (errCode === 'canceled' || errCode === 'interrupted') return;
      // On transient iOS speech errors, keep reading the next part unless user pressed Stop
      advance();
    };

    updateUi();
    try {
      window.speechSynthesis.speak(utter);
    } catch (e) {
      advance();
    }
  }

  async function togglePlayStop() {
    if (!tts.playing) {
      // Switch PDF to Single Page mode when starting TTS so line highlights align cleanly
      const app = getApp();
      if (tts.mode === 'pdf' && app && app.state.settings.readerMode === 'strip') {
        app.state.settings.readerMode = 'single';
        app.saveSettings();
        app.syncReaderSettingsUI();
        await app.renderActiveReaderMode(app.getCurrentPage());
        app.showToast('Switched to Single Page mode for live line highlight');
      }
      if (tts.chunks.length === 0) {
        tts.chunks = tts.mode === 'epub' ? collectEpubChunks() : await collectPdfChunks();
        tts.index = 0;
      }
      if (tts.chunks.length === 0) {
        updateUi();
        return;
      }
      tts.playing = true;
      startKeepAlive();
      speakCurrentChunk(true);
    } else {
      stopAll();
    }
  }

  function clearSleepTimer() {
    if (tts.sleepTimerId) clearTimeout(tts.sleepTimerId);
    if (tts.sleepTickId) clearInterval(tts.sleepTickId);
    tts.sleepTimerId = null;
    tts.sleepTickId = null;
    tts.sleepEndAt = 0;
    const lbl = document.getElementById('ttsSleepLabel');
    if (lbl) lbl.textContent = '';
  }

  function setSleepTimer(minutes) {
    clearSleepTimer();
    const mins = Number(minutes) || 0;
    if (mins <= 0) return;
    tts.sleepEndAt = Date.now() + mins * 60000;
    const updateLabel = () => {
      const rem = Math.max(0, Math.ceil((tts.sleepEndAt - Date.now()) / 60000));
      const lbl = document.getElementById('ttsSleepLabel');
      if (lbl) lbl.textContent = rem > 0 ? `${rem}m left` : '';
    };
    updateLabel();
    tts.sleepTickId = setInterval(updateLabel, 15000);
    tts.sleepTimerId = setTimeout(() => {
      stopAll();
      getApp()?.showToast('Read Aloud sleep timer finished');
    }, mins * 60000);
  }

  async function openForMode(mode) {
    const player = document.getElementById('ttsMiniPlayer');
    if (!player) return;
    if (tts.open && tts.mode === mode) {
      closePlayer();
      return;
    }
    stopAll();
    tts.mode = mode;
    tts.open = true;
    tts.chunks = mode === 'epub' ? collectEpubChunks() : await collectPdfChunks();
    tts.index = 0;
    populateVoices();
    player.classList.remove('hidden');
    updateUi();
  }

  function closePlayer() {
    tts.open = false;
    stopAll();
    tts.chunks = [];
    tts.index = 0;
    document.getElementById('ttsMiniPlayer')?.classList.add('hidden');
  }

  function stopAll() {
    tts.playing = false;
    stopKeepAlive();
    cancelSpeechOnly();
    clearSleepTimer();
    updateUi();
  }

  function initTts() {
    if ('speechSynthesis' in window) {
      populateVoices();
      window.speechSynthesis.onvoiceschanged = populateVoices;
    }
    document.getElementById('pdfTtsToggleBtn')?.addEventListener('click', () => openForMode('pdf'));
    document.getElementById('epubTtsToggleBtn')?.addEventListener('click', () => openForMode('epub'));
    document.getElementById('ttsCloseBtn')?.addEventListener('click', closePlayer);
    document.getElementById('ttsPlayPauseBtn')?.addEventListener('click', togglePlayStop);

    document.getElementById('ttsPrevBtn')?.addEventListener('click', () => {
      if (tts.chunks.length === 0) return;
      tts.index = Math.max(0, tts.index - 1);
      if (tts.playing) speakCurrentChunk(true);
      else { highlightAndScrollChunk(tts.chunks[tts.index]); updateUi(); }
    });
    document.getElementById('ttsNextBtn')?.addEventListener('click', () => {
      if (tts.chunks.length === 0) return;
      tts.index = Math.min(tts.chunks.length - 1, tts.index + 1);
      if (tts.playing) speakCurrentChunk(true);
      else { highlightAndScrollChunk(tts.chunks[tts.index]); updateUi(); }
    });

    document.getElementById('ttsSpeedSelect')?.addEventListener('change', (e) => {
      tts.rate = Number(e.target.value) || 1;
      if (tts.playing) speakCurrentChunk(true);
    });
    document.getElementById('ttsVoiceSelect')?.addEventListener('change', (e) => {
      tts.voiceURI = e.target.value;
      if (tts.playing) speakCurrentChunk(true);
    });
    document.getElementById('ttsSleepSelect')?.addEventListener('change', (e) => {
      setSleepTimer(e.target.value);
    });
  }

  window.FolioTTS = {
    init: initTts,
    close: closePlayer,
    stop: stopAll
  };
})();
