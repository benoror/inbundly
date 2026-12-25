# AGENTS.md

Guidance for coding agents when working in this repository.

## Working agreements

- **Commit atomic changes eagerly.** If a change is small, isolated, semantic, and
  atomic, `git commit` it right away with a meaningful message. If in doubt, ask first.
- **Keep documentation current.** Whenever a change makes it relevant, update the
  README, this file, and any other docs or agentic files so they stay accurate.

## What this is

**Inbundly** is a Manifest V3 browser extension (Chrome, Edge, Firefox) that recreates Google
Inbox-style bundles in Gmail. It's a fork of
[teresa-ou/inboxy](https://github.com/teresa-ou/inboxy) — the upstream project is no
longer actively maintained. Licensed GPL-3.0. Site: [inbundly.com](https://inbundly.com).

**Stores:** store links and listing status live only in [README.md](README.md#install)
(single source of truth; don't repeat them here). IDs: Chrome Web Store item
`pbfjicjmcpogjlbpljebhhgkgfhbdcga` (the pinned dev-unpacked ID stays
`cpggdbckpaoikhddngoeepdedfkleiab`); Firefox add-on `inbundly@benoror.github.io`.

The extension runs as a content script injected into `mail.google.com`, observing
Gmail's DOM and restructuring the message list into collapsible bundles by label.

Product principles, design conventions, and the threat model: [docs/PRODUCT.md](docs/PRODUCT.md), [docs/DESIGN.md](docs/DESIGN.md), [docs/SECURITY.md](docs/SECURITY.md).

## Layout

- `src/` — all editable JavaScript source (ES modules). Entry point: `src/content.js`.
  - `bundling/` — core logic that groups messages into bundles and toggles them
    (`Bundler`, `BundleToggler`, `DateGrouper`, `SelectiveBundling`, `InbundlyStyler`).
 - `handlers/` — `MutationObserver`-based watchers that react to Gmail navigation,
 rerenders, starring, and theme changes, plus `KeyboardNavHandler` (j/k and
 thread shortcuts over the bundled list).
  - `components/` — DOM builders for injected UI (bundle rows, dividers, toggles, the
    bulk-archive button, the floating "Bundle selected" custom-bundle control).
  - `containers/` — in-memory models of the bundled mail state (`BundledMail`,
    `Bundle`, and `CustomBundles` — the persisted, thread-id-keyed custom bundles).
  - `util/` — `Constants.js` (Gmail DOM selectors + Inbundly CSS classes), DOM helpers,
 `GmailToolbar` (drive Gmail's toolbar on a selection), `GmailCursor` (read/move
 Gmail's keyboard cursor through row focus).
- `dist/` — the loadable unpacked extension. Contains committed static assets
  (`manifest.json`, `style.css`, `popup/`, `options/`, `icons/`,
  `assets/`) plus the webpack-built `content.js`.
- `test/` — Jest tests.

## Build & develop

Webpack bundles **only** `src/content.js` → `dist/content.js`. Everything else in
`dist/` is committed by hand.

```bash
npm install       # one-time: install build deps
npm run build     # one-off build → dist/content.js
npm run watch     # rebuild automatically on save (use this while iterating)
npm test          # Jest unit tests
npm run perf      # perf harness: main-thread cost per Gmail DOM change
                  # (run `npm run build` first; see perf/README.md)
npm run test:e2e  # Playwright e2e tests (run `npm run build` first;
                  # one-time: npx playwright install chromium)
```

**Testing.** `TESTING.md` is the codified feature × scenario matrix — new
features add rows there, and unit/e2e tests spin off those rows. The e2e suite
(`e2e/`) loads the built extension into Chromium and serves a Gmail-shaped
fixture page at mail.google.com via route interception; the fixture
(`e2e/fixture/inbox.js`) mirrors the selector contract in
`src/util/Constants.js` — when Gmail markup changes, update both together.
One fixture serves every list view: `openView(context, hash)` opens it at
`#search/...`, `#label/...`, `#snoozed`, and the hash decides the view.
CI (`.github/workflows/ci.yml`) runs unit + build and the e2e suite on every
push/PR.

**Proving a change works.** `.cursor/skills/verify-inbundly/SKILL.md` is the
project verification skill: `scripts/verify.sh launch`, `doctor`, `drive
<feature>`, `cleanup`. It reuses the e2e harness to walk one mapped feature
(`features/*.md`) as a user and leaves proof under
`.cursor/skills/verify-inbundly/evidence/<RUN_ID>/` (gitignored). Live Gmail
QA stays manual per `TESTING.md`.

`dist/content.js` is gitignored (build artifact) — do not commit it.

### Loading in Chrome

1. `chrome://extensions` → enable **Developer mode**.
2. **Load unpacked** → select the `dist/` folder.
3. Open `mail.google.com`.

After a rebuild: click **reload ↻** on the Inbundly card in `chrome://extensions`, then
refresh Gmail. Microsoft Edge works the same way at `edge://extensions`.

The extension has no background script or service worker (only the `storage`
permission). Test harnesses read and write `chrome.storage.sync` through an extension
page instead (`extensionPage` in `e2e/helpers/gmail.js`).

### Extension identity (do not change casually)

`dist/manifest.json` pins a `key` (and Firefox `browser_specific_settings.gecko.id`) so
every install resolves to the same extension ID — `cpggdbckpaoikhddngoeepdedfkleiab` —
regardless of the path `dist/` is loaded from. This is what makes `chrome.storage.sync`
reach a user's other computers; without it Chrome derives the ID from the folder path and
each machine silently gets its own settings bucket.

Changing or removing `key` changes the extension ID, which Chrome treats as a **different
extension**: every stored option and custom bundle becomes unreachable. Treat it as a
breaking change, and rely on Options → **Sync & backup** (JSON export/import) to carry
settings across such a move. Only the public key is committed; the matching private key
isn't kept, since unpacked loading doesn't need it (packing a `.crx` would).
`test/ExtensionId.test.js` asserts the key still resolves to that ID, so the change has
to be deliberate.

Note that branded Chrome 137+ removed `--load-extension`, so the extension can't be
side-loaded from the command line for automated checks — use **Load unpacked** on
`chrome://extensions`, or Chrome for Testing / Chromium. `test/OptionsPage.test.js` covers
the options page in jsdom instead, which is why it exists: nothing else executes
`dist/options/options.js`.

## Releasing

This fork runs its **own release line**, independent of upstream teresa-ou/inboxy — we do
**not** propose changes upstream. PRs, tags, and releases all live on `benoror/inbundly`.

Conventions:

- **Semantic versioning** per [semver.org](https://semver.org/spec/v2.0.0.html), tags
  prefixed `v` (e.g. `v2.0.0`). `package.json` and `dist/manifest.json` share one version
  — always bump them together (`test/VersionSync.test.js` enforces it). Choose the bump from what the release contains, not by
  habit: **MAJOR** for backwards-incompatible changes (e.g. dropping/renaming an option or
  storage key, removing a feature), **MINOR** for backwards-compatible new functionality
  (a new feature or option), **PATCH** for backwards-compatible bug fixes only. When a
  release mixes categories, take the highest that applies. If unsure whether a change is
  breaking, ask before tagging.
- The **manifest version is what ships** and Chrome requires plain dotted integers
  (1–4 groups, each 0–65535); **no** pre-release suffixes like `-beta` there. Tags/release
  names may be richer, but keep the numeric core in sync with the manifest.
- Every release gets a `CHANGELOG.md` entry ([Keep a Changelog](https://keepachangelog.com/)
  format: Added / Changed / Fixed).

Flow for landing a feature branch and cutting a release:

1. **PR into the fork.** Open the PR against `benoror/inbundly`'s `master` explicitly —
   `gh` defaults to the upstream parent, so always pass `--repo benoror/inbundly`:
   ```bash
   gh pr create --repo benoror/inbundly --base master --head <feature-branch>
   ```
   Prefer a **merge commit** (`gh pr merge <n> --repo benoror/inbundly --merge`) to preserve
   the branch's atomic-commit history.
2. **Release commit on `master`** (after merge): bump the version in both
   `dist/manifest.json` and `package.json`, add the `CHANGELOG.md` section, commit as
   `Release vX.Y.Z`.
3. **Tag & push:** `git tag -a vX.Y.Z -m "Inbundly vX.Y.Z (benoror fork)" && git push origin vX.Y.Z`.
4. **GitHub Release:** `gh release create vX.Y.Z --repo benoror/inbundly --latest --notes-file <notes>`
   (notes = that version's changelog section).
5. **Store packages (attach to every release):** `npm run package` builds
   `packages/inbundly-<version>-{chrome,firefox,edge}.zip` (via `scripts/package.mjs`), then
   `gh release upload vX.Y.Z --repo benoror/inbundly packages/inbundly-<version>-*.zip`.

   The packager transforms `dist/manifest.json` per store — the committed manifest keeps
   `key` (unpacked-dev ID pinning), but **Chrome Web Store rejects `key`** (it assigns the
   ID). Edge Add-ons gets the same manifest as Chrome; Firefox keeps
   `browser_specific_settings.gecko`. Never upload a raw `dist/` zip: the stores that
   assign their own ID reject `key`. `packages/` and `*.zip` are gitignored.

> Running `npm test` from inside a `.claude/worktrees/…` path reports "0 tests": `master`'s
> Jest config ignores `/.claude/`, which matches the worktree's own path. Run tests from the
> main checkout, or override: `npx jest --testPathIgnorePatterns=/node_modules/`.

## Notes

- `src/util/Debug.js` has a `DEBUG` flag that logs `inbundly-debug:` messages to the console.
- **Bootstrapping.** `content.js` waits for stored options / custom bundles
  (`optionsReady` / `ready` promises on `Bundler`, `SelectiveBundling`,
  `StarHandler`, `DateGrouper`, `CustomBundles`) before the first
  `tryStart()`, then starts navigation observers as soon as Gmail's
  `role="main"` exists and attempts to bundle. Bundling must not race ahead of
  `chrome.storage.sync.get` — otherwise defaults (e.g. `keepStarredUnbundled:
  true`) stick for the life of the painted list. If the message list isn't
  painted yet (common when navigating back to Inbox), `bundleOrRetry`
  soft-retries via `util/CoalescedRetry.js` instead of throwing. Do not
  reintroduce a fatal timeout that skips `startObservers()` — that leaves the
  tab permanently unbundled.
- Gmail ships no stable API; the extension depends on DOM selectors in
  `src/util/Constants.js`. Gmail markup changes are the usual cause of breakage.
  Label chips are `.ar.as .at`; `DomUtils.getLabelName` must not assume
  `.at[title]` is populated — newer Gmail often leaves it empty and puts the
  name on a descendant, `aria-label`, or `.av` text.
- **Sections (inbox types).** Every visible tab panel (`.ae4`, i.e.
  `role="tabpanel"`) is one inbox "section". The **Default** inbox type shows a
  single visible panel; the sectioned types — **Important/Unread/Starred first**,
  **Priority Inbox**, **Multiple Inboxes** — show several visible panels at once,
  each with its own message list, heading, and paging. `DomUtils.getSectionMessageLists()`
  is the single source of truth: it returns one `.Cp` list per visible panel (the
  last `.Cp` that actually holds a `.F tbody`, since Default renders a placeholder
  `.Cp` first). Never re-introduce "pick the one message list" logic (the old
  `.item(1)` / `.item(length-1)` picks) — bundle every section in a loop.
  `Bundler` stamps each section's `tbody` with `data-inbundly-section`
  (`SECTION_ATTR`); `BundledMail` keys bundles by page → tab → **section** →
  label (the same label can bundle independently in two sections), and the open
  bundle is a `{ sectionId, label }` ref, not a bare label. `BundleToggler`
  scopes the open-bundle highlight (`.bundle-area`) to the toggled bundle's
  section via `bundleRow.closest('.F tbody')`. In multi-section views Inbundly
  suppresses its own `date-row` dividers — Gmail's section headings are the
  de-facto grouping — so date dividers only render in the single-list Default
  inbox (and still honor `groupMessagesByDate` there). `DateGrouper` is unrelated:
  it only runs on the standalone starred **search** page, which is a single list.
- **Views (which pages bundle).** `util/MessagePageUtils.js` parses the URL
  hash into a list view (`parseView`: kind, argument, page, `key`). The Inbox
  always bundles; search results (`#search/<q>`, `#section_query/<q>`), label
  and category views, Snoozed, Starred, Important, and All Mail bundle only
  when the `bundleOtherViews` option is on (default off, a bundling key; the
  module holds the flag via `applyOptions`, read by `content.js` with the
  master switch before the first pass). Conversations, Sent, Drafts, Spam,
  Trash, settings, and the pinned page (`isStarredPage`, still `DateGrouper`'s)
  never bundle. `supportsBundling(url)` is the one gate every handler asks;
  `isInboxView` is for Inbox-only UI (the pinned toggle). `BundledMail` and
  `OpenBundleStore` key state by view `key` ahead of page and tab, so two
  searches never share bundles. Two rules make other views sane:
  `LabelSet.isSystemLabel` drops Gmail's built-in chips (Inbox, Sent, Draft,
  ...) that only show outside the Inbox, and `getViewFilters` names the label
  (`#label/X`, `label:` terms) and sender (`from:`) the view is already
  filtered by so `SelectiveBundling` does not bundle by them again (else a
  bundle's "View all" search would fold into one row). `BundleRow`'s "View all"
  takes its scope from `getViewSearchScope` (`label:Inbox`, the search's own
  query, `in:snoozed`, ...). The same Gmail list markup is assumed in every
  view; `TESTING.md` 13.10 is the live canary.
- **Options storage.** Every Options-page setting and custom bundles live in
 `chrome.storage.sync` (Firefox Sync via the same API). Key names and defaults
 are centralized in `src/util/Options.js` (`OPTION_DEFAULTS`,
 `BUNDLING_OPTION_KEYS`, `UI_OPTION_KEYS`, `ARCHIVE_OPTION_KEYS`; the three
 groups partition the keys, and `test/Options.test.js` checks that). The options page (`dist/options/`)
 is plain JS outside the webpack bundle, so it duplicates the keys as the
 `OPTION_FIELDS` map (key → form controls, default, reader, writer; built
 with `switchField` / `listField`; `OPTION_KEYS` and the page's own
 `OPTION_DEFAULTS` derive from it). Keep it in sync with `OPTION_DEFAULTS`
 in `src/util/Options.js` when adding an option: `test/OptionsPage.test.js`
 asserts the two default maps are equal, and the map wires auto-save, the
 restore path, the `Default: on/off` chips, the `differs` mark, and gates
 the live-reload listener and JSON import.
 The page **auto-saves per key** (no Save button): each control writes only
 its own key on change (list textareas debounce), so an untouched option
 keeps following its default when a later version changes that default.
- **Options page layout.** The Options tab is eight `section.option-category`
 blocks with ids (`bundling`, `labels`, `inbox-layout`, `pinned-messages`,
 `bundle-actions`, `appearance`, `custom-bundles`, `sync-backup`), each with
 an `.option-lead`, and one `.option-row` per switch (`.option-text` with a
 `label.option-title[for=id]`, `.option-detail`, and the chip; `label.switch`
 on the right; the `label.switch:has(#id) .slider` handle the e2e and
 verify-inbundly walks click is unchanged). Radios and textareas sit in
 `.option-block`s; `h3` subsections in `.option-group`s; less common settings
 in `details.option-advanced` folds that open on load when a setting inside
 differs from its default. New setting: add the row to its section (or a new
 section plus a `.section-nav` link), the `OPTION_FIELDS` entry, and the
 `OPTION_DEFAULTS` entry in `src/util/Options.js`; the chip, mark, search,
 and restore come for free. The hash routes tabs (`tabForHash`): empty is
 Options, `help` / `get-started` the tabs, any element id its containing tab
 (so Get started links to `#bundle-actions` land on Options and scroll
 there). `#options-search` filters `.option-row, .option-block` by visible
 text plus the section `h2` and the group's `h3` / summary title.
- Cross-device sync additionally depends on the pinned extension ID; see
  **Extension identity** above.
- **Live sync.** `content.js` listens to `chrome.storage.onChanged` for the
  sync area. UI-only keys (`showPinnedToggle`, `showBundleArchive`,
  `showBundleSnooze`, `showBundleDelete`) toggle CSS
  classes on `<html>`; bundling keys call `applyOptions` on `SelectiveBundling`,
  `Bundler`, `StarHandler`, `DateGrouper`, and `MessagePageUtils`
  (`bundleOtherViews`), then refresh Gmail so the list rebundles. The refresh
  also runs when the current page bundled *before* the change and no longer
  does (option turned off on a search), so Gmail repaints the plain list. `keepStarredUnbundled` (default `true`) is a bundling key: when on,
  starred messages stay outside bundles (Inbox-style pinning); when off,
  `StarHandler` skips scroll compensation because starring no longer changes
  layout. Gmail flips a star in place (no list repaint), so each pass stamps
  rows with `data-inbundly-pinned` (`PINNED_STAMP_ATTR`), `MessageSelectHandler`
  reports star class flips, and `Bundler._hasStaleStarLayout` lets the next
  pass redraw a still-bundled section whose stars changed (TESTING.md 6.2).
  Custom-bundle membership uses the same listener via
  `CustomBundles.applyStoredValue`. The options page also re-reads the form
  when sync values change remotely.
- **Master switch.** `bundlingEnabled` (default `true`) is a bundling key that
  gates the whole pipeline. When false, `content.js` short-circuits
  `bundleOrRetry` (like the `supportsBundling` gate), adds the
  `bundling-disabled` class on `<html>` to hide injected controls (pinned
  toggle, "Bundle selected"), and relies on `refreshInbox()` to leave a plain
  Gmail list. The first bundle pass waits on the stored value
  (`bundlingEnabledReady`) so a disabled inbox isn't briefly bundled. It's
  written from three places that all sync: `components/BundlingToggle.js` (a
  switch in Gmail's search bar next to the pinned toggle), the Options page, and
  the toolbar popup (`dist/popup/`).
- **Keyboard navigation.** `handlers/KeyboardNavHandler.js` owns list
 navigation while bundling applies (capture-phase `keydown` on `window`,
 trusted keys only, attached with the observers). Gmail's own `j`/`k` walk
 its DOM-ordered thread list, which includes threads hidden in collapsed
 bundles and knows nothing about bundle rows; the handler instead steps
 through the visible rows in flex `order` (plain rows, bundle rows, the open
 bundle's threads) and swallows the key so Gmail can't. Moving the cursor
 goes through `util/GmailCursor.js`: Gmail's cursor row carries `btb`
 (`GmailClasses.CURSOR`) and follows DOM focus (its list is an ARIA grid), so
 `focusRow()` on a message row moves Gmail's cursor too, and Gmail's own
 `e`/`x`/`Enter` then act on it. Bundle rows get inbundly's own ring
 (`InbundlyClasses.CURSOR`, `inbundly-cursor`) and Gmail's lingering mark is
 cleared; because Gmail's internal cursor is still elsewhere, thread
 shortcuts on a bundle row are intercepted: `Enter`/`o` toggle, `x`
 select-all, `e`/`y`/`b`/`#` run the row's archive/snooze/delete buttons
 (only when shown and enabled), the rest are swallowed. `Escape` inside the
 open bundle collapses it. `BundleToggler.toggleBundle` focuses the first
 revealed thread on a user open (the #46 archive-in-bundle fix) and
 `closeAllBundles(true)` (user closes only) moves a cursor sitting on a
 hidden-again thread to the bundle row; render-path closes pass `false` and
 never touch focus. When Gmail's mark does not follow focus and nothing is
 checked, `e`/`#`/`b`/`x`/`Enter` on a visible row fall back to Gmail's
 toolbar/checkbox/row click for that row (`GmailToolbar`). The focus-follows
 model is an observation, not an API: TESTING.md 12.9 is its live canary,
 and the e2e fixture emulates it (`cursorFollowsFocus`).
- **Open-bundle stability.** The currently-open bundle holds its on-screen
  position while the user acts on its threads: `BundleToggler` captures its flex
  `order` on open (`BundledMail.freezeOrder`) and `Bundler` re-pins it on each
  reopen pass until collapse. The open bundle is also exempt from small-bundle
  pruning (`Bundler._pruneSmallBundles`), so it stays open at one message
  regardless of `skipSingleItemBundles`.
- **Pass scheduling and cost.** Gmail's rerender signals (`MessageListWatcher`,
  `MessageListObserver`) go through `scheduleGmailRerender` in `content.js`:
  one bundle pass per animation frame, before paint, however many mutation
  batches land. `MessageListWatcher` ignores childList churn inside a row's
  cells (Gmail's hover toolbar) except the star cell
  (`touchesListStructure`). A pass that redraws no section and finds the open
  bundle still drawn open returns before the reopen (no layout read). Inside a
  pass, read each row's labels/star through `Bundler._labelsFor` /
  `_keepUnbundledFor` (cached per pass), never read layout-aware properties
  (`innerText`, `offset*`, `getBoundingClientRect`) while building rows, and
  attach listeners to long-lived nodes (the `.Cp` list container) once.
  `npm run perf` (`perf/README.md`) measures it; rerun it before/after any
  change to the pass or the observers.
- **"More on older pages" hint.** In single-list views, when the visible
  toolbar counter (`Selectors.PAGER_COUNTER`, `MessagePageUtils.hasOlderPages`)
  says the list continues and the page's last row sits in a bundle,
  `BundleRow.markMayContinue` adds `.may-continue` and a
  `.bundle-may-continue` chip to that bundle's date cell, before the date
  (hidden while open and in `.Zs`). No count on purpose: an
  exact one needs a fetch or the Gmail API, which inbundly does not do.
- **Bundles across date dividers.** inbundly's own dividers (Today / This
  month / ...) are placed by each row's newest thread, so a bundle sits under
  its newest thread's divider and holds its older threads (TESTING.md 7.6).
  Gmail's sectioned inbox types are separate tables, each bundled on its own
  (7.7); rows can't move between them, since Gmail needs its rows in place.
- **Remembered open bundle.** `util/OpenBundleStore.js` keeps the last
  user-opened bundle in `sessionStorage` (the one non-sync store: per tab,
  survives reloads, dies with the browser session), keyed by page + tab.
  Written only on user intent — `BundleToggler.toggleBundle` and the two
  click-to-close paths in `Bundler` — never from render paths, so
  `closeAllBundles()` on a rerender must NOT clear it. When a bundle pass has
  no in-memory open bundle, `Bundler._restoreRememberedBundle` reopens the
  stored one (gated by the `rememberOpenBundle` option, default on).
- **Bundle snooze.** `components/BundleSnoozeButton.js` drives Gmail's own
  toolbar snooze via `util/GmailToolbar.js` (shared with `BulkArchiveButton`):
  select the bundle's rows with Gmail's real checkboxes, wait for the toolbar,
  click — Gmail's snooze menu opens for the selection.
  `Selectors.TOOLBAR_SNOOZE_BUTTON` matches by `data-tooltip`/`aria-label`
  ("Snooze" — English-only), since the button has no stable `act` code.
  `InbundlyStyler` disables snooze together with archive when a message
  outside the bundle is selected. UI key: `showBundleSnooze` (default on).
- **Bundle delete/trash-all.** `components/BundleDeleteButton.js` drives
  Gmail's own toolbar Delete via the same `util/GmailToolbar.js` path:
  select the bundle's rows, wait for the toolbar, click. Gmail moves the
  threads to Trash (undo toast included). `Selectors.TOOLBAR_DELETE_BUTTON`
  matches `act="10"` (stable, like archive's `act="7"`) with English
  tooltip / `aria-label` fallbacks. `InbundlyStyler` disables delete with
  the other bulk actions when a message outside the bundle is selected.
  UI key: `showBundleDelete` (default **off** — more destructive than
  archive; no Inbundly-side confirm).
- **Archive switches (#40, #48).** `util/ArchiveAction.js` is the one path
 for inbundly's own archive controls: the bundle row's archive-all icon (and
 its `e` / `y` shortcut, which clicks that icon) and the date-divider sweep
 both call `ArchiveAction.archive(messages)`. Three `ARCHIVE_OPTION_KEYS`,
 all default **off**, shape it: `skipStarredOnArchive` leaves starred
 (pinned) threads unselected (and deselects one the user checked by hand);
 `markReadOnArchive` clicks Gmail's toolbar "Mark as read"
 (`Selectors.TOOLBAR_MARK_READ_BUTTON`, tooltip / aria-label, English-only
 like snooze) on the selection before Archive, via `GmailToolbar`'s
 `precededBy` step, which looks the button up only once the toolbar is
 revealed and clicks the freshest Archive button a task later;
 `unstarOnArchive` clicks the star (`Selectors.STARRED`) off each thread
 being archived before the toolbar click (a plain `.click()`, no mousedown,
 so `StarHandler`'s scroll anchoring stays out of it). The switches are
 read at click time: `content.js` awaits `ArchiveAction.loadOptions()` before
 the first bundle pass and applies `onChanged` values with no refresh and no
 `<html>` class. A section of only starred threads with skip on is a
 silent no-op. `GmailToolbar.triggerToolbarAction` never relies on a toolbar
 mutation alone: Gmail writes nothing while a selection grows on an already
 revealed toolbar (TESTING.md 15.10), so it also checks right after selecting
 and on a light poll, times out after 3 s, and lets a newer action supersede a
 waiting one. Gmail's own archive paths (row hover icon, toolbar on a
 manual selection, `e` on a thread, the keyboard single-row fallback) are
 deliberately untouched. The e2e fixture emulates the envelope button (it
 reads "Mark as read" only while the selection holds an unread row) and
 star clicks; TESTING.md section 15.
- **Sender bundles.** When `senderBundling` is on (default), a message with no
  labels falls back to a bundle keyed by its most recent sender
  (`DomUtils.getLatestSenderEmail`): the domain, or the full address on
  freemail domains (`util/SenderBundleKey.js`, prefix `0x1D`). Labeled
  messages never sender-bundle, and a sender bundle needs 2+ threads —
  `_pruneSmallBundles` always prunes one-message sender bundles, whatever
  `skipSingleItemBundles` says. Sender bundle rows are uncolored (no label
  chip) and "View all" searches `from:`.
- **Collapsed-row glance.** The closed bundle row's date cell (`BundleRow`
  `_createGlanceCell`) shows the newest thread's date (`.bundle-date`),
  `unread` when that thread is unread; `util/MessageGlance.js` reads it from
  the bundle's first row (Gmail's list order is newest first) with
  `textContent`, so it is unit-testable under jsdom (`innerText` is not
  implemented there). The cell no longer repeats the newest sender: it is
  already the first name in `.bundle-senders`. The date cell also holds the
  "more on older pages" chip, so both inherit the open-row hiding and
  label-color rules. Built with DOM APIs, since the text is Gmail's.
- **Custom bundles** (ad-hoc groupings with no Gmail label) are keyed by Gmail's
  stable `data-legacy-thread-id` (read via `DomUtils.getThreadId`) and persisted
  in `chrome.storage.sync` by `containers/CustomBundles.js`. Their bundle key is
  the user's name prefixed with `0x1E` (`util/CustomBundleKey.js`) so it flows
  through the label-keyed pipeline without colliding with a real label or a
  combined-label (`0x1F`) key. `SelectiveBundling` checks custom membership first
  (custom wins over priority rules and labels). `options/` reads/writes the same
  storage key directly for management.
- Versioning, tags, and releases are covered under **Releasing** above.
