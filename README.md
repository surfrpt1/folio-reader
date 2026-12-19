# Folio — Private iPad Reading Vault

A single-file, local-first web reading app designed to be added to your **iPad Home Screen** (or any desktop/mobile browser) for reading PDFs and tracking online books with persistent progress—without accounts, servers, or cloud uploads.

**Live App:** [surfrpt1.github.io/folio-reader](https://surfrpt1.github.io/folio-reader/)

---

## Why Folio?

Saving online books or PDFs to your iPad Home Screen normally loses your reading position whenever Safari reloads the tab. Folio solves that by combining a built-in **manga & webtoon-style PDF reader**, an **online book link tracker**, and **100% local IndexedDB storage** in a single self-contained HTML file.

## Features

### Manga & Webtoon-Style PDF Reader
- **Reading Layouts:** Switch anytime between **Long Strip** (continuous vertical scroll with lazy loading), **Single Page**, and **Double Page Spread** (great for iPad landscape and manga).
- **Reading Direction:** Toggle **Left → Right (LTR)** or **Right → Left (RTL)**—automatically adjusts spreads, tap zones, and keyboard navigation.
- **Page Fit & Zoom:** Choose **Fit Width**, **Fit Height**, **Original**, or custom zoom controls.
- **Long Strip Controls:** Adjustable page gaps (**Seamless**, **Tight**, **Cozy**) and **Auto-Scroll** (`Off`, `Slow`, `Medium`, `Fast`).
- **Immersive Fullscreen Reading:** Tap the center of any page (or press `H`) to hide/show toolbars.
- **Eye Comfort:** **Paper (Light)**, **Sepia**, and **Dark** reading modes plus a **Screen Brightness** dimmer slider (`35%–100%`).
- **Automatic Progress Saving:** Every page turn or scroll position saves automatically so you always resume on the exact page you left off.
- **Bookmarks & Notes:** Save page bookmarks with notes and a persistent book-level scratchpad.

### Online Book & Web Link Tracker
- Save URLs to web novels, online textbooks, documentation, or long-form articles.
- Track progress by **Chapters**, **Pages**, or **Percentage (%)** with `+1 / -1` buttons and a smooth progress slider.
- Save position bookmarks ("Stopped halfway down section 3") and reading notes.
- Open links directly in a new tab or test an optional inline preview.

### Privacy & Local-First Storage
- **100% Private on Your Device:** All uploaded PDFs, saved links, bookmarks, notes, and reading progress stay exclusively in your browser's local `IndexedDB` (`FolioPrivateVaultDB`). Nothing is ever sent to GitHub or any external server.
- **Optional 4-Digit PIN Lock:** Lock the library with a locally hashed (SHA-256) 4-digit passcode for casual on-device privacy.
- **JSON Backup & Restore:** Export and import your links, bookmarks, notes, and reading progress anytime.

---

## Use on iPad as a Home Screen App

1. Open **[surfrpt1.github.io/folio-reader](https://surfrpt1.github.io/folio-reader/)** in **Safari on iPad** (avoid Private Browsing so Safari preserves local storage).
2. Tap the **Share** button (square with upward arrow) and select **Add to Home Screen**.
3. Launch **Folio** from your Home Screen to read fullscreen with persistent local storage.

## Self-Hosting Your Own Copy

Folio is a single static file (`index.html`) with no build step or backend required:

1. Fork this repository (or download `index.html`).
2. Go to **Settings → Pages** in your repository.
3. Under **Build and deployment**, select **Deploy from a branch**, choose `main` and `/ (root)`, and click **Save**.

## Tech Stack

- Single-file HTML / CSS / Vanilla JavaScript
- [PDF.js](https://mozilla.github.io/pdf.js/) for client-side PDF rendering
- [Tailwind CSS](https://tailwindcss.com/) & [Lucide Icons](https://lucide.dev/)
- Browser `IndexedDB` + `localStorage` for offline-friendly local persistence
