/* Folio v2 — Multi-Format Reader: Native EPUB Reader & CBZ/ZIP Manga Adapter */
(function () {
  'use strict';

  const IMG_EXT_RE = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
  const naturalCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

  function getApp() {
    return window.FolioApp;
  }

  function resolveRelativePath(baseDir, relPath) {
    const clean = (relPath || '').split('#')[0].split('?')[0];
    if (!baseDir) return clean.replace(/^\/+/, '');
    const parts = (baseDir + '/' + clean).split('/');
    const out = [];
    for (const p of parts) {
      if (!p || p === '.') continue;
      if (p === '..') out.pop();
      else out.push(p);
    }
    return out.join('/');
  }

  function dirname(path) {
    const idx = path.lastIndexOf('/');
    return idx >= 0 ? path.slice(0, idx) : '';
  }

  function safeDecode(str) {
    try { return decodeURIComponent(str || ''); } catch (e) { return str || ''; }
  }

  function findZipEntry(zip, path) {
    if (!path) return null;
    const clean = path.replace(/^\.?\//, '');
    const candidates = [path, clean, safeDecode(path), safeDecode(clean)];
    for (const c of candidates) {
      const hit = zip.file(c);
      if (hit) return hit;
    }
    const targetLower = safeDecode(clean).toLowerCase();
    const match = Object.keys(zip.files).find(
      (k) => !zip.files[k].dir && safeDecode(k).replace(/^\.?\//, '').toLowerCase() === targetLower
    );
    return match ? zip.file(match) : null;
  }

  function getByLocalName(root, localName) {
    const out = [];
    const els = root.getElementsByTagName('*');
    for (let i = 0; i < els.length; i++) {
      if (els[i].localName === localName) out.push(els[i]);
    }
    return out;
  }
  async function inflateRawBytes(compBytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('DecompressionStream unavailable for fallback unzip');
    }
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compBytes);
    writer.close();
    const out = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(out);
  }

  function makeZipEntryShim(name, method, compBytes, isDir) {
    let decodedCache = null;
    const getBytes = async () => {
      if (decodedCache) return decodedCache;
      if (isDir) { decodedCache = new Uint8Array(0); return decodedCache; }
      if (method === 0) decodedCache = compBytes;
      else if (method === 8) decodedCache = await inflateRawBytes(compBytes);
      else throw new Error(`Unsupported ZIP compression method ${method} for ${name}`);
      return decodedCache;
    };
    return {
      name,
      dir: !!isDir,
      async async(type) {
        const u8 = await getBytes();
        if (type === 'string') return new TextDecoder('utf-8').decode(u8);
        if (type === 'uint8array') return u8;
        if (type === 'arraybuffer') return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
        if (type === 'blob') return new Blob([u8]);
        return u8;
      }
    };
  }

  function parseZipByLocalHeaders(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const decoder = new TextDecoder('utf-8');
    const files = {};
    let pos = 0;

    while (pos + 30 <= bytes.length) {
      const sig = view.getUint32(pos, true);
      if (sig === 0x02014b50 || sig === 0x06054b50) break; // reached central dir or EOCD
      if (sig !== 0x04034b50) {
        // Scan forward for next local file header
        let found = -1;
        for (let i = pos + 1; i + 30 <= bytes.length; i++) {
          if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x03 && bytes[i + 3] === 0x04) {
            found = i;
            break;
          }
        }
        if (found < 0) break;
        pos = found;
        continue;
      }

      const flags = view.getUint16(pos + 6, true);
      const method = view.getUint16(pos + 8, true);
      let compSize = view.getUint32(pos + 18, true);
      const nameLen = view.getUint16(pos + 26, true);
      const extraLen = view.getUint16(pos + 28, true);
      const nameStart = pos + 30;
      const dataStart = nameStart + nameLen + extraLen;
      if (dataStart > bytes.length) break;

      const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));
      const isDir = name.endsWith('/');
      let dataEnd = dataStart + compSize;

      // If data descriptor bit is set or compSize is 0 for a non-empty non-dir file, scan for next ZIP signature
      if (!isDir && ((flags & 0x08) !== 0 || compSize === 0)) {
        let nextSigPos = bytes.length;
        for (let i = dataStart; i + 4 <= bytes.length; i++) {
          if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b) {
            const b2 = bytes[i + 2];
            const b3 = bytes[i + 3];
            if ((b2 === 0x07 && b3 === 0x08) || (b2 === 0x03 && b3 === 0x04) || (b2 === 0x01 && b3 === 0x02) || (b2 === 0x05 && b3 === 0x06)) {
              nextSigPos = i;
              break;
            }
          }
        }
        dataEnd = nextSigPos;
        const compBytes = bytes.subarray(dataStart, dataEnd);
        files[name] = makeZipEntryShim(name, method, compBytes, isDir);
        if (dataEnd + 4 <= bytes.length && view.getUint32(dataEnd, true) === 0x08074b50) {
          pos = dataEnd + 16;
        } else {
          pos = dataEnd;
        }
      } else {
        if (dataEnd > bytes.length) {
          // Truncated final entry: still keep earlier valid entries
          break;
        }
        const compBytes = bytes.subarray(dataStart, dataEnd);
        files[name] = makeZipEntryShim(name, method, compBytes, isDir);
        pos = dataEnd;
      }
    }

    const entryCount = Object.keys(files).length;
    if (entryCount === 0) throw new Error('No ZIP entries found via local headers');
    console.log('Folio v3.5 local-header entries:', entryCount);
    return {
      files,
      file(path) {
        return files[path] || null;
      }
    };
  }
  async function loadZipResilient(arrayBuffer) {
    if (typeof window.JSZip === 'undefined') throw new Error('JSZip not loaded');
    const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
    if (!bytes || bytes.length < 4) {
      throw new Error(`File is empty or too small (${bytes ? bytes.length : 0} bytes)`);
    }
    try {
      return await window.JSZip.loadAsync(bytes);
    } catch (firstErr) {
      // Check if file is actually HTML/text (e.g. a saved web page or redirect)
      const headAscii = Array.from(bytes.slice(0, 16))
        .map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.'))
        .join('');
      const headHex = Array.from(bytes.slice(0, 4))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

      if (/<!doctype|<html|<\?xml/i.test(headAscii)) {
        throw new Error('File looks like an HTML/XML page, not an EPUB archive');
      }

      // If it starts with PK header, try trimming trailing bytes after the last EOCD signature (50 4B 05 06)
      if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
        const searchStart = Math.max(0, bytes.length - 131072);
        for (let i = bytes.length - 22; i >= searchStart; i--) {
          if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
            const commentLen = bytes[i + 20] | (bytes[i + 21] << 8);
            const end = i + 22 + commentLen;
            if (end <= bytes.length) {
              try {
                return await window.JSZip.loadAsync(bytes.subarray(0, end));
              } catch (e) {}
            }
          }
        }
        // Fallback: try non-contiguous / checkCRC32: false
        try {
          return await window.JSZip.loadAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), { checkCRC32: false });
        } catch (e) {}
        // Fallback: parse sequentially via Local File Headers (handles missing/truncated central directory)
        let localErrMsg = '';
        try {
          return parseZipByLocalHeaders(bytes);
        } catch (localErr) {
          console.warn('Local header ZIP fallback failed:', localErr);
          localErrMsg = localErr && localErr.message ? localErr.message : String(localErr);
        }
        throw new Error(`${firstErr.message} [v3.5, size=${bytes.length}, head=${headHex}, localErr=${localErrMsg}]`);
      }

      // Also check if an Apple Books / iOS file is actually gzip/bplist or truncated
      throw new Error(`${firstErr.message} [v3.5, size=${bytes.length}, head=${headHex}]`);
    }
  }
  function blobToResizedDataUrl(blob, maxW = 300, maxH = 420) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * ratio));
          canvas.height = Math.max(1, Math.round(img.height * ratio));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        } catch (e) {
          resolve(null);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  }

  // ==================== CBZ / ZIP COMIC & MANGA SUPPORT ====================
  async function extractCbzMetadata(arrayBuffer) {
    if (typeof window.JSZip === 'undefined') throw new Error('JSZip not loaded');
    const zip = await loadZipResilient(arrayBuffer);
    const entries = Object.values(zip.files)
      .filter((f) => !f.dir && !f.name.startsWith('__MACOSX/') && !f.name.split('/').pop().startsWith('.') && IMG_EXT_RE.test(f.name))
      .sort((a, b) => naturalCollator.compare(a.name, b.name));

    if (entries.length === 0) throw new Error('No images found in CBZ/ZIP archive');

    let thumbnailDataUrl = null;
    try {
      const firstBlob = await entries[0].async('blob');
      thumbnailDataUrl = await blobToResizedDataUrl(firstBlob);
    } catch (e) {}

    return {
      totalPages: entries.length,
      thumbnailDataUrl
    };
  }

  async function createCbzVirtualDoc(arrayBuffer) {
    if (typeof window.JSZip === 'undefined') throw new Error('JSZip not loaded');
    const zip = await loadZipResilient(arrayBuffer);
    const entries = Object.values(zip.files)
      .filter((f) => !f.dir && !f.name.startsWith('__MACOSX/') && !f.name.split('/').pop().startsWith('.') && IMG_EXT_RE.test(f.name))
      .sort((a, b) => naturalCollator.compare(a.name, b.name));

    const imageCache = new Map();
    const blobUrls = [];

    async function loadPageImage(pageNum) {
      if (imageCache.has(pageNum)) return imageCache.get(pageNum);
      const entry = entries[pageNum - 1];
      if (!entry) throw new Error('Page out of bounds');
      const blob = await entry.async('blob');
      const url = URL.createObjectURL(blob);
      blobUrls.push(url);
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      imageCache.set(pageNum, img);
      return img;
    }

    return {
      isCbz: true,
      numPages: entries.length,
      async getOutline() {
        return null;
      },
      async getPage(pageNum) {
        const img = await loadPageImage(pageNum);
        return {
          getViewport({ scale = 1 }) {
            return {
              width: img.naturalWidth * scale,
              height: img.naturalHeight * scale,
              scale
            };
          },
          render({ canvasContext, viewport }) {
            const promise = new Promise((resolve) => {
              canvasContext.clearRect(0, 0, viewport.width, viewport.height);
              canvasContext.drawImage(img, 0, 0, viewport.width, viewport.height);
              resolve();
            });
            return { promise, cancel() {} };
          },
          async getTextContent() {
            return { items: [] };
          }
        };
      },
      destroy() {
        blobUrls.forEach((u) => {
          try { URL.revokeObjectURL(u); } catch (e) {}
        });
        blobUrls.length = 0;
        imageCache.clear();
      }
    };
  }

  // ==================== EPUB PARSER & READER ====================
  async function parseEpubArchive(arrayBuffer) {
    if (typeof window.JSZip === 'undefined') throw new Error('JSZip not loaded');
    const zip = await loadZipResilient(arrayBuffer);
    const parser = new DOMParser();

    let opfPath = null;
    const containerFile = findZipEntry(zip, 'META-INF/container.xml');
    if (containerFile) {
      const containerXml = parser.parseFromString(await containerFile.async('string'), 'application/xml');
      const rootfile = getByLocalName(containerXml, 'rootfile')[0];
      opfPath = rootfile ? rootfile.getAttribute('full-path') : null;
    }
    let opfFile = findZipEntry(zip, opfPath);
    if (!opfFile) {
      const fallbackOpf = Object.keys(zip.files).find((k) => !zip.files[k].dir && /\.opf$/i.test(k));
      if (fallbackOpf) {
        opfPath = fallbackOpf;
        opfFile = zip.file(fallbackOpf);
      }
    }
    if (!opfFile) throw new Error('Invalid EPUB: missing OPF package');

    const opfDir = dirname(opfFile.name);
    const opfXml = parser.parseFromString(await opfFile.async('string'), 'application/xml');

    const getMeta = (localName) => {
      const els = getByLocalName(opfXml, localName);
      for (const el of els) {
        if (el.textContent && el.textContent.trim()) return el.textContent.trim();
      }
      return '';
    };

    const title = getMeta('title');
    const author = getMeta('creator');

    const manifest = new Map();
    let navHref = null;
    let ncxHref = null;
    let coverHref = null;

    let coverMetaId = null;
    for (const m of getByLocalName(opfXml, 'meta')) {
      if (m.getAttribute('name') === 'cover') {
        coverMetaId = m.getAttribute('content');
      }
    }

    for (const item of getByLocalName(opfXml, 'item')) {
      const id = item.getAttribute('id');
      const href = item.getAttribute('href');
      const mediaType = item.getAttribute('media-type') || '';
      const props = item.getAttribute('properties') || '';
      if (!id || !href) continue;
      const fullPath = resolveRelativePath(opfDir, safeDecode(href));
      const zipEntry = findZipEntry(zip, fullPath);
      const resolvedPath = zipEntry ? zipEntry.name : fullPath;
      manifest.set(id, { id, href, fullPath: resolvedPath, mediaType, props });
      if (props.split(/\s+/).includes('nav')) navHref = resolvedPath;
      if (props.split(/\s+/).includes('cover-image')) coverHref = resolvedPath;
      if (mediaType === 'application/x-dtbncx+xml') ncxHref = resolvedPath;
      if (coverMetaId && id === coverMetaId) coverHref = resolvedPath;
    }

    const spine = [];
    for (const ref of getByLocalName(opfXml, 'itemref')) {
      const idref = ref.getAttribute('idref');
      const m = manifest.get(idref);
      if (m && findZipEntry(zip, m.fullPath)) {
        spine.push(m);
      }
    }

    if (spine.length === 0) {
      const htmlEntries = Object.keys(zip.files)
        .filter((k) => !zip.files[k].dir && /\.(x?html?|htm)$/i.test(k) && !/nav|toc/i.test(k))
        .sort((a, b) => naturalCollator.compare(a, b));
      htmlEntries.forEach((p, idx) => {
        spine.push({ id: `auto-${idx}`, href: p, fullPath: p, mediaType: 'application/xhtml+xml', props: '' });
      });
    }

    const toc = [];
    const navFile = findZipEntry(zip, navHref);
    if (navFile) {
      try {
        const navDir = dirname(navFile.name);
        const navDoc = parser.parseFromString(await navFile.async('string'), 'text/html');
        const navEl = navDoc.querySelector('nav[epub\\:type="toc"], nav[*|type="toc"], nav');
        if (navEl) {
          navEl.querySelectorAll('a[href]').forEach((a) => {
            const label = a.textContent.trim();
            const target = resolveRelativePath(navDir, safeDecode(a.getAttribute('href')));
            const targetEntry = findZipEntry(zip, target);
            const targetName = targetEntry ? targetEntry.name : target;
            const idx = spine.findIndex((s) => s.fullPath === targetName);
            if (label && idx >= 0) toc.push({ label, chapterIndex: idx });
          });
        }
      } catch (e) {}
    }
    const ncxFile = findZipEntry(zip, ncxHref);
    if (toc.length === 0 && ncxFile) {
      try {
        const ncxDir = dirname(ncxFile.name);
        const ncxDoc = parser.parseFromString(await ncxFile.async('string'), 'application/xml');
        getByLocalName(ncxDoc, 'navPoint').forEach((np) => {
          const label = getByLocalName(np, 'text')[0]?.textContent?.trim();
          const src = getByLocalName(np, 'content')[0]?.getAttribute('src');
          if (label && src) {
            const target = resolveRelativePath(ncxDir, safeDecode(src));
            const targetEntry = findZipEntry(zip, target);
            const targetName = targetEntry ? targetEntry.name : target;
            const idx = spine.findIndex((s) => s.fullPath === targetName);
            if (idx >= 0) toc.push({ label, chapterIndex: idx });
          }
        });
      } catch (e) {}
    }

    return { zip, title, author, coverHref, spine, toc };
  }

  async function extractEpubMetadata(arrayBuffer) {
    const parsed = await parseEpubArchive(arrayBuffer);
    let thumbnailDataUrl = null;
    if (parsed.coverHref && findZipEntry(parsed.zip, parsed.coverHref)) {
      try {
        const blob = await findZipEntry(parsed.zip, parsed.coverHref).async('blob');
        thumbnailDataUrl = await blobToResizedDataUrl(blob);
      } catch (e) {}
    }
    return {
      title: parsed.title,
      author: parsed.author,
      totalPages: Math.max(1, parsed.spine.length),
      thumbnailDataUrl
    };
  }

  // ==================== EPUB READER RUNTIME ====================
  let epubState = {
    item: null,
    parsed: null,
    chapterIndex: 0,
    blobUrls: []
  };

  function getEpubPrefs() {
    const app = getApp();
    const s = (app && app.state.settings) || {};
    return {
      fontFamily: s.epubFontFamily || 'serif',   // 'serif' | 'sans' | 'system'
      fontSize: s.epubFontSize || 18,            // 14..28
      lineHeight: s.epubLineHeight || 1.7,       // 1.4..2.1
      margin: s.epubMargin || 'normal',          // 'compact' | 'normal' | 'wide'
      theme: s.readerTheme || 'light'
    };
  }

  function applyEpubStyles() {
    const prefs = getEpubPrefs();
    const view = document.getElementById('epubReaderView');
    const body = document.getElementById('epubContentBody');
    const scroll = document.getElementById('epubScrollArea');
    if (!view || !body || !scroll) return;

    const themeColors = {
      light: { bg: '#FAF8F5', fg: '#1C1917' },
      sepia: { bg: '#F4ECD8', fg: '#3B2F20' },
      dark: { bg: '#141312', fg: '#E7E2DA' }
    };
    const tc = themeColors[prefs.theme] || themeColors.light;
    scroll.style.backgroundColor = tc.bg;
    body.style.color = tc.fg;

    const fontMap = {
      serif: "'Newsreader', Georgia, serif",
      sans: "'Inter', -apple-system, sans-serif",
      system: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    };
    body.style.fontFamily = fontMap[prefs.fontFamily] || fontMap.serif;
    body.style.fontSize = `${prefs.fontSize}px`;
    body.style.lineHeight = String(prefs.lineHeight);

    const maxWMap = { compact: '820px', normal: '680px', wide: '560px' };
    body.style.maxWidth = maxWMap[prefs.margin] || '680px';

    const sizeLabel = document.getElementById('epubFontSizeLabel');
    if (sizeLabel) sizeLabel.textContent = `${prefs.fontSize}px`;
    const lhLabel = document.getElementById('epubLineHeightLabel');
    if (lhLabel) lhLabel.textContent = prefs.lineHeight.toFixed(1);
  }

  function cleanupEpubBlobUrls() {
    epubState.blobUrls.forEach((u) => {
      try { URL.revokeObjectURL(u); } catch (e) {}
    });
    epubState.blobUrls = [];
  }

  async function renderEpubChapter(index, restoreScrollRatio) {
    const app = getApp();
    if (!epubState.parsed || !epubState.item) return;
    const total = epubState.parsed.spine.length;
    const clamped = Math.max(0, Math.min(total - 1, index));
    epubState.chapterIndex = clamped;
    cleanupEpubBlobUrls();

    const chapter = epubState.parsed.spine[clamped];
    const chapDir = dirname(chapter.fullPath);
    const rawHtml = await findZipEntry(epubState.parsed.zip, chapter.fullPath).async('string');

    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, 'text/html');

    // Sanitize scripts & inline handlers
    doc.querySelectorAll('script, iframe, object, embed').forEach((n) => n.remove());
    doc.querySelectorAll('*').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        if (attr.name.toLowerCase().startsWith('on')) el.removeAttribute(attr.name);
      }
    });

    // Resolve images to Blob URLs
    const imgs = Array.from(doc.querySelectorAll('img, image'));
    for (const img of imgs) {
      const srcAttr = img.getAttribute('src') || img.getAttribute('xlink:href') || img.getAttribute('href');
      if (!srcAttr || srcAttr.startsWith('data:') || srcAttr.startsWith('http')) continue;
      const targetPath = resolveRelativePath(chapDir, safeDecode(srcAttr));
      const zipEntry = findZipEntry(epubState.parsed.zip, targetPath);
      if (zipEntry) {
        try {
          const blob = await zipEntry.async('blob');
          const url = URL.createObjectURL(blob);
          epubState.blobUrls.push(url);
          if (img.tagName.toLowerCase() === 'img') {
            img.setAttribute('src', url);
            img.style.maxWidth = '100%';
            img.style.height = 'auto';
          } else {
            img.setAttribute('href', url);
          }
        } catch (e) {}
      }
    }

    // Rewrite internal chapter links
    const contentEl = document.getElementById('epubContentBody');
    contentEl.innerHTML = doc.body ? doc.body.innerHTML : rawHtml;
    contentEl.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href');
      if (!href || href.startsWith('http') || href.startsWith('#')) return;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const target = resolveRelativePath(chapDir, safeDecode(href));
        const targetEntry = findZipEntry(epubState.parsed.zip, target);
        const targetName = targetEntry ? targetEntry.name : target;
        const targetIdx = epubState.parsed.spine.findIndex((s) => s.fullPath === targetName);
        if (targetIdx >= 0) renderEpubChapter(targetIdx, 0);
      });
    });

    applyEpubStyles();

    const scrollArea = document.getElementById('epubScrollArea');
    requestAnimationFrame(() => {
      if (typeof restoreScrollRatio === 'number' && restoreScrollRatio > 0) {
        const maxScroll = Math.max(0, scrollArea.scrollHeight - scrollArea.clientHeight);
        scrollArea.scrollTop = Math.round(maxScroll * restoreScrollRatio);
      } else {
        scrollArea.scrollTop = 0;
      }
    });

    // Update chapter progress UI
    const chapterNum = clamped + 1;
    document.getElementById('epubChapterLabel').textContent = `Ch ${chapterNum} / ${total}`;
    const slider = document.getElementById('epubChapterSlider');
    slider.max = total;
    slider.value = chapterNum;

    // Save progress
    epubState.item.currentPage = chapterNum;
    epubState.item.totalPages = total;
    epubState.item.lastReadAt = Date.now();
    epubState.item.status = chapterNum >= total ? 'finished' : 'reading';
    await app.dbPutItem(epubState.item);
    if (window.FolioVault) {
      window.FolioVault.recordPagesRead(1);
      window.FolioVault.updateNextVolumeBanner(epubState.item, chapterNum, total);
    }
    renderEpubToc();
  }

  function renderEpubToc() {
    const app = getApp();
    const list = document.getElementById('epubTocList');
    if (!list || !epubState.parsed) return;
    const entries = epubState.parsed.toc.length > 0
      ? epubState.parsed.toc
      : epubState.parsed.spine.map((s, idx) => ({ label: `Chapter ${idx + 1}`, chapterIndex: idx }));

    list.innerHTML = entries.map((e) => {
      const active = e.chapterIndex === epubState.chapterIndex;
      return `
        <button type="button" data-epub-ch="${e.chapterIndex}" class="w-full text-left px-3 py-2 rounded-xl text-xs transition ${active ? 'btn-accent font-semibold' : 'surface border text-main hover:opacity-80'}">
          ${app.escapeHtml(e.label)}
        </button>
      `;
    }).join('');

    list.querySelectorAll('[data-epub-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        renderEpubChapter(Number(btn.getAttribute('data-epub-ch')), 0);
        document.getElementById('epubTocDrawer').classList.add('hidden');
      });
    });
  }

  async function openEpubReader(item) {
    const app = getApp();
    const buf = await app.dbGetBlob(item.id);
    if (!buf) {
      app.showToast('EPUB binary not found (may have been offloaded). Re-import the file.');
      return;
    }

    document.getElementById('libraryView').classList.add('hidden');
    document.getElementById('epubReaderView').classList.remove('hidden');
    document.getElementById('epubReaderTitle').textContent = item.title;
    document.getElementById('epubScratchpad').value = item.notes || '';
    document.getElementById('epubContentBody').innerHTML = '<p class="text-sm text-sub py-12 text-center">Loading EPUB...</p>';

    try {
      const parsed = await parseEpubArchive(buf);
      epubState.item = item;
      epubState.parsed = parsed;
      const startIdx = Math.max(0, (item.currentPage || 1) - 1);
      await renderEpubChapter(startIdx, item.epubScrollRatio || 0);
      if (window.FolioVault) window.FolioVault.startReadingTimer();
      app.refreshIcons();
    } catch (err) {
      console.error(err);
      app.showToast('Could not open EPUB file.');
      closeEpubReader();
    }
  }

  function closeEpubReader() {
    const app = getApp();
    cleanupEpubBlobUrls();
    epubState.parsed = null;
    epubState.item = null;
    document.getElementById('epubReaderView').classList.add('hidden');
    document.getElementById('epubTocDrawer').classList.add('hidden');
    document.getElementById('epubSettingsDrawer').classList.add('hidden');
    document.getElementById('libraryView').classList.remove('hidden');
    if (window.FolioVault) window.FolioVault.stopReadingTimer();
    if (window.FolioTTS) window.FolioTTS.close();
    if (window.FolioV3Study) window.FolioV3Study.hideRuler();
    if (app) app.renderLibrary();
  }

  function initFormatsModule() {
    const app = getApp();
    if (!app) return;

    const backBtn = document.getElementById('epubBackBtn');
    if (backBtn) backBtn.addEventListener('click', closeEpubReader);

    const prevBtn = document.getElementById('epubPrevBtn');
    if (prevBtn) prevBtn.addEventListener('click', () => renderEpubChapter(epubState.chapterIndex - 1, 0));

    const nextBtn = document.getElementById('epubNextBtn');
    if (nextBtn) nextBtn.addEventListener('click', () => renderEpubChapter(epubState.chapterIndex + 1, 0));

    const slider = document.getElementById('epubChapterSlider');
    if (slider) {
      slider.addEventListener('change', (e) => {
        renderEpubChapter(Number(e.target.value) - 1, 0);
      });
    }

    const tocBtn = document.getElementById('epubTocBtn');
    if (tocBtn) {
      tocBtn.addEventListener('click', () => {
        document.getElementById('epubSettingsDrawer').classList.add('hidden');
        document.getElementById('epubTocDrawer').classList.toggle('hidden');
      });
    }
    const closeTocBtn = document.getElementById('closeEpubTocBtn');
    if (closeTocBtn) closeTocBtn.addEventListener('click', () => document.getElementById('epubTocDrawer').classList.add('hidden'));

    const setBtn = document.getElementById('epubSettingsBtn');
    if (setBtn) {
      setBtn.addEventListener('click', () => {
        document.getElementById('epubTocDrawer').classList.add('hidden');
        document.getElementById('epubSettingsDrawer').classList.toggle('hidden');
      });
    }
    const closeSetBtn = document.getElementById('closeEpubSettingsBtn');
    if (closeSetBtn) closeSetBtn.addEventListener('click', () => document.getElementById('epubSettingsDrawer').classList.add('hidden'));

    // Typography controls
    document.querySelectorAll('[data-epub-font]').forEach((btn) => {
      btn.addEventListener('click', () => {
        app.state.settings.epubFontFamily = btn.getAttribute('data-epub-font');
        app.saveSettings();
        applyEpubStyles();
      });
    });

    document.querySelectorAll('[data-epub-margin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        app.state.settings.epubMargin = btn.getAttribute('data-epub-margin');
        app.saveSettings();
        applyEpubStyles();
      });
    });

    document.querySelectorAll('[data-epub-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        app.state.settings.readerTheme = btn.getAttribute('data-epub-theme');
        app.saveSettings();
        applyEpubStyles();
      });
    });

    const fsDec = document.getElementById('epubFontDecBtn');
    if (fsDec) {
      fsDec.addEventListener('click', () => {
        app.state.settings.epubFontSize = Math.max(14, (app.state.settings.epubFontSize || 18) - 1);
        app.saveSettings();
        applyEpubStyles();
      });
    }
    const fsInc = document.getElementById('epubFontIncBtn');
    if (fsInc) {
      fsInc.addEventListener('click', () => {
        app.state.settings.epubFontSize = Math.min(28, (app.state.settings.epubFontSize || 18) + 1);
        app.saveSettings();
        applyEpubStyles();
      });
    }

    const lhDec = document.getElementById('epubLhDecBtn');
    if (lhDec) {
      lhDec.addEventListener('click', () => {
        app.state.settings.epubLineHeight = Math.max(1.3, Number(((app.state.settings.epubLineHeight || 1.7) - 0.1).toFixed(1)));
        app.saveSettings();
        applyEpubStyles();
      });
    }
    const lhInc = document.getElementById('epubLhIncBtn');
    if (lhInc) {
      lhInc.addEventListener('click', () => {
        app.state.settings.epubLineHeight = Math.min(2.2, Number(((app.state.settings.epubLineHeight || 1.7) + 0.1).toFixed(1)));
        app.saveSettings();
        applyEpubStyles();
      });
    }

    // Auto-save EPUB scroll ratio + scratchpad notes
    let scrollSaveTimer = null;
    const scrollArea = document.getElementById('epubScrollArea');
    if (scrollArea) {
      scrollArea.addEventListener('scroll', () => {
        if (!epubState.item) return;
        clearTimeout(scrollSaveTimer);
        scrollSaveTimer = setTimeout(async () => {
          if (!epubState.item) return;
          const maxScroll = Math.max(1, scrollArea.scrollHeight - scrollArea.clientHeight);
          epubState.item.epubScrollRatio = Math.max(0, Math.min(1, scrollArea.scrollTop / maxScroll));
          await app.dbPutItem(epubState.item);
        }, 350);
      }, { passive: true });
    }

    let noteTimer = null;
    const scratchpad = document.getElementById('epubScratchpad');
    if (scratchpad) {
      scratchpad.addEventListener('input', () => {
        if (!epubState.item) return;
        clearTimeout(noteTimer);
        noteTimer = setTimeout(async () => {
          if (!epubState.item) return;
          epubState.item.notes = scratchpad.value;
          await app.dbPutItem(epubState.item);
        }, 400);
      });
    }
  }

  window.FolioFormats = {
    init: initFormatsModule,
    extractCbzMetadata,
    createCbzVirtualDoc,
    extractEpubMetadata,
    openEpubReader,
    closeEpubReader
  };
})();
