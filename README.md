<p align="center">
  <img src="apple-touch-icon.png" alt="Folio App Icon" width="96" height="96" style="border-radius: 22px;" />
</p>

<h1 align="center">Folio — Private iPad Reading Vault</h1>

<p align="center">
  An offline-first, zero-backend PWA for reading PDFs and tracking online books on iPad—with persistent reading progress, manga &amp; webtoon reading modes, and 100% local storage.
</p>

**Live App:** [surfrpt1.github.io/folio-reader](https://surfrpt1.github.io/folio-reader/)

---

## Why Folio?

Adding online books or PDFs to your iPad Home Screen normally loses your place whenever Safari reloads the tab and stops working the moment you go offline. Folio solves both with a zero-build, local-first PWA: all uploaded PDFs, bookmarks, notes, and exact page numbers live privately in your device's `IndexedDB`, and a Service Worker caches the app and PDF engine for full Airplane Mode reading.

---

## Features

### Offline-First PWA
- **True Offline Reading:** `sw.js` caches the app shell (`index.html`, `manifest.json`, `apple-touch-icon.png`), UI libraries, and the PDF.js worker automatically on first load.
- **Persistent Local Database:** Full PDF binaries, thumbnails, bookmarks, notes, and reading positions are stored locally in `IndexedDB` (`FolioPrivateVaultDB`).
- **Live Readiness Indicator:** Once cached, the footer updates to **`Offline-Ready · Local IndexedDB`**.

### Manga & Webtoon-Style PDF Reader
- **Three Reading Layouts:** Switch anytime between **Long Strip** (lazy-loaded continuous vertical scroll), **Single Page**, and **Double Page Spread** (ideal for iPad landscape).
- **Reading Direction:** Toggle **Left → Right (LTR)** or **Right → Left (RTL)**—automatically adapts spreads, tap zones, and keyboard navigation.
- **Page Fit & Strip Controls:** Choose **Fit Width**, **Fit Height**, **Original**, custom zoom, **Strip Gap** (`Seamless`, `Tight`, `Cozy`), and hands-free **Auto-Scroll** (`Off`, `Slow`, `Medium`, `Fast`).
- **Eye Comfort & Immersion:** **Paper**, **Sepia**, and **Dark** reading themes, a **Screen Brightness** dimmer (`35%–100%`), and tap-center immersive fullscreen mode (or press `H`).
- **Automatic Progress & Notes:** Every page turn or Long Strip scroll saves your exact page automatically, alongside page bookmarks and a persistent book scratchpad.
- **iPad Safe-Area Polish:** Portrait and landscape safe-area padding keeps controls clear of the iPadOS status bar and Home indicator.

### Smart `.pdf` Link Auto-Import & Fullscreen Web Reader
- **Direct `.pdf` URL Auto-Import:** Paste any `.pdf` link in **Add Book → Online Link** and Folio attempts to fetch and store it directly as a local offline PDF. If the remote host blocks cross-origin downloads (CORS), an inline 2-step **Download PDF → Import Downloaded PDF** flow lets you import it in seconds.
- **Fullscreen Web Link Reader:** Regular online books and web articles open directly fullscreen with a compact `- / +` quick progress stepper in the top bar and a slide-out **Progress & Notes** drawer.

### Privacy & Backup
- **Zero Server Storage:** Even when hosted on a public GitHub Pages repo, GitHub only serves the empty static app code. Your PDFs, links, notes, and progress never leave your device.
- **Optional 4-Digit PIN Lock:** Locally hashes your passcode with SHA-256 in `localStorage` for casual on-device privacy (paired with your iPad's Face ID / Touch ID / Passcode as the primary OS security layer).
- **JSON Backup & Restore:** Export and import your links, bookmarks, notes, and reading progress anytime.

---

## Project Architecture

Zero build tools, zero npm dependencies, and zero backend servers:

| File | Purpose |
| :--- | :--- |
| `index.html` | Self-contained SPA: library UI, PDF.js reader, fullscreen link reader, IndexedDB layer, PIN lock, and SW registration |
| `sw.js` | Service Worker implementing network-first navigation with offline fallback and stale-while-revalidate asset caching |
| `manifest.json` | Web App Manifest configuring standalone Home Screen display, scope, theme color, and icon |
| `apple-touch-icon.png` | Custom `180×180` PNG app icon and browser favicon |

---

## Setup on iPad

1. Open the live app in **Safari on iPad** (use normal browsing, not Private Browsing, so Safari preserves local storage).
2. Tap **Share → Add to Home Screen** and launch **Folio** from your Home Screen.
3. Wait once while online until the bottom-right footer shows **`Offline-Ready · Local IndexedDB`**—after that, your local PDFs work completely offline in Airplane Mode.

## Self-Host Your Own Copy

1. Fork this repository.
2. Open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch** → `main` → `/ (root)` and click **Save**.

---

## Known Browser Limitations

- **CORS-Protected `.pdf` URLs:** Browser security prevents static sites from silently fetching PDFs from hosts that disallow cross-origin requests. Folio handles this cleanly with the inline Download → Import fallback.
- **External Web Links Offline:** Locally uploaded/imported PDFs work 100% offline, while external website links still require internet to load the remote page (their saved progress and notes remain accessible offline).
- **iPadOS Storage Persistence:** Always use Folio from your **Home Screen icon** rather than temporary or Private Safari tabs, and periodically export a JSON backup from **iPad & Backup**.
