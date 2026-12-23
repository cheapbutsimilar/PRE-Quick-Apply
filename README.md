# PRE Quick Apply

**Raycast-style effect search & quick apply for Adobe Premiere Pro — plus a 1-click VFX Difference Checker (VFX 검수 원클릭 매크로).**

[![CI](https://github.com/cheapbutsimilar/PRE-Quick-Apply/actions/workflows/ci.yml/badge.svg)](https://github.com/cheapbutsimilar/PRE-Quick-Apply/actions/workflows/ci.yml)
[![Release](https://github.com/cheapbutsimilar/PRE-Quick-Apply/actions/workflows/release.yml/badge.svg)](https://github.com/cheapbutsimilar/PRE-Quick-Apply/releases/latest)

<p align="center">
  <img src="docs/assets/quick-apply-demo.gif" width="100%" alt="PRE Quick Apply demo: shortcut opens the command palette over the Premiere timeline, typing blur or lumetri narrows the list, Enter applies the effect to the selected clip" />
</p>
<p align="center"><sub>Shortcut (rebound to <code>Ctrl+Space</code> here — <code>Ctrl+K</code> always works) → type <code>blur</code> or <code>lumetri</code> → <code>Enter</code>. The palette closes and the effect lands on the selected clip.</sub></p>

> **Windows: [download the 1-click installer](https://github.com/cheapbutsimilar/PRE-Quick-Apply/releases/latest)** (`PRE-Quick-Apply_<version>_setup.exe`), run it, restart Premiere Pro. No manual registry edits or admin rights required. The panel then keeps itself up to date.

---

## Why PRE Quick Apply

- **One shortcut, one small window.** Press the hotkey over the Timeline or Program Monitor and start typing. The 400 × 194 palette appears over Premiere instead of behind a stack of menus, and closes the moment the effect is applied.
- **Fuzzy search that speaks editor.** `g b` → Gaussian Blur, `ws` → Warp Stabilizer, `ㄷㅈㅂ` → Cross Dissolve. Word prefixes, compact acronyms, typos, keyword aliases and Korean 초성 all work — over 128 video effects, 51 audio effects, 46 video transitions and 3 audio transitions, plus your presets and panel commands.
- **Preset slots 1–9.** Capture a clip's whole effect stack, parameter values included, and stamp it on another clip with `Alt+1…9` or from the palette.
- **VFX QC in one click.** Difference Check aligns the delivered comp over the original, switches **Opacity ▸ Blend Mode** to Difference, amplifies faint residue (×4 / ×8 / ×16) with a tracked inspection layer, and splits or wipes the Program Monitor for review.
- **Native to the panel.** A restrained, native-feeling dark NLE UI: graphite surfaces, 1px hairlines, monochrome icons and a single selection blue. Runs as a CEP extension (2022–2026, macOS & Windows), an experimental UXP plug-in, or a browser dev mode that runs the real `jsx/host.jsx` against a mocked Premiere.

## At a glance

| | Keys | Action |
|---|---|---|
| Quick Apply | `Shift+C` (default) · `Ctrl+K` | Open the search window over the Timeline or Program Monitor. The open shortcut is rebindable — the demo rebinds it to `Ctrl+Space`. |
| Apply | `Enter` | Apply the active effect, preset or command to the selected clips |
| Transitions | `Alt+Enter` · `Shift+Enter` | Place at the clip start / on both edges |
| Preset slots | `Alt+1 … 9` | Apply preset slot 1–9 to the selected clip |
| Run Difference Check | `Alt+D` | Align the VFX clip over the original and set Blend Mode = Difference |
| High-contrast | `Alt+H` | Toggle the inspection layer (×4 / ×8 / ×16 gain) |
| Blend A/B | `Alt+B` | Flip Difference ↔ Normal |
| Restore / Revert | `Alt+R` | Revert blend, comparison crop and the inspection layer |

`Ctrl` = `⌘` and `Alt` = `⌥` on macOS. Every shortcut is rebindable in **Settings ▸ Shortcut Settings** — see [Keyboard shortcuts](#keyboard-shortcuts).

## Install & build

**Windows (1-click).** Download [`PRE-Quick-Apply_<version>_setup.exe`](https://github.com/cheapbutsimilar/PRE-Quick-Apply/releases/latest) and run it. It is a per-user installer (no UAC prompt) that enables CEP debug mode for you, registers an uninstaller and keeps itself up to date. Restart Premiere Pro, focus the Timeline and press `Shift+C` — or open **Window ▸ Extensions ▸ PRE Quick Apply**.

**macOS / manual.** Download `PRE-Quick-Apply_<version>_cep.zip` and unzip it into `~/Library/Application Support/Adobe/CEP/extensions/` so that you get a `PRE-Quick-Apply` folder there, enable debug mode once (`npm run debug:enable`) and restart Premiere. Full details: [Install (1-click, Windows)](#install-1-click-windows) and [Installing in Premiere Pro (debug mode)](#installing-in-premiere-pro-debug-mode).

**Build from source** — Node.js 22, plus the .NET SDK 8 for the Windows shortcut helper:

```bash
npm install
npm run dev      # browser dev server → http://127.0.0.1:5173
npm test         # Vitest suite
npm run check    # typecheck + tests + build
npm run build    # CEP extension → dist/
```

All scripts and requirements are in [Quick start](#quick-start); releasing is in [Releasing](#releasing).

---

## Preset Slots & VFX Diff Checker

<p align="center">
  <img src="docs/assets/vfx-diff-presets.gif" width="100%" alt="PRE Quick Apply preset slots and VFX Difference Checker: Alt+1 applies a saved grade, a click applies a second preset, then the VFX Check tab runs Difference, high-contrast inspection and split comparison" />
</p>
<p align="center"><sub><code>Alt+1</code> stamps a saved grade, one click re-applies another preset. Then <code>Alt+D</code> → Difference → high-contrast inspection → Split comparison in the Program Monitor.</sub></p>

- **Preset slots.** Build an effect stack on a clip, open **Presets ▸ Capture**, and it is stored with its scalar, boolean and point values. Apply it with `Alt+1…9`, the slot's **Apply** button, or by name from Quick Apply.
- **VFX Difference Checker.** Select the delivered VFX clip and run Difference Check (`Alt+D`). Identical pixels turn black, every change lights up. **High-contrast** (`Alt+H`) places your project's Adjustment Layer on V3 as `PQA Inspect` and adds Levels for ×4 / ×8 / ×16 gain. **Split / Wipe** crops the VFX clip for a side-by-side review in the Program Monitor. `Alt+B` flips Difference ↔ Normal, and `Alt+R` puts everything back.
- **Pairing rules, languages and limits** are in [Usage guide ▸ VFX Difference Checker](#vfx-difference-checker).

---

## Contents

- [Why PRE Quick Apply](#why-pre-quick-apply)
- [At a glance](#at-a-glance)
- [Install & build](#install--build)
- [Preset Slots & VFX Diff Checker](#preset-slots--vfx-diff-checker)
- [Features](#features)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Design](#design)
- [Compatibility](#compatibility)
- [Install (1-click, Windows)](#install-1-click-windows)
- [Updates](#updates)
- [Quick start](#quick-start)
- [Installing in Premiere Pro (debug mode)](#installing-in-premiere-pro-debug-mode)
- [Usage guide](#usage-guide)
- [Architecture](#architecture)
- [Testing](#testing)
- [Releasing](#releasing)
- [Troubleshooting](#troubleshooting)
- [Known limitations](#known-limitations)

---

## Features

### A · Quick Search & Apply

- **One shortcut, one small window.** In the Windows CEP build, [press Shift+C](#from-the-timeline-or-program-monitor) with the search window closed. The shortcut opens a 400 × 194 modeless search window over Premiere. You can also open it from **Window ▸ Extensions ▸ PRE Quick Apply**. Start typing immediately. Enter applies the result and closes the window on success. Esc dismisses it even with a query. Disable **Close palette after apply** to keep searching.
- **Tools on demand.** The gear opens Settings in the same window. Settings, VFX Check and Presets expand it to 420 × 500. Choose Search or press Esc outside a field to return to compact search. The experimental UXP build opens in search mode inside a host-managed panel.
- **Distraction-free Quick Apply.** Compact mode hides the header, tabs and status. You get one auto-focused search field (plus a small settings button), dense one-line rows (`[icon] Effect Name ……… Video Effects > Blur & Sharpen`) with a solid blue bar and an `Apply ↵` badge on the active row, and a one-line footer: `Apply Enter · Close Esc · Keyboard Shortcut`.
- **Keyboard first.** Use `↑ ↓` to move, `Enter` to apply, `Alt+Enter` / `Shift+Enter` to place a transition at the start / on both edges, `Tab` to cycle filters, `Ctrl+D` to favorite and `Esc` to clear or close.
- **Smart fuzzy search** (`src/lib/search/fuzzy.ts`):
  - word-prefix tokens: `w s` → **W**arp **S**tabilizer, `g b` → **G**aussian **B**lur, `l c` → **L**umetri **C**olor, `gaus bl`
  - compact acronyms: `ws`, `gb`, `lc`, `dtb` → Dip to Black
  - substrings, fzf-style subsequences that tolerate typos (`gausian`), keyword aliases (`green screen` → Ultra Key)
  - **Hangul 초성 search** and Korean aliases: `ㄷㅈㅂ` / `디졸브` → Cross Dissolve, `흑백` → Black & White. Localized effect names synced from a Korean Premiere UI also work.
  - ranking combines match quality, popularity, favorites and **frecency** (recent and frequent items float up)
- **Native catalog** (`src/lib/catalog/`): 128 video effects, 51 audio effects, 46 video transitions and 3 audio transitions, each with its English display name, `matchName`, bin/category and aliases.
- **Sync installed effects** reads Premiere's own lists through QE. It adds third-party plug-ins and localized names, and flags built-ins your build doesn't report.
- **Recents and favorites** are stored in `localStorage` across sessions.
- **9 user preset slots.** Capture the effect stack of the selected clip, including parameter values. You can then apply it with `Alt+1…9`, from the slot card, or by name from the palette.
- **Commands in the palette.** Every VFX-checker action, library sync, navigation, etc. is searchable.

### B · 1-Click VFX Difference Checker

| Step | What PRE Quick Apply does (ExtendScript, `jsx/host.jsx`) |
|---|---|
| **Run Difference Check** `Alt+D` | Finds the original + VFX pair (see [pairing rules](#how-clips-are-paired)). Aligns an existing edit on its own track above the original, preserving its effects and source in-point. A moved clip is trimmed if it extends past the plate. Bin footage goes directly above the original, creating V2 if needed. Occupied destinations are protected. Sets **Opacity ▸ Blend Mode = Difference**, so identical pixels turn black and altered pixels light up. |
| **Blend toggle** `Alt+B` | Switches between Difference and Normal in 1 click (A/B flip). |
| **High-contrast inspection** `Alt+H` | Places your project's Adjustment Layer on the first free track above (V3), renames it `PQA Inspect` and adds **Levels** with input-white lowered. That is an exposure/curve gain of ×4, ×8 or ×16, which exposes faint residue (grain, colour shifts, soft edges). If Levels is unavailable, it falls back to Brightness & Contrast. Toggle it off to remove the layer. |
| **Comparison view** | **Split** (50/50) or **Wipe** (slider) in the Program Monitor. This uses a Crop effect on the VFX clip, so one side shows the difference (or the VFX) and the other side shows the original. |
| **Restore / Revert** `Alt+R` | Restores the previous blend, reverts the Right Crop value set by the comparison and removes the tracked inspection layer. After a restart, only selected clips above V1 still set to Difference are reset to Normal. |

### Developer experience

- `npm run dev` runs the **real `jsx/host.jsx`** in the browser against a simulated Premiere ExtendScript + QE DOM (`src/mock/`). The dev page shows a mock **Program Monitor**: it composites the timeline with CSS (`mix-blend-mode: difference`, crop, Levels gain, …), so you can see exactly what the macro does. It also shows a clickable timeline and a project panel.
- CEP HMR mode (`npm run link -- --dev`) loads the Vite dev server inside Premiere.
- Automated tests check `host.jsx` for ES3 compatibility, drive the macros against the simulated DOM, cover search ranking, round-trip the CEP bridge, exercise the UI end to end, and validate the updater, the installer script and the release workflow.

---

## Keyboard shortcuts

`Ctrl` = `⌘` and `Alt` = `⌥` on macOS.

| Where | Keys | Action |
|---|---|---|
| Windows CEP, Premiere focused | `Shift+C` (default) | Open search from the Timeline or Program Monitor |
| Panel | `Shift+C` (default) or `Ctrl+K` | Toggle Quick Apply and focus search on open |
| | `Ctrl+1 … 4` | Search · VFX Check · Presets · Settings |
| | `Alt+D` / `Alt+B` / `Alt+H` / `Alt+R` | Difference check / toggle blend / high-contrast / restore |
| | `Alt+1 … 9` | Apply preset slot 1–9 |
| Search field | `↑` `↓` (`Ctrl+N` / `Ctrl+P`), `PgUp` `PgDn` | Move the selection |
| | `Enter` | Apply / run |
| | `Alt+Enter` · `Shift+Enter` | Transition at the clip **start** · on **both** edges |
| | `Ctrl+D` | Toggle favorite |
| | `Tab` / `Shift+Tab` | Cycle filter: All · Video · Audio · Transitions · Presets · Commands |
| | `Esc` | Close the CEP window or leave a tools view |

### Rebind or reset shortcuts

Under **Settings ▸ Shortcut Settings**, select the shortcut for Quick Apply, one of the four VFX actions, or a preset slot. Press a combination of Ctrl/Command, Alt/Option or Shift with A–Z, 0–9 or Space, or use F1–F12. The recorder uses physical keys, rejects duplicates and reserved editing keys, and cancels on Esc. Use the reset arrow for one action or **Reset all shortcuts**. Changes apply immediately and persist in `pqa:settings` in local storage. The fixed `Ctrl+K` alias stays available.

Shortcuts ignore settings inputs, preset names and IME composition. Once a search has text, Shift plus a printable key types into it. VFX and preset shortcuts work while Quick Apply has focus.

### From the Timeline or Program Monitor

**Windows CEP** — Install a build containing `QuickApplyHotkey-<version>.exe` and fully restart Premiere Pro. Click the Timeline or Program Monitor, press **Shift+C**, type `g b` and press Enter. The compact search window closes after applying Gaussian Blur. Press the shortcut again to start a new search. No Premiere menu assignment is needed.

- Open **Window ▸ Extensions ▸ PRE Quick Apply** if the shortcut does not respond. This also retries starting the launcher. Click the gear and look under **Shortcut Settings** for **Ready**, the active key and the **Enable in Premiere on Windows** switch. Rebinding and resetting update the Windows shortcut immediately.
- Premiere still receives the key. Remove any conflicting assignment in **Edit ▸ Keyboard Shortcuts**, including an earlier assignment to the extension, or choose another key such as **F8**. The launcher skips visible text carets, common edit controls, accessible text fields and dialogs. Premiere can draw titles without exposing an editing state to Windows. Use a non-printing key or turn off the switch if typing triggers search.
- The one visible menu entry opens a modeless window. A menu-less CEP `Custom` extension starts a .NET Framework 4.8 helper on Windows. Only while Adobe Premiere Pro is in front does the helper check the configured key and modifiers. It sends only `ready` and `open` over a private pipe, installs no system keyboard hook, and exits when the launcher stops. It does not change Premiere's keyboard layout. The two CEP contexts share just the selected shortcut (or `null` when disabled) via `PRE Quick Apply/hotkey.json` in the CEP user data folder.
- If Windows blocks the helper or the extension cannot start it, the menu and in-window shortcuts remain available. Check the status in Shortcut Settings and reinstall the complete Windows CEP package with Premiere closed.

**macOS CEP and UXP** — Premiere must expose the command to use a shortcut from outside the extension. In **Keyboard Shortcuts**, look for **PRE Quick Apply** under **Window ▸ Extensions** (or **Plugins** for UXP). Assign the key in Premiere and update it there after rebinding in the extension. If the command is absent, open it from the menu. CEP's `registerKeyEventsInterest` applies only when the extension has focus. UXP uses a panel.

---

## Design

The UI is meant to sit next to Premiere's own panels without drawing attention:

- Neutral charcoal and graphite surfaces from `#141414` to `#1E1E1E`, with crisp 1px `#2D2D2D` hairlines.
- Monochrome `#8E8E93` icons and secondary text.
- One accent, `#2680EB`, used only for selection, focus, the active tab underline and the primary action.
- No gradients, glows, coloured badges or decorative pills.
- Compact 12px system typography (Adobe Clean or Segoe UI or SF) with tabular numbers.
- Short opacity fades only. "Reduce motion" turns them off.

The tokens live in `tailwind.config.ts` (`ui.*`).

Inspired by AE Quick Apply, Video Copilot FX Console and Excalibur. The interface is a restrained, native-feeling dark NLE UI: graphite surfaces, 1px hairlines, monochrome icons and a single selection blue.

<p align="center"><img src="docs/palette.png" width="560" alt="Quick Apply search: 'g b' → Gaussian Blur" /></p>

![Docked panel next to the browser dev-mode mock of Premiere: difference check active, high-contrast inspection on V3](docs/overview.png)

---

## Compatibility

| Build | Premiere Pro | Bridge | Status |
|---|---|---|---|
| **CEP** (`dist/`) | 2022 (22.x) → 2026, macOS & Windows | CSInterface → ExtendScript + QE DOM | Full feature set |
| **UXP** (`dist-uxp/`) | 25.x+ (UXP-enabled builds) | `require('premierepro')` | **Experimental:** quick apply of video effects and transitions, plus blend Difference / Normal / Restore on the selection |
| **Browser** (`npm run dev`) | – | Mock DOM running the real `host.jsx` | Full feature set (simulated) |

The bridge is picked at runtime (`src/lib/host/index.ts`): CEP if `window.__adobe_cep__` exists, then UXP if `premierepro` resolves, otherwise the mock.

The UI is built for CEP's Chromium: the bundle targets `chrome88` (CEP 11) and uses **Tailwind v3**, because v4's CSS (`oklch`, `@property`, `color-mix`) does not run in Chromium 88/99. It is emitted as a single classic IIFE script, because `type="module"` scripts are blocked on `file://`.

---

## Install (1-click, Windows)

1. Open the [latest release](https://github.com/cheapbutsimilar/PRE-Quick-Apply/releases/latest) and download **`PRE-Quick-Apply_<version>_setup.exe`**.
2. Run it. It is a per-user installer, so there is no UAC prompt.
3. Restart Premiere Pro, focus the Timeline and press **Shift+C**. You can also open **Window ▸ Extensions ▸ PRE Quick Apply**.

What the installer does:

- Copies the extension to `%APPDATA%\Adobe\CEP\extensions\PRE-Quick-Apply` and replaces any previous version cleanly. It also removes the legacy `com.prequickapply.panel` folder. A dev junction made by `npm run link` is only unlinked; your checkout is never touched.
- Sets `PlayerDebugMode = 1` under `HKCU\Software\Adobe\CSXS.9` … `CSXS.13` (Premiere 2019 → 2026), so the unsigned panel loads without manual registry edits.
- Registers an uninstaller under **Settings ▸ Apps ▸ Installed apps ▸ PRE Quick Apply**. Uninstalling leaves `PlayerDebugMode` alone, because other extensions may rely on it.

For unattended installs (IT deployment, or the in-panel updater):

```bash
PRE-Quick-Apply_1.2.3_setup.exe /S
```

```bash
"%APPDATA%\Adobe\CEP\extensions\PRE-Quick-Apply\uninstall.exe" /S
```

**macOS / manual install.** Download `PRE-Quick-Apply_<version>_cep.zip` and unzip it into `~/Library/Application Support/Adobe/CEP/extensions/`, so that you get a `PRE-Quick-Apply` folder there. Then enable debug mode once (`npm run debug:enable`, or the `defaults write` commands [below](#installing-in-premiere-pro-debug-mode)) and restart Premiere.

---

## Updates

**Windows CEP 1.0.2 and later** — Turn on **Settings ▸ Updates ▸ Install updates automatically** to install stable releases while Premiere is running, even with search closed. This option is off by default. The hidden launcher checks GitHub every 12 hours, verifies the official installer against the release SHA-256 manifest and installs it silently. Check Settings for progress or errors. Restart Premiere when convenient to load the new version. Turning off automatic checks disables automatic installation too. Manual installation remains available with automatic installation off.

The panel checks [GitHub Releases](https://github.com/cheapbutsimilar/PRE-Quick-Apply/releases) (`api.github.com/repos/cheapbutsimilar/PRE-Quick-Apply/releases/latest`) a few seconds after startup, **at most once every 12 hours**. It compares the latest release with its own version from `package.json`. Turn this off, or press **Check now**, in **Settings ▸ Updates**.

When a newer version exists, a one-line strip appears under the tabs: `v1.3.0 available · Notes · Update · ✕`. **✕** hides that version; Settings still offers it.

**Update** works like this, depending on where the panel runs:

| Where | What 1-click Update does |
|---|---|
| CEP on Windows | Downloads `…_setup.exe` to `%TEMP%`, checks its SHA-256 against the release's `latest.json`, runs it silently (`/S`), then shows **Reload panel**. |
| CEP on macOS | Downloads `…_cep.zip`, checks it, unpacks it with `ditto`, swaps the extension folder (rolling back on failure), then shows **Reload panel**. |
| Dev checkout (`npm run link`) | Never overwritten. It opens the release page instead; update with `git pull && npm run build`. |
| UXP / CEP without Node | Opens the download page in your browser. |
| Browser dev mode (`npm run dev`) | Simulated: a fake next-minor release with fake progress, so you can preview the UI. Nothing is downloaded. |

**Reload panel** also drops the old ExtendScript host, so the new `jsx/host.jsx` loads. Restart Premiere after updating to reload the manifest and the Windows background launcher. In-panel installation requires a matching SHA-256 checksum. If it is missing, use the GitHub release page for a manual download. In-panel downloads need Node in CEP; the manifest enables it with `--enable-nodejs`.

---

## Quick start

Use Node.js 22. Install the .NET SDK 8 to build and test the Windows shortcut helper, including when cross-compiling from Linux or macOS. The first build restores the .NET Framework 4.8 reference assemblies from NuGet. A local CEP build without `dotnet` warns and supports menu activation only. CI and release packaging require the helper. Windows users running the installer only need .NET Framework 4.8.

```bash
npm install
```

```bash
npm run dev
```

The dev server runs at http://127.0.0.1:5173 and shows the panel next to the mock Premiere. Add `?palette` to the URL to preview just the palette in the browser.

Scripts:

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server with the mocked Premiere DOM |
| `npm run build` | Type-check and build the CEP extension into `dist/` (manifest, `jsx/`, `.debug` and Windows shortcut helper) |
| `npm run build:uxp` | Build the experimental UXP plug-in into `dist-uxp/` |
| `npm run watch` | Rebuild `dist/` on change (pair it with `npm run link`) |
| `npm test` | Vitest suite |
| `dotnet run --project tests/native -c Release` | Test the Windows foreground and shortcut state logic |
| `npm run check` | Typecheck + tests + build |
| `npm run debug:enable` / `debug:disable` | Toggle CEP `PlayerDebugMode` (macOS / Windows) |
| `npm run link` / `unlink` | Symlink `dist/` into the user CEP extensions folder (`-- --copy`, `-- --dev`) |
| `npm run package` | Sign a `.zxp` with ZXPSignCmd |
| `npm run release:package` | Build `release/`: the Windows installer (needs `makensis`), the CEP zip and the UXP zip |
| `npm run release:manifest` | Write `release/latest.json` (version, notes, URLs, SHA-256) |

---

## Installing in Premiere Pro (debug mode)

Unsigned CEP extensions load only when `PlayerDebugMode` is on.

**1. Enable debug mode.** This writes CSXS 9–13 so it covers Premiere 2019 → 2026.

```bash
npm run debug:enable
```

If you prefer to do it by hand on macOS:

```bash
defaults write com.adobe.CSXS.11 PlayerDebugMode 1
```

```bash
defaults write com.adobe.CSXS.12 PlayerDebugMode 1
```

On Windows (PowerShell / cmd):

```bash
reg add HKCU\Software\Adobe\CSXS.11 /v PlayerDebugMode /t REG_SZ /d 1 /f
```

```bash
reg add HKCU\Software\Adobe\CSXS.12 /v PlayerDebugMode /t REG_SZ /d 1 /f
```

Using the [1-click installer](#install-1-click-windows) on Windows does this for you.

**2. Build and link.**

```bash
npm run build
```

```bash
npm run link
```

This links `dist/` to:

- macOS: `~/Library/Application Support/Adobe/CEP/extensions/PRE-Quick-Apply`
- Windows: `%APPDATA%\Adobe\CEP\extensions\PRE-Quick-Apply` (a junction)

This is the same folder the installer uses, so a dev link and an installed copy replace each other instead of loading twice. The legacy `com.prequickapply.panel` link is removed.

**3. Open Quick Apply.** Restart Premiere Pro, then open **Window ▸ Extensions ▸ PRE Quick Apply**.

**Debugging.** Chrome DevTools are at http://localhost:8088, as configured in `.debug`. ExtendScript errors are also written to Premiere's Events panel.

**Live reload.**

- `npm run watch` + `npm run link`: rebuilds `dist/`; reload the panel to pick up changes.
- `npm run dev` + `npm run link -- --dev`: the panel loads the Vite dev server inside Premiere (HMR) and the real host is used. Re-run the link command after editing `jsx/host.jsx`.

**UXP (experimental).** Run `npm run build:uxp`, then use **UXP Developer Tool ▸ Add Plugin** and pick `dist-uxp/manifest.json`.

**Distributing a ZXP.**

```bash
ZXP_SIGN_CMD=/path/to/ZXPSignCmd ZXP_CERT_PASSWORD=yourpass npm run package
```

The `.zxp` is written to `release/`. A self-signed certificate is created on first run; set `ZXP_CERT` to use your own.

---

## Usage guide

### Quick apply

1. Select clips in the Timeline. If nothing is selected, the clip under the playhead on targeted tracks is used (you can turn this off in Settings).
2. Type a few letters: `g b`, `lc`, `cross`, `ㄷㅈㅂ`.
3. Press `Enter`. Video effects go to the selected video clips and audio effects to the selected audio clips. Transitions go to the clip end by default; `Alt+Enter` places them at the start and `Shift+Enter` on both edges. The duration is set in Settings (24 frames by default).

Star an item (`Ctrl+D`) to pin it to **Favorites**. Recently used items appear under **Recent** and rank higher in results.

**Sync installed effects** (Settings, or the palette command) imports Premiere's own effect lists. This makes third-party plug-ins searchable. It also adds localized names (for example from a Korean UI), so they can be searched with 초성 too. Built-ins that your build does not report get a ⚠ badge; applying them still tries their `matchName`.

### Preset slots

1. Build an effect stack on a clip and select it.
2. Go to **Presets ▸ Capture**. Every non-intrinsic effect and its scalar, boolean and point parameter values are saved.
3. Apply the preset with `Alt+N`, from the slot, or by name from the palette. Double-click a slot name to rename it.

### VFX Difference Checker

1. Select the delivered VFX clip and press **Run Difference Check** (`Alt+D`).
2. Review in the Program Monitor. Everything that is black is untouched. Anything bright was changed (paint-outs, comp edges, grade shifts, re-renders that drifted).
3. Use **High-contrast** (`Alt+H`) to amplify faint residue, **Split / Wipe** to compare side by side, and `Alt+B` to flip between Difference and Normal.
4. Press **Restore / Revert** (`Alt+R`) when you are done.

#### How clips are paired

| Selection | Original | VFX |
|---|---|---|
| A clip above V1 | The clip underneath with the most overlap (≥ 50 %) | The selected clip |
| Two or more clips | The lowest track (earliest) | The top-most |
| Only the original on V1 | The selected clip | The overlapping clip above it, otherwise the footage selected in the **Project panel**. Drop a fresh delivery straight from the bin: select the plate, select the comp in the bin, press `Alt+D`. |
| Nothing | The clip under the playhead on V1 | The top-most overlapping clip above it |
| **Re-run while a check is active** | The tracked original | The tracked VFX clip. Its inspection layer and comparison state are kept. Selecting a *different* pair restores the previous check first. |

Adjustment-layer clips, including the `PQA Inspect` layer, are never treated as an original or a VFX clip.

The high-contrast layer needs one **Adjustment Layer** in the project (**File ▸ New ▸ Adjustment Layer**, once). PRE Quick Apply finds it by name, in any of several UI languages. It never modifies the original item.

---

## Architecture

```mermaid
flowchart LR
  subgraph Panel["Panel UI · React 19 + Tailwind 3 + Framer Motion"]
    P[CommandPalette] --> X[useExecutor]
    V[DiffChecker] --> X
    S[PresetSlots] --> X
    X --> HP[HostProvider]
  end
  HP --> A{createHost}
  A -->|"window.__adobe_cep__"| CEP[cepAdapter<br/>CSInterface.evalScript]
  A -->|"require('premierepro')"| UXP[uxpAdapter<br/>async UXP DOM]
  A -->|browser| M[mockAdapter]
  CEP --> H["jsx/host.jsx<br/>PQA.dispatch(cmd, json)"]
  M --> H
  H --> DOM[(Premiere ExtendScript DOM<br/>+ QE DOM)]
  M -.simulates.-> SIM[(src/mock/premiereDom.ts)]
```

```
PRE-Quick-Apply/
├─ CSXS/manifest.xml          One modeless menu entry and a hidden launcher (CSXS 11, PPRO 22+)
├─ native/windows/           .NET Framework helper for the Premiere foreground shortcut
├─ jsx/host.jsx               ExtendScript host (ES3): apply, presets, difference checker, JSON
├─ uxp/manifest.json, icons/  UXP plug-in manifest (experimental)
├─ .debug                     Remote-debug port 8088
├─ .github/workflows/
│  ├─ ci.yml                  Typecheck · test · build on push / PR
│  └─ release.yml             v* tag → installer + zips + latest.json → GitHub Release
├─ installer/pre-quick-apply.nsi   NSIS script: per-user install, PlayerDebugMode, uninstaller, /S
├─ scripts/
│  ├─ enable-debug.mjs        PlayerDebugMode on/off for macOS + Windows
│  ├─ link-extension.mjs      symlink / copy / HMR-dev install into CEP extensions
│  ├─ package-zxp.mjs         ZXPSignCmd packaging
│  ├─ release.mjs             release/ assets (zip, makensis) + latest.json
│  └─ release-lib.mjs         asset names, manifest, dependency-free zip writer
├─ src/
│  ├─ App.tsx, main.tsx       Shell: tabs, modal palette, panel shortcuts, dev layout
│  ├─ app/                    HostProvider (context + polling), actions (executor, VFX + library hooks), useCatalog
│  ├─ components/
│  │  ├─ update/UpdateBanner.tsx   "vX available · Notes · Update" strip + progress / reload
│  │  ├─ palette/             CommandPalette, ResultRow, Highlight, KindIcon, ShortcutHelp
│  │  ├─ vfx/                 DiffChecker, TrackDiagram
│  │  ├─ presets/ settings/ layout/ ui/   Slots, settings, header/tabs, Button/Segmented/Switch/Kbd/Toaster
│  │  └─ dev/MockPremiere.tsx Browser-only Program Monitor + timeline + project panel
│  ├─ lib/
│  │  ├─ catalog/             Effects, transitions, commands, installed-list merge
│  │  ├─ search/              Fuzzy ranking + Hangul 초성
│  │  ├─ host/                CSInterface wrapper, CEP / UXP / mock adapters, protocol types
│  │  ├─ shortcuts.ts         Defaults, capture, validation and migration
│  │  ├─ store/               Tiny persistent stores (favorites, recents, presets, settings, toasts)
│  │  ├─ update/              SemVer compare, GitHub release parsing, rate-limited check, CEP/Node installer
│  │  └─ blendModes.ts        Blend-mode enum table
│  └─ mock/                   Simulated Premiere DOM + QE DOM, demo project, SVG "footage"
└─ tests/                     Vitest: host.jsx (ES3 + behaviour), search, catalog, stores, CEP bridge, UI
```

### Host protocol

The panel calls `PQA.dispatch("<command>", "<json>")` through `CSInterface.evalScript`. The payload is JSON-encoded twice and escaped into an ES3-safe string literal (`jsxString`). The host replies with `{"ok":true,"data":…}` or `{"ok":false,"error":"…","code":"NO_TARGET"}`, and the panel turns error codes into friendly toasts.

If `PQA` is missing (for example because the ScriptPath failed to load), the adapter loads `jsx/host.jsx` itself with `$.evalFile` before retrying.

| Command | Purpose |
|---|---|
| `ping`, `getContext` | App version, active sequence, selection, playhead, difference-check state |
| `listInstalled` | `qe.project.get{Video,Audio}{Effect,Transition}List()` |
| `apply` | QE `get*ByName(matchName, true)` → fall back to `get*ByName(name)` → `addVideoEffect` / `addAudioEffect` / `addTransition` |
| `capturePreset`, `applyPreset` | Read `components` / `properties` and replay them with `setValue` |
| `diffRun`, `diffBlend`, `diffContrast`, `diffCompare`, `diffRestore`, `diffState` | Difference checker |

### Why the real host runs in the browser

`host.jsx` is plain ES3, so it runs unchanged in V8. `src/mock/premiereDom.ts` models the parts of Premiere it uses:

- `app`, `project`, `Sequence`, `Track`, `TrackItem` (start, end, inPoint, `components`, `remove`, `overwriteClip`)
- `ComponentParam`, `ProjectItem` in/out points
- the QE track list, including `Empty` gap items, plus effect lookup and `addTracks`

The browser dev mode and the test suite both exercise the exact code that ships to Premiere.

---

## Testing

```bash
npm test
```

| Suite | Covers |
|---|---|
| `host-jsx.test.ts` | Parses `host.jsx` with acorn `ecmaVersion: 3` and checks it is ASCII-only and free of ES5+ built-ins. Covers context, apply (localized lookup and name fallback, playhead fallback, audio, transitions, NOT_FOUND), preset capture/replay, and every difference-checker path: alignment, idempotency, Project-panel media, track creation, blend toggle, inspection layer, split/wipe and restore. It also has regression tests for B-1: Run → High-contrast → Re-run keeps the V2 VFX clip, and `PQA Inspect` / adjustment layers are never picked as the VFX clip. |
| `fuzzy.test.ts` | `w s`, `g b`, `l c`, acronyms, typos, aliases, popularity tie-breaks, frecency, highlight ranges, 초성 |
| `catalog.test.ts` | Unique ids and matchNames, coverage, merging of installed lists |
| `stores.test.ts` | Shortcut persistence and migration, sanitising, recents, frecency |
| `cep-bridge.test.ts` | A fake `window.__adobe_cep__` evaluates the exact `PQA.dispatch(...)` script text: escaping, error codes, Windows/macOS key registration |
| `windows-hotkey.test.ts` | Closed-window launch, CEP activation, rebind, disable, restart, cleanup and error reporting |
| `uxp-bridge.test.ts` | V2 selection, localized blend parameter, toggle and restore |
| `update-version.test.ts` | SemVer parsing and precedence, including prerelease ordering |
| `update.test.tsx` | GitHub release parsing, `latest.json` checksums, the 12 h rate limit, dismissal, error and dedupe handling, install phases, plus the banner end to end in mock mode (auto-check, Update → Reload) |
| `update-node.test.ts` | The CEP/Node installer with a fake `https` / `child_process`: redirects, SHA-256 verification, silent `/S` run, exit codes, and the dev-checkout guard |
| `release.test.ts` | Single CEP/UXP panel, release asset names (script ↔ panel), the `latest.json` shape, the zip writer (dotfiles, CRC, reproducible), workflow triggers and step order, and the NSIS script (install dir, PlayerDebugMode for CSXS 9–13, junction-safe replace, uninstaller). It compiles the installer when `makensis` is installed. |
| `palette.test.tsx` | The real `<App/>` with the mock host: type and Enter apply, no stale-result race, arrows, favorites, filters, Esc, palette commands, `Alt+D` / `Alt+R`. Covers Shift+C, capture, conflicts, resets, preset/VFX rebinding, focus and IME. Also checks that Quick Apply mode hides the header and tabs, that rows show the Effects-panel path and Apply badge, and that the shortcut help opens. |

**Premiere smoke test on Windows and macOS** (use a duplicate sequence)

- Restart Premiere and confirm a single menu entry. On Windows CEP test Shift+C without opening the menu first. On macOS assign the command if available. Test from the Timeline and Program Monitor, starting with the window closed and again after applying an effect. Check the title editor, Korean IME and another app for unwanted activation.
- Rebind, reload and reset a shortcut. On Windows CEP verify that the old key stops working, the switch disables the helper and a Premiere restart preserves that setting. Check focus, Enter, Esc, VFX actions and a populated slot.
- In English and localized Premiere, sync effects, apply Gaussian Blur, then run Difference on V2. Check Undo, toggle, wipe, restore, existing Crop and a busy destination. Verify V1 stays intact.
- Check the update banner, dismissal, manual retry and reload on a test installation.

**CI** (`.github/workflows/ci.yml`) runs `npm ci`, `tsc -b`, `npm test`, the native shortcut tests, `npm run build` and `npm run build:uxp` on every push and pull request, and uploads `dist/` as an artifact.

---

## Releasing

Bump `version` in `package.json` if you like; the tag decides the version either way. Then push a tag:

```bash
git tag v1.2.3
```

```bash
git push origin v1.2.3
```

`.github/workflows/release.yml` then:

1. Stamps `1.2.3` into `package.json`, runs `npm ci`, `tsc -b`, `npm test`, `npm run build` and `npm run build:uxp`.
2. Builds `PRE-Quick-Apply_1.2.3_setup.exe` with NSIS (`makensis`, on Linux), plus `PRE-Quick-Apply_1.2.3_cep.zip` (the extension under a `PRE-Quick-Apply/` folder, `.debug` included) and `PRE-Quick-Apply_1.2.3_uxp.zip`.
3. Creates the GitHub release with generated notes. Tags containing `-` (for example `v1.3.0-beta.1`) become prereleases, which the updater ignores.
4. Writes `latest.json` (version, notes, download URLs, sizes, SHA-256) and uploads everything.

You can also run it from **Actions ▸ Release ▸ Run workflow**. That creates a **draft** release by default, so you can test it before publishing.

To build the same files locally:

```bash
npm run build && npm run build:uxp && npm run release:package
```

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| Shift+C does nothing on Windows | Fully restart Premiere, open the extension from the menu, and check **Shortcut Settings**. Confirm the switch is on, the status is **Ready** and the installed CEP folder contains the helper. Test F8 if Shift+C conflicts. |
| The panel isn't listed under Window ▸ Extensions | Run `npm run debug:enable`, restart Premiere, and check that the link exists (`npm run link`). |
| The panel is blank | Run `npm run build` first. Inspect http://localhost:8088 for errors. |
| "ExtendScript error — jsx/host.jsx did not respond" | Reload the panel. Check the Events panel for the ExtendScript error. |
| An effect gets "not available" | Your build may lack the effect, or the UI is localized. Run **Sync installed effects** and search for the localized name. |
| The blend mode shows something other than Difference | Your build's popup enum differs. Set **Settings ▸ Difference blend value** (see the table in `src/lib/blendModes.ts`). |
| "Adjustment Layer needed" | Create one Adjustment Layer in the project once. You can name a specific one in Settings. |
| The panel shows up twice in Window ▸ Extensions | An old copy is still in `…/CEP/extensions/com.prequickapply.panel`. Delete it, or re-run the installer or `npm run link`, which both remove it. |
| "Update check failed · GitHub rate limit reached" | GitHub allows 60 anonymous API calls per hour per IP, shared by everyone behind the same office NAT. Try again later, or download from the Releases page. |
| Update failed with a checksum mismatch | The download was corrupted or altered, so it was discarded. Retry, or use **Download** to get the installer from the release page. |

---

## Known limitations

- **QE DOM is undocumented.** Effect application uses Premiere's QE DOM, which is what every quick-apply tool relies on. Signatures are wrapped defensively, but a future Premiere update could change them.
- **Blend-mode enum.** ExtendScript sets the Opacity ▸ Blend Mode popup by index. PRE Quick Apply assumes separators occupy indices (Difference = 23) and lets you override that in Settings.
- **Native Comparison View is not scriptable** from CEP. Split/Wipe uses Crop on the VFX clip. Restore leaves a newly added Crop with a neutral Right value. Animated parameters are protected.
- **Adjustment layers** can't be created from ExtendScript. The checker reuses one from your project.
- **Undo** in CEP can take multiple steps. **Restore / Revert** handles blend, comparison and inspection. Use Premiere Undo for clip moves, trims, inserted footage or track creation.
- **UXP adapter** covers quick apply and blend switching for one selected V2 clip only. Clip alignment, the inspection layer and split/wipe need the CEP build for now.
- **matchNames** in the catalog are best-effort. Apply tries the language-independent ID first, then the display name. Use **Sync installed effects** for localized names.

## License

MIT — see [LICENSE](LICENSE).

© 2026 cheapbutsimilar
