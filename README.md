# Post It – Browser Extension

A small extension that lets you note **why you opened** a page. The note pops up when you come back to that page after a long time, stays with your tab history, and is removed when you clear browser history.

## Features

- **Reason for opening** – Type why you opened the current page and save.
- **Popup after a long time** – If you have a saved note and revisit the page after **7 days**, the note opens automatically.
- **Tab-scoped** – The post-it lives in the tab; when you close the tab, the note panel is gone, but the saved reason stays in history.
- **Tied to history** – Notes are stored per URL. When you **clear browsing history**, notes for removed URLs are deleted on the next cleanup.
- **Mobile-friendly** – Works in Chrome on Android (same extension, responsive UI and touch-friendly controls).

## Install (Chrome / Edge)

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn **Developer mode** on (top right).
3. Click **Load unpacked** and choose the `post-it-extension` folder.
4. The extension is now active on all sites.

## Usage

- On any page, use the **Post It** pill (bottom-right) to open the note panel.
- Enter why you opened the page and click **Save** (or blur the textarea to auto-save).
- Close the panel with **Close** or by clicking the pill again.
- When you return to the same page after **7 days**, the note will open automatically.

## Mobile (Chrome for Android)

- Install the same unpacked extension on desktop first, then either:
  - **Chrome Web Store**: Publish the extension and install from the store on your phone, or
  - **Developer mode**: On Android, Chrome can load unpacked extensions in developer mode if you connect the device and use “Load unpacked” from a desktop Chrome managing the device.
- The floating **Post It** button and panel are responsive and use large touch targets.

## Technical notes

- **Manifest V3**, permissions: `storage`, `history`, `activeTab`, `<all_urls>`.
- All logic and styles live in **one file**: `post-it.js` (used as both the service worker and the content script; CSS is injected at runtime). Only `manifest.json` is separate (required by Chrome).
- Notes are stored in `chrome.storage.local` keyed by URL. A background job syncs with `chrome.history`: if a URL no longer has visits (e.g. after “Clear browsing data”), its note is removed.
- “Long time” is **7 days** (configurable in `post-it.js`: `LONG_TIME_MS`).

## Optional: icons

To add icons, create an `icons` folder with `icon16.png`, `icon48.png`, and `icon128.png`, then add to `manifest.json`:

```json
"icons": {
  "16": "icons/icon16.png",
  "48": "icons/icon48.png",
  "128": "icons/icon128.png"
}
```
