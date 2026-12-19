# dsh-docx-superdoc-preview

English | [简体中文](README.md)

**DeepSeek Harness (DSH) right-sidebar Word document preview/editor plugin**: replaces the Document preview for `.docx` files with an editable, paginated SuperDoc editor; save your edits straight back to the original file. Only supports displaying native Word OMML formulas.

[![DSH](https://img.shields.io/badge/DSH-0.3.0--rc.4%20%7C%200.3.0--rc.2%20%7C%200.2.2--rc.5-1f6feb)](#compatible-harness-versions)
[![License: MIT](https://img.shields.io/badge/License-MIT-3fb950.svg)](LICENSE)
[![Issues welcome](https://img.shields.io/badge/Issues-welcome-8250df)](#feedback)

> Runs locally: document reading, editing, and saving all happen on your own computer. No remote service is involved.

> **Usage reminders**
> - After clicking a Word file link, if the right-hand pane does not show a preview, click the **"Reload" button in the top row** (the circular refresh icon).
> - After editing a Word document, **always click the "Save" button**. Changes are written back to the original file only after you see "Saved"; nothing is saved automatically if you do not click Save.

### Preview

![Right-sidebar Word preview and editing: document title area, toolbar, and Save button](screenshot.png)

*Top interface when opening a Chinese document in the right sidebar of the DeepSeek Harness 0.3.0-rc.2 desktop app (SuperDoc 2.10; shows the document title area and toolbar only).*

## Contents

- [Features](#features)
- [Compatible Harness versions](#compatible-harness-versions)
- [Installation](#installation)
- [Usage](#usage)
- [FAQ](#faq)
- [Known limitations](#known-limitations)
- [Development and directory layout](#development-and-directory-layout)
- [Feedback / Contributing](#feedback)
- [License](#license)

## Features

- **Paginated right-sidebar preview**: click a `.docx` file card in a conversation or a Word file in the file tree; the right-hand Document pane becomes a paginated, paper-style editor instead of a read-only converted preview.
- **Edit body text directly**: headings, paragraphs, tables, fonts, colors, alignment, and other common editing capabilities are provided by SuperDoc.
- **Save back to the original file**: click Save to export the current document as `.docx` and write it back to the **original path** through a temporary file plus an atomic rename; the title bar shows the save state (unsaved changes / saving / saved / save failed).
- **Automatic width fitting**: the editor zooms to the available width of the right sidebar and adapts again when the window is resized.
- **Friendly Chinese typesetting**: display-time fixes for centered formula paragraphs often found in engineering calculation documents (centered in the preview), while untouched formula paragraphs are restored to their original XML when saving so the native Word structure is preserved. Also fixes inline OMML formulas whose preceding space was abnormal, overlapped following text, or overflowed the right page edge in some paragraphs.
- **Chinese context menu**: when the system language is Chinese, the editor's right-click menu (Cut, Copy, Paste, Undo, Insert link, Insert table, etc.) is shown in Chinese; other system languages keep SuperDoc's default English menu.
- **Automatic Chinese/English support**: the plugin name and main interface text support Chinese and English and follow the language environment automatically; in a Chinese environment the plugin is named **DSH右侧栏Word预览及编辑**.
- **Word-native OMML formulas display only**: formulas render with proper superscripts, subscripts, and operators and are **not converted to images or plain text** (see [Known limitations](#known-limitations): the 2.10 engine supports display only, not formula editing).
- **Self-contained**: Host routes, file reading/writing, and SuperDoc static/engine assets are all provided by the plugin itself, with no dependency on other community plugins.

## Compatible Harness versions

| Item | Version |
|---|---|
| **DeepSeek Harness** | **0.3.0-rc.4** (current latest verification), 0.3.0-rc.2, 0.2.2-rc.5 |
| `engines.dsh` declaration | `^0.3.0-rc.2 \|\| ^0.2.2-rc.5` |
| SuperDoc | **2.10.0** |
| `@superdoc/docx-engine` | **0.9.0** |
| Node.js | ≥ 20 |
| Tested platform | Windows 11 desktop (other platforms untested; feedback welcome) |

**Why pin SuperDoc 2.10?** Under the DSH desktop shell (`dsh-app://` protocol), 2.40 had two problems: page-relative paths failed to load the worker, and OMML formulas were misaligned when the right sidebar was zoomed. Pagination and formula display are stable in 2.10, so this plugin intentionally pins `superdoc@2.10.0` and `@superdoc/docx-engine@0.9.0`. Do not upgrade these two dependencies yourself.

## Installation

### Option 1: Install from GitHub through Plugin Manager (recommended)

Prerequisites: the machine can access GitHub, and Git is installed (pnpm needs it to pull packages from GitHub).

In the DeepSeek Harness plugin manager, install from the Git address:

```text
github:ksmengtian/dsh-docx-superdoc-preview
```

Or, for a profile that supports the `dsh plugin` command (such as `web`), run in a terminal:

```bash
dsh plugin --profile web add github:ksmengtian/dsh-docx-superdoc-preview
```

> On Windows, the **desktop** app manages the `desktop` profile; the CLI does not manage it directly. Use the in-app Settings → Plugins install flow (or install manually as in Option 2). Use the profile name that matches your setup.

After installation, **fully quit Harness and start it again** (refreshing the page is not enough).

### Option 2: Manual installation (no git command needed)

1. Download this repository (`Code → Download ZIP` and extract it, or run `git clone https://github.com/ksmengtian/dsh-docx-superdoc-preview.git`).
2. Copy the extracted `dsh-docx-superdoc-preview` folder into your profile's `plugins` directory, for example on desktop:

   ```text
   C:\Users\<your username>\.dsh\profiles\desktop\plugins\dsh-docx-superdoc-preview
   ```

3. Edit the profile's `package.json`:

   - Add to `dependencies`:

     ```json
     "dsh-docx-superdoc-preview": "file:./plugins/dsh-docx-superdoc-preview"
     ```

   - Add to the `dsh.profile.bundles` array:

     ```json
     "dsh-docx-superdoc-preview"
     ```

   > Note: this plugin already declares `dsh.bundle.patch` and is loaded through the `bundles` list. **Do not** also insert a row with the same name manually in `cordis.patch.yml`, or it will be mounted twice.

4. In the profile directory, run `pnpm install` (this installs `superdoc@2.10.0`, `@superdoc/docx-engine@0.9.0`, and `fflate@0.8.3` according to the plugin dependencies).
5. **Fully quit and relaunch Harness.**

### Verify after installation

- Click any `.docx` in an attachment or the file tree; once it opens in the right sidebar, the title bar shows **Word (editable)**, along with paginated paper and the editing toolbar.
- In Settings → Plugins, the plugin appears as enabled under **DSH sidebar Word preview and edit** (in a Chinese environment: **DSH右侧栏Word预览及编辑**).
- Success means there are no errors and it no longer shows "Opening document…".

## Usage

1. Click a `.docx` file link in a conversation, or a Word file in the right-hand file tree.
2. **If the right-hand pane does not show a preview, click the "Reload" button in the top row** (the circular refresh icon to the right of "Word (editable)"). The right-hand Document pane opens the file with "Word (editable)"; wait a few seconds while the typesetting engine loads (about 10 MB of resources on first load).
3. Edit body text, tables, styles, and so on as in ordinary Word.
4. **After editing, always click the "Save" button in the upper-right corner.** Only after it goes through "Saving… → Saved" are the changes written back to the original file; without clicking Save nothing is saved automatically. A failure shows the reason.
5. Later, use Reload to reload the on-disk version; use Open with Word for a cross-check.

> Tip: for your first trial, change one sentence or one table cell, save, then open the original file in Microsoft Word/WPS to confirm. **Saving writes to the original file**, so back up important documents first (or save a copy and edit the copy).

### Preview and save behavior

- Only `.docx` (Word 2007+ OOXML) is handled; legacy `.doc` is not supported.
- Saving exports the `.docx` result of the current document; closing the tab or switching files without saving does not write anything.
- All editing happens in browser memory; **a file is written only when you click Save**.
- Writes use a temporary file plus rename. If the file is locked by Word/WPS or there is no permission, saving fails with a message; close the program holding the file and try again.

## FAQ

### Clicking a Word file link does not show a preview on the right?

Click the **"Reload" button in the top row** of the right sidebar (the circular refresh icon to the right of "Word (editable)") and wait a few seconds for the typesetting engine to load. If there is still no preview, confirm the file extension is `.docx` and that the plugin is enabled and Harness has been fully restarted after installation.

### Stuck on "Opening document…"?

**Fully quit DeepSeek Harness and start it again** (refreshing the page or only closing the right-hand pane is not enough).

This can happen when a previous SuperDoc engine instance is left over after a hot update of the plugin files or a page reload. A full restart loads a clean page and engine, and the document displays normally. If it is still stuck after restarting, report the DSH version, plugin version, and a screenshot in [Issues](https://github.com/ksmengtian/dsh-docx-superdoc-preview/issues).

### Only a read-only preview appears?

This means the current load did not use this plugin's "Word (editable)" viewer. Make sure the plugin is enabled and Harness was restarted, then check that "Word (editable)" appears in the viewer menu at the top of the right-hand document pane.

### What if saving fails?

- The file may be locked by Word/WPS: close the program holding it and try again.
- Check whether the file is read-only and whether the target folder is writable.
- The title bar shows a specific error when saving fails; attach a screenshot in an Issue.

### Can formulas be edited?

No. The current version (SuperDoc 2.10) only supports **displaying** OMML formulas (superscripts, subscripts, and operators render normally); there is no formula editing UI/API. To change formula content, open and edit the original file in Microsoft Word or WPS and save it.

### I typed text but the Save button is grey?

The button becomes available only after the editor detects a change. Make sure you are not editing in an area with no assigned text, such as a table or image area; also give the edit event a moment to register.

### "Incompatible plugin" after upgrading Harness?

`package.json` declares an `engines.dsh` range. If a newer DSH falls outside that range, the plugin manager reports an incompatibility. Report your DSH version in Issues and the range will be updated as soon as possible.

## Known limitations

- **OMML formulas can only be displayed, not edited**: SuperDoc 2.10 has no formula editing API. The plugin does not flatten formulas into text; they remain as OMML nodes in the DOCX.
- **Pagination may differ slightly from Word**: SuperDoc's layout engine and Microsoft Word's font/line-height calculations are not identical; complex documents may differ by a line or two or have slightly different table column widths. Use Word's rendering as the reference.
- **Complex objects may not render exactly**: charts, SmartArt, embedded OLE, text boxes, comments, revisions, macros, and other advanced structures may be incomplete or styled differently.
- **Only `.docx` is supported**; `.doc`, `.docm`, and `.dotx` are not.
- **Performance**: the first open loads about 10 MB of engine resources and may take a few seconds; for very large documents, use Word.
- **Platform**: only the Windows desktop app has been verified; macOS/Linux are untested (feedback welcome).
- **Do not upgrade to SuperDoc 2.40**: see [Compatible Harness versions](#compatible-harness-versions).

## Development and directory layout

This is a pure JavaScript (ESM) local DSH plugin. No build step is required; restart Harness after changing files.

```text
dsh-docx-superdoc-preview/
├── package.json         # package name, version, DSH bundle declaration, dependencies, engines.dsh
├── cordis.patch.yml     # bundle patch: inserts the docx-superdoc-preview plugin row
├── index.js             # Host half: HTTP routes, file read/write, display-time formula paragraph fixes
├── client.js            # Browser half: registers the Word (editable) viewer, loads SuperDoc, saves
├── locale/
│   ├── zh.json          # Chinese plugin name and description
│   └── en.json          # English plugin name and description
├── README.md            # Chinese documentation
├── README.en.md         # English documentation (this file)
└── LICENSE              # MIT
```

### How the plugin works in DSH

- The Host half registers `/docx-superdoc/*` routes through DSH's `webServer`:
  - `GET /docx-superdoc/ping`, `GET /docx-superdoc/info`: health check and engine versions.
  - `GET /docx-superdoc/assets/*`, `GET /docx-superdoc/engine/dist-cdn/*`: serve SuperDoc and docx-engine browser assets (including the worker).
  - `GET /docx-superdoc/file?sessionId=&path=`: read `.docx` bytes from the session workspace.
  - `PUT /docx-superdoc/save?sessionId=&path=`: save the exported result (temporary file + atomic rename).
- The Browser half registers the `docx-superdoc-preview` viewer through `ctx.documentPreviews.register` for the `docx` extension with `loading: "renderer"`, and renders the `Body` component in the right-sidebar `sidebar.right.tab.document` slot.
- Reading and saving are allowed only for `.docx` files inside the session workspace; the routes listen only on local loopback.

### Development guide

1. Edit `client.js` or `index.js`; no build step is required.
2. Sync the files to the profile's plugin directory (or wherever you installed it), **fully quit Harness**, then restart to verify.
3. Client loading note: the loading effect must not depend on function references that change every render (this plugin stores the translator in a ref). Otherwise it will repeatedly destroy and create SuperDoc instances, showing as a permanent "Opening document…".

### Changelog

- **v1.0.1**
  - Added localized Chinese and English plugin names: Chinese environments show **DSH右侧栏Word预览及编辑**.
  - In a Chinese environment, the circular reload icon to the right of "Word (editable)" is followed by the visible label **重载**; in an English environment it shows **Reload**.
  - Plugin names and interface text automatically follow the language environment and support Chinese and English.
  - Updated the Chinese and English plugin descriptions to state that the plugin only supports displaying native Word OMML formulas.
  - Added an English README (`README.en.md`).

- **v1.0.0** (stable)
  - Consolidated and stabilized earlier OMML layout fixes: abnormal whitespace before inline formulas, formulas overlapping body text, or lines extending past the page edge.
  - When the system language is Chinese, the right-sidebar Word editor's context menu is displayed in Chinese; menu actions, shortcuts, and disabled states are unchanged.
  - Strengthened the client's re-entry protection against duplicate SuperDoc script loads during reloads.
  - Compatible with DeepSeek Harness 0.3.0-rc.2 / 0.2.2-rc.5; pins SuperDoc 2.10.0 + @superdoc/docx-engine 0.9.0.

- **v0.2.2**
  - Fixed inline OMML formulas overlapping following body text or extending past the page edge in some justified paragraphs.

- **v0.2.1**
  - Fixed abnormal whitespace before inline OMML formulas caused by inherited first-line paragraph indentation.
  - Chinese context menu labels for Chinese systems (using `ui.contextMenu.menuProvider` to replace built-in labels; actions, disabled states, and shortcuts unchanged).
  - Added re-entry protection after client hot updates: reuse the already loaded SuperDoc script in the DOM instead of injecting a duplicate that can break initialization.

- **v0.2.0** (first public release)
  - DSH 0.3.0-rc.2 support: fixed the right sidebar staying at "Opening document…" by removing per-render translator dependencies from the loading effect, preventing repeated SuperDoc destroy/create cycles; removed duplicate plugin mounts.
  - Pinned SuperDoc 2.10.0 + @superdoc/docx-engine 0.9.0; kept the display-time centering fix for formula paragraphs.
  - Added package.json metadata (engines.dsh, dependencies, repository, license) and complete README documentation.

## Feedback

- **Bug reports / feature requests**: [Open an issue](https://github.com/ksmengtian/dsh-docx-superdoc-preview/issues)
- When reporting, include: DSH version, plugin version, operating system, reproduction steps, screenshot or error text (can be copied from the `F12` Developer Tools Console).
- Forks, pull requests, modifications, and redistribution are welcome.

## License

- **This plugin's code**: MIT License — free to use, modify, and redistribute (see [LICENSE](LICENSE); please retain the copyright and license notice).
- **Third-party runtimes** (not included in this repository's source; installed by the dependency manager):
  - [SuperDoc](https://www.superdoc.dev/) (`superdoc` package): **AGPL-3.0**;
  - `@superdoc/docx-engine`: SuperDoc's proprietary license (commercial use is subject to its licensing terms).
- This plugin is only a local integration that calls those upstream dependencies. Before use, redistribution, or commercial deployment, check the upstream licensing requirements yourself. The author is not responsible for data loss or document damage caused by use of this plugin; back up important documents first.

---

**Keywords**: DeepSeek Harness plugin · DSH plugin · Word editing · DOCX preview · SuperDoc · OMML formula display · right-sidebar document preview
