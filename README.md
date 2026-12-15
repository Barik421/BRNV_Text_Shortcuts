# BRNV Text Shortcuts

Free Chrome Extension (Manifest V3) for folder-based text shortcuts with instant plain-text expansion inside editable fields.

## Key Features

- Instant shortcut expansion with no Enter, Space, Tab, or extra button
- Folder-based shortcut management
- Fast popup search across name, trigger, and content
- Main dashboard with modal editor, settings, and lightweight statistics
- English and Ukrainian interface
- Reviewed imports and folder transfers using BRNV JSON and CSV

## Install in Chrome

1. Open `chrome://extensions`
2. Enable `Developer mode`
3. Click `Load unpacked`
4. Select this project folder

## Localization

- Supported languages: English, Ukrainian
- Default language: English
- Language can be changed in Settings

## Storage

- `chrome.storage.sync`: shortcuts, folders, and user settings
- `chrome.storage.local`: usage statistics and runtime-friendly local counters

## Import / Export

- In Settings, Transfer shortcuts defaults to the shared Windows/Chrome JSON archive. It preserves shortcut and folder IDs, enabled status and favorites. General maps to no folder. CSV uses folder names and omits empty folders.
- Import accepts BRNV Windows JSON v1, Chrome JSON v1, Text Blaze JSON v7, Raycast JSON, TextExpander CSV, plain Alfred .alfredsnippets collections and Apple XML .plist files. Choose a destination to override the source folders. Existing settings and shortcuts are kept. Chrome v1 export includes settings for legacy readers.
- Review unchecked rows before saving. Commands remain literal, HTML is flattened, and nested folder structure and Alfred collection prefixes are not transferred. Individual files and decompressed Alfred entries together are limited to 20 MB.
- Large sync values use gzip chunks. Update all Chrome clients before sharing these values. Chrome Sync total storage limits still apply. Run `node --test tests/exchange.test.mjs` for transfer tests.
- JSON import validates required fields, duplicate triggers, and prefix conflicts before saving
