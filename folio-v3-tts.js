/* Folio v3 — Offline Read Aloud (Web Speech API) for EPUB & text-based PDF */
(function () {
  'use strict';

  function getApp() {
    return window.FolioApp;
  }

  const tts = {
    open: false,
    playing: false,
    mode: null, // 'pdf' | 'epub'
    chunks: [], // { text, el? }
    index: 0,
    rate: 1,
    voiceURI: '',
    sleepTimerId: null,
    sleepEndAt: 0,
    sleepTickId: null,
    activeEl: null
  };

  function clearActiveHighlight() {
    if (tts.activeEl) {
      tts.activeEl.classList.remove('tts-active-block');
      tts.activeEl = null;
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
      if ((buf + s).length > 220 && buf.trim()) {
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
      const tc = await page.getTextContent();
      const text = (tc.items || []).map((it) => it.str || '').join(' ');
      const chunks = splitTextIntoChunks(text);
      if (chunks.length === 0) {
        app.showToast('No selectable text found on this PDF page (may be scanned).');
      }
      return chunks;
    } catch (e) {
      app.showToast('Could not extract text from this page.');
      return [];
    }
  }

  function updateUi() {
    const playBtn = document.getElementById('ttsPlayPauseBtn');
    const status = document.getElementById('ttsStatusText');
    if (playBtn) playBtn.textContent = tts.playing ? 'Pause' : 'Play';
    if (status) {
      if (tts.chunks.length === 0) status.textContent = 'Ready — press Play to listen';
      else status.textContent = `${tts.playing ? 'Reading' : 'Paused'} · Part ${Math.min(tts.index + 1, tts.chunks.length)} / ${tts.chunks.length}`;
    }
  }

  function stopSpeechOnly() {
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    clearActiveHighlight();
  }

  async function speakCurrentChunk() {
    if (!('speechSynthesis' in window)) {
      getApp()?.showToast('Read Aloud is not supported in this browser.');
      return;
    }
    stopSpeechOnly();
    const chunk = tts.chunks[tts.index];
    if (!chunk) {
      // Auto-advance to next page/chapter
      if (tts.mode === 'pdf') {
        const app = getApp();
        const doc = app && app.getPdfDoc();
        const cur = app ? app.getCurrentPage() : 1;
        if (doc && cur < doc.numPages) {
          app.goToPdfPage(cur + 1);
          setTimeout(async () => {
            tts.chunks = await collectPdfChunks();
            tts.index = 0;
            if (tts.playing && tts.chunks.length > 0) speakCurrentChunk();
            else { tts.playing = false; updateUi(); }
          }, 450);
          return;
        }
      } else if (tts.mode === 'epub') {
        const nextBtn = document.getElementById('epubNextBtn');
        const label = document.getElementById('epubChapterLabel')?.textContent || '';
        const m = label.match(/(\d+)\s*\/\s*(\d+)/);
        if (nextBtn && m && Number(m[1]) < Number(m[2])) {
          nextBtn.click();
          setTimeout(() => {
            tts.chunks = collectEpubChunks();
            tts.index = 0;
            if (tts.playing && tts.chunks.length > 0) speakCurrentChunk();
            else { tts.playing = false; updateUi(); }
          }, 450);
          return;
        }
      }
      tts.playing = false;
      updateUi();
      return;
    }

    if (chunk.el) {
      chunk.el.classList.add('tts-active-block');
      tts.activeEl = chunk.el;
      try { chunk.el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    }

    const utter = new SpeechSynthesisUtterance(chunk.text);
    utter.rate = tts.rate;
    const voices = window.speechSynthesis.getVoices() || [];
    const chosen = voices.find((v) => v.voiceURI === tts.voiceURI);
    if (chosen) utter.voice = chosen;

    utter.onend = () => {
      if (!tts.playing) return;
      tts.index++;
      speakCurrentChunk();
    };
    utter.onerror = () => {
      if (!tts.playing) return;
      tts.playing = false;
      updateUi();
    };

    updateUi();
    window.speechSynthesis.speak(utter);
  }

  async function togglePlayPause() {
    if (!tts.playing) {
      if (tts.chunks.length === 0) {
        tts.chunks = tts.mode === 'epub' ? collectEpubChunks() : await collectPdfChunks();
        tts.index = 0;
      }
      if (tts.chunks.length === 0) {
        updateUi();
        return;
      }
      tts.playing = true;
      speakCurrentChunk();
    } else {
      tts.playing = false;
      stopSpeechOnly();
      updateUi();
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
    stopSpeechOnly();
    tts.mode = mode;
    tts.open = true;
    tts.playing = false;
    tts.chunks = mode === 'epub' ? collectEpubChunks() : await collectPdfChunks();
    tts.index = 0;
    populateVoices();
    player.classList.remove('hidden');
    updateUi();
  }

  function closePlayer() {
    tts.open = false;
    tts.playing = false;
    tts.chunks = [];
    tts.index = 0;
    stopSpeechOnly();
    clearSleepTimer();
    document.getElementById('ttsMiniPlayer')?.classList.add('hidden');
  }

  function stopAll() {
    tts.playing = false;
    stopSpeechOnly();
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
    document.getElementById('ttsPlayPauseBtn')?.addEventListener('click', togglePlayPause);

    document.getElementById('ttsPrevBtn')?.addEventListener('click', () => {
      if (tts.chunks.length === 0) return;
      tts.index = Math.max(0, tts.index - 1);
      if (tts.playing) speakCurrentChunk();
      else updateUi();
    });
    document.getElementById('ttsNextBtn')?.addEventListener('click', () => {
      if (tts.chunks.length === 0) return;
      tts.index = Math.min(tts.chunks.length - 1, tts.index + 1);
      if (tts.playing) speakCurrentChunk();
      else updateUi();
    });

    document.getElementById('ttsSpeedSelect')?.addEventListener('change', (e) => {
      tts.rate = Number(e.target.value) || 1;
      if (tts.playing) speakCurrentChunk();
    });
    document.getElementById('ttsVoiceSelect')?.addEventListener('change', (e) => {
      tts.voiceURI = e.target.value;
      if (tts.playing) speakCurrentChunk();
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
