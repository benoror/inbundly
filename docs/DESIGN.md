# Inbundly design

How Inbundly looks, behaves, and is built. Implementation detail lives in
[AGENTS.md](../AGENTS.md); this file states the conventions it follows.
Related: [PRODUCT.md](PRODUCT.md), [SECURITY.md](SECURITY.md).

## UX principles

- **Native to Gmail.** Bundle rows reuse Gmail's row and cell classes
  (`src/components/BundleRow.js`). Bundle actions select Gmail's checkboxes and
  click Gmail's toolbar, so Gmail's undo toast still works (`src/util/GmailToolbar.js`).
- **Quiet by default, opt-in extras.** Label and sender bundles, starred pop-out,
  snooze and archive buttons are on. Delete, bundling outside the Inbox, label
  coloring, and the archive options are off until turned on (README defaults).
- **Show what is inside.** A closed bundle lists its senders, newest first and bold
  while unread, and shows the newest thread's date.
- **Stable under the user's hands.** The open bundle keeps its position while the
  user works in it, and is remembered across reloads for the browser session.
- **Keyboard first-class.** `j`/`k` step through visible rows, bundle rows
  included, and thread shortcuts act on the bundle under the cursor.
- **Reversible actions.** Delete goes through Gmail's own Delete, to Trash.
  Deleting a custom bundle asks for confirmation and says the emails stay put
  (`dist/options/options.js`).

## Options page conventions

- Eight topic sections with jump links, one row per setting with its explanation
  and a `Default: on/off` chip, rare settings folded under Advanced, and a
  "Find a setting" box (`dist/options/options.html`).
- **Autosave per key.** No Save button. Each control writes only its own key, so
  untouched options keep following their default when a later version changes it.
- Changes apply live: open Gmail tabs react through `chrome.storage.onChanged`.

## Architecture

Inbundly is a pure client-side extension. No background script or service worker.

| Part | Role |
|---|---|
| `src/content.js` | Entry point, bundled by webpack to `dist/content.js`; injected into Gmail at `document_start`, top frame only |
| `src/handlers/` | `MutationObserver` watchers for navigation, rerenders, stars, theme; keyboard navigation |
| `src/bundling/` | Grouping: `Bundler`, `SelectiveBundling`, `BundleToggler`, `DateGrouper`, `InbundlyStyler` |
| `src/containers/` | In-memory state (`BundledMail`, `Bundle`) and persisted `CustomBundles` |
| `src/components/` | Injected UI: bundle rows, dividers, toggles, action buttons, "Bundle selected" |
| `src/util/` | `Constants.js` (Gmail selectors, Inbundly classes), DOM helpers, `Options.js` (keys, defaults) |
| `dist/options/`, `dist/popup/` | Options page and popup, plain JS committed by hand, outside the webpack bundle |

- **Gmail DOM boundary.** Gmail ships no stable API. All Gmail selectors live in
  `src/util/Constants.js`; markup changes are the usual cause of breakage. The e2e
  fixture (`e2e/fixture/inbox.js`) mirrors that contract; update both together.
- **Views and sections.** `util/MessagePageUtils.js` decides which views bundle
  (`supportsBundling`). `DomUtils.getSectionMessageLists()` returns one list per
  visible inbox section; every section is bundled in a loop.
- **Scheduling.** Rerender signals coalesce into one bundle pass per animation
  frame, before paint (`scheduleGmailRerender`). No layout-aware reads
  (`innerText`, `offset*`, `getBoundingClientRect`) while building rows.
  `npm run perf` measures the cost.

## Storage model

| Store | Holds | Scope |
|---|---|---|
| `chrome.storage.sync` | Every Options setting and custom bundles (`{ v: 1, bundles }`) | Browser profile, synced by the browser account |
| `sessionStorage` | Last user-opened bundle (`util/OpenBundleStore.js`) | Per tab, dies with the browser session |

- Option keys and defaults are centralized in `src/util/Options.js`. The options
  page duplicates them as `OPTION_FIELDS`; `test/OptionsPage.test.js` asserts the
  defaults match.
- Bundle keys are namespaced so kinds never collide: sender `0x1D`, custom
  `0x1E`, combined-label `0x1F`.
- The manifest pins `key` (and the Firefox gecko id) so unpacked installs share
  one extension ID, `cpggdbckpaoikhddngoeepdedfkleiab`, and sync reaches the user's
  other computers.

## Build and test

```bash
npm install
npm run build      # src/content.js -> dist/content.js
npm test           # Jest, jsdom (test/*.test.js)
npm run test:e2e   # Playwright, built extension + Gmail-shaped fixture
npm run package    # store zips -> packages/
npm run perf       # main-thread cost per Gmail DOM change
```

- [TESTING.md](../TESTING.md) is the feature by scenario matrix. New features add
  rows; unit and e2e tests follow those rows.
- CI runs unit tests plus build, and the e2e suite, on every push and PR
  (`.github/workflows/ci.yml`). Live Gmail checks stay manual (TESTING.md).

## Simplicity and compatibility

- No runtime dependencies; `package.json` lists devDependencies only.
- Reuse over duplication: one fixture for every list view, one toolbar driver for
  archive, snooze, delete, and mark read.
- **Breaking changes are MAJOR:** dropping or renaming an option or storage key,
  or removing a feature ([AGENTS.md](../AGENTS.md#releasing)).
- Never change the manifest `key`: it changes the extension ID and makes every
  stored option and custom bundle unreachable. `test/ExtensionId.test.js` guards it.
