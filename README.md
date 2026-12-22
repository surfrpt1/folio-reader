<p align="center">
  <img src="apple-touch-icon.png" alt="Folio App Icon" width="96" height="96" style="border-radius: 22px;" />
</p>

<h1 align="center">Folio — Private iPad Reading Vault</h1>

<p align="center">
  An offline-first, zero-backend PWA for reading PDFs, EPUBs, CBZ/ZIP manga, and online books on iPad—with persistent reading progress, study tools, Apple Pencil ink, and 100% local storage.
</p>

**Live App:** [surfrpt1.github.io/folio-reader](https://surfrpt1.github.io/folio-reader/)

---

## Why Folio?

Adding online books or PDFs to your iPad Home Screen normally loses your place whenever Safari reloads the tab and stops working the moment you go offline. Folio solves both with a zero-build, local-first PWA: all uploaded PDFs, EPUBs, CBZ/ZIP comics, highlights, Apple Pencil strokes, notes, and exact reading positions live privately in your device's `IndexedDB`, and a Service Worker caches the app and offline engines for full Airplane Mode reading.

---

## Features

### 1. Multi-Format Offline Reader
- **PDF Reader:** Switch anytime between **Long Strip**, **Single Page**, and **Double Page Spread** with **LTR/RTL** direction, **Fit Width / Fit Height / Original** sizing, **Strip Gap**, hands-free **Auto-Scroll**, and **Paper / Sepia / Dark** themes.
- **Native EPUB Reader:** Reflowable text with **Serif / Sans / System** fonts, **14px–28px** font size, **1.3–2.2** line height, adjustable margins, **Chapter TOC**, and automatic scroll resume.
- **CBZ/ZIP Comic & Manga Reader:** Automatic natural page sorting inside **Long Strip**, **Single Page**, and **Double Page Spread** layouts.
- **Smart `.pdf` Link Auto-Import & Fullscreen Web Reader:** Paste a direct `.pdf` link to fetch and store it locally for offline reading (with a 2-step fallback when CORS blocks direct downloads), or open online books and articles in a fullscreen web reader with a quick progress stepper and notes drawer.

### 2. Study & iPad Touch Power-Ups
- **PDF Table of Contents & Full-Text Search:** Jump directly via document outline or search across pages with contextual snippets and **Prev/Next** match jumps.
- **Smart Dark Mode & Auto-Margin Crop:** **Warm / Deep** invert modes for comfortable night reading plus automatic margin cropping for tighter layouts.
- **Color Highlights & Markdown `.md` Export:** Save color-coded highlights and export your highlights and notes as clean Markdown (`.md`) files.
- **Apple Pencil & Freehand Ink Overlay:** Draw directly over pages with **Pen**, **Highlighter**, and **Eraser** tools, **4 colors**, and **Undo**—saved as vector strokes in `IndexedDB`.
- **Pinch-to-Zoom, Double-Tap Zoom & Visual Thumbnail Scrubber:** Responsive touch gestures paired with a visual thumbnail scrubber for fast page navigation.

### 3. Library Organization, Stats & Full Vault Backup
- **Custom Shelves & Series Grouping:** Organize your vault with custom covers, a metadata editor, series stacks, and a **Next Vol →** handoff banner.
- **Reading Stats & Daily Streak:** Track your reading habit with a daily streak counter and a **14-day activity bar chart**.
- **Full `.folio` Vault Backup & Storage Manager:** Export/import a complete `.folio` ZIP archive containing binaries, notes, highlights, ink strokes, and stats, plus per-book storage inspection and binary offload.
- **Optional 4-Digit PIN Lock:** Locally hashed on-device PIN lock for casual privacy alongside iPadOS Face ID / Touch ID / Passcode.

---

## Project Architecture

| File | Purpose |
| --- | --- |
| `index.html` | Main app shell, reader UI, library views, styles, and core bootstrap logic. |
| `folio-v2-ui.js` | Folio v2 UI enhancements including shelves, series stacks, reading stats, and controls. |
| `folio-vault.js` | `IndexedDB` vault storage, `.folio` ZIP backup/restore, storage manager, and binary offload. |
| `folio-formats.js` | Native EPUB reflowable reader and CBZ/ZIP comic & manga reader with natural page sorting. |
| `folio-pdf-tools.js` | PDF Table of Contents, full-text search, smart dark mode, auto-margin crop, highlights, and Apple Pencil ink overlay. |
| `sw.js` | Service Worker caching core local assets (`folio-reader-v2`) and CDN dependencies (including JSZip) for offline use. |
| `manifest.json` | Web app manifest enabling iPad Home Screen installation and standalone PWA display. |
| `apple-touch-icon.png` | App icon used on the iPad Home Screen and README header. |

---

## Setup on iPad

1. Open **[surfrpt1.github.io/folio-reader](https://surfrpt1.github.io/folio-reader/)** in **Safari** on your iPad.
2. Tap **Share → Add to Home Screen**, then tap **Add**.
3. Launch **Folio** from your Home Screen and wait for the initial cache to complete.
4. Once **`Offline-Ready · Local IndexedDB`** appears in the footer, PDFs, EPUBs, and CBZ books work completely offline in Airplane Mode.
