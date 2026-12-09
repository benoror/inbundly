# Changelog

All notable changes to this fork of inboxy are documented here.

This is the [benoror](https://github.com/benoror/inbundly) fork of the (unmaintained)
[teresa-ou/inboxy](https://github.com/teresa-ou/inboxy). It tracks its own release line,
independent of upstream's versioning. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [4.6.0] - 2026-12-09

### Added
- **"More on older pages" hint.** When Gmail's toolbar counter says the list
  goes on ("1–50 of 2,345", or "of many") and a bundle holds the page's
  oldest row, its collapsed row shows a subtle "more on older pages" chip
  on the right, just before the date. Read in the same
  bundle pass from the page itself: no fetch, no Gmail API, no count. Single
  list views only (TESTING.md 7.5).
- **Perf harness.** `npm run perf` (`perf/bench.js`) loads the built
  extension into Chromium, replays Gmail's DOM churn (repaint, hover toolbar,
  row classes, bundle toggles, rows streaming in) on the e2e fixture and
  reports Chrome's own main-thread counters per operation. `--dist none` is
  the no-extension control. See `perf/README.md`.
- **Microsoft Edge Add-ons packaging.** `npm run package:edge` (or
  `just package-edge`) builds `packages/inbundly-<version>-edge.zip`, the
  Chrome build without `key`, `update_url`, or Firefox settings.
  `STORE_LISTING.md` gains the Edge Partner Center copy (permission
  rationale, single purpose, no remote code, data use, certification notes)
  and `store-assets/edge/logo-300.png`; the Chrome screenshots and tiles are
  reused. The Edge listing link is a TODO until the listing is live; Edge
  users install from the Chrome Web Store meanwhile.
- **e2e in Edge.** `INBUNDLY_E2E_CHANNEL=msedge npm run test:e2e` runs the
  Playwright suite in an installed Microsoft Edge.

### Changed
- **Snappier list.** A bundle pass no longer forces a page layout per bundle
  (sender names were read with layout-aware `innerText`); Gmail's rerender
  signals are coalesced to one pass per frame (both list observers used to
  run a pass each, and streamed rows one pass per chunk); churn inside a
  row's cells (Gmail's hover toolbar) no longer runs a pass; a pass that
  redraws nothing skips reopening the open bundle (and its layout read);
  each row's labels and star are read once per pass; repeated markup is
  cloned instead of re-parsed; and the list's click-outside listener is
  attached once instead of once more per redraw. Numbers in
  `perf/README.md`.

### Removed
- **The newest sender next to the date on a collapsed bundle row.** It
  repeated the first name of the senders peek on the left; the older-pages
  chip takes that spot.
- **The `declarativeContent` permission and the background service worker.**
  Its only job was a show-page-action rule, which does nothing in Manifest V3
  (the toolbar action is always enabled), so behavior is unchanged. The
  extension now asks only for `storage` plus Gmail host access, and the
  Firefox package no longer needs a `background.scripts` fallback. The e2e
  harness, marketing renderer, and verify skill reach `chrome.storage`
  through an extension page instead of the worker.

### Changed
- `scripts/package.mjs` zips with a built-in Node writer when the `zip` CLI
  isn't installed.
- The store screenshots (S1 to S4), the site screenshots and the README and
  site copy show the date-only closed row.

### Fixed
- **No bundling attempt in message popout windows.** A popped-out message has
  no `#` in its URL (its thread id is an encoded query param), so it was taken
  for the Inbox and bundling retried against a message list that never appears.
  Popouts are now never a list view. Based on
  [semeon/inboxy-nuevo](https://github.com/semeon/inboxy-nuevo); thanks
  @semeon.
- **Collapsed bundle rows match Gmail's row height.** A long label name now
  truncates with an ellipsis instead of wrapping, and the `height: unset`
  override that let a collapsed bundle grow taller than a thread row (and
  ignore Gmail's density setting) is gone. Based on
  [semeon/inboxy-nuevo](https://github.com/semeon/inboxy-nuevo).

## [4.5.0] - 2026-10-21

### Added
- **Starred threads step out of their bundle, right away** (#68, #69). With
  "Show starred on their own rows" on (the default, Options → Starred
  threads), starring a thread inside a bundle moves it onto its own row at
  once, and unstarring puts it back; an open bundle stays open. Before, a star
  only took effect after a reload. Every star type counts, superstars ("Red
  star", "Orange bang", and the rest) included, and a bundle whose threads are
  all starred no longer forms at all: they show as plain rows.
- **Keyboard navigation that knows about bundles** (#46). `j` / `k` (and the
  arrow keys once focus is in the list) step through the rows you see: plain
  threads, bundle rows, and the open bundle's threads, in display order. A
  collapsed bundle is one stop instead of a detour through its hidden threads.
  On a bundle row, `Enter` / `o` opens it, `x` selects all of it, `e` / `b` / `#`
  run archive-all / snooze / delete-all (when that button is shown and enabled),
  and `Escape` from inside collapses it. Opening a bundle, by key or by click,
  puts Gmail's cursor on its first thread, so `e` archives the thread you are
  looking at instead of whatever Gmail's cursor was left on.
- **Bundles outside the Inbox** (#43, upstream inboxy#32 and inboxy#113). A new
  switch under Options → Bundling ("Bundle other Gmail pages too", off by
  default) bundles search results, label views, Snoozed, Starred, Important,
  and All Mail the way the Inbox is bundled, with the same open/close, bundle
  actions, remembered open bundle, and keyboard navigation. Gmail's own chips
  (the Inbox chip a search result shows, Sent, Draft) are never bundles, and
  the label or sender a view is already filtered by is not bundled again there:
  a label view of Work, or the Work bundle's own "View all", groups its threads
  by their other labels or by sender instead of folding into one Work row.
  "View all" links stay inside the view you are in. Conversations, Sent,
  Drafts, Spam, Trash, and the pinned (starred in inbox) page are left alone.
- **Who and when, on the closed bundle row** (#56, upstream inboxy#4 and
  inboxy#6). Next to the date at the right of a collapsed bundle, the row now
  names the sender of its newest thread, so a bundle reads like a Gmail thread
  row (sender, then date) without opening it. Both go bold while that thread is
  unread. Hover the sender for the address and the date for Gmail's full-date
  tooltip. The senders peek beside the title is unchanged: everyone inside,
  most recent first.
- **Archive-all and date sweep switches** (#40 and #48, upstream inboxy#25,
  inboxy#56, inboxy#66, inboxy#74, inboxy#81, and PR inboxy#84). Three
  switches, all off by default so archive-all keeps doing what it did:
  **Archive buttons skip starred** (Options → Starred threads) leaves starred
  threads in your inbox, the way Inbox's sweep left pins alone, including a
  starred thread you had checked by hand; and under Options → Bundle buttons,
  "When Inbundly archives", **Mark as read too** marks threads as read as they
  are archived, through Gmail's own Mark as read, so a label shown only with
  unread mail goes quiet once its bundle is done, and **Remove stars too**
  takes the stars off so done threads leave Starred too (greyed out while
  skip starred is on, since the two would fight). They apply to Inbundly's archive-all
  icon on a bundle row (and its `e` shortcut) and to the check-all sweep on a
  date heading, take effect on the next click without a reload, and leave
  Gmail's own archive untouched.
- **Find a setting** (#57). A search box at the top of the Options page
  narrows it to the settings whose name, explanation, section, or subsection
  matches what you type; sections with nothing left fold away, a fold that
  holds a match opens, Escape clears, and `/` jumps to the box.

### Changed
- **Options page laid out by topic** (#57, upstream inboxy#72). The Options
  tab is eight named sections, Bundling, What becomes a bundle, Inbox layout,
  Starred threads, Bundle buttons, Colors, Custom bundles, and Sync & backup,
  each a card with a one-line lead, and jump links at the top. Every setting is one
  row: its name and a short explanation on the left, the switch on the right,
  and the default it ships with underneath; a setting you changed is marked.
  The bulk buttons (archive-all, snooze, delete-all) and the archive switches
  share the Bundle buttons section; the two starred settings sit together
  under Starred threads; sender bundles and combine labels are under What
  becomes a bundle. Priority rules and Catppuccin matching fold under an
  Advanced disclosure inside their section, open whenever one of them is
  changed. Every title and explanation was rewritten in plain words (#68), and
  "starred" is used everywhere you act on a star. The Saved status is a small pill that
  stays in view, and hover-only help icons became visible text. Narrow
  windows put the navigation on top. No option key or default changed;
  nothing to migrate. The layout patterns take a cue from settings pages such
  as Simplify's; the look and copy are Inbundly's own.
- **Keyboard cursor ring only when you use the keyboard** (#68). Plain rows
  get the same focus ring as bundle rows while you move with `j` / `k`, and it
  goes away on the next mouse click.
- **Debug logging is off** (#68). Release builds no longer write Inbundly's
  debug messages to the browser console.
- **New store and site visuals** (#70). Five new screenshots with captions,
  rendered from the real extension on a stand-in inbox with invented mail
  (no real inbox in public anymore), a before/after hero for the site, the
  README, and link previews, and new promo tiles. Store images now live in
  `store-assets/` (`chrome/`, `firefox/`, `brand/`, `clips/`); the site keeps
  `docs/assets/`. The Date headings description in Options now names the
  headings Inbundly actually shows (Today, Yesterday, This month).

### Fixed
- Gmail's archive shortcut (and `x`, `#`, `b`, `Enter`) acting on a thread you
  could not see while a bundle was open (inboxy#50, #77, #82).
- **Archive-all doing nothing when a thread was already checked** (#68). With
  a bundle thread checked by hand first, archive-all (and snooze or
  delete-all) waited for a toolbar change Gmail never makes, so the rows
  stayed selected and nothing was archived. It now clicks the toolbar that is
  already showing and gives up after 3 seconds instead of hanging.
- **Starred threads in real Gmail** (#69). Inbundly read the star from how
  Gmail first drew the row, so a star clicked in the list was missed until a
  refresh, a bundle of superstarred threads stayed bundled, and Archive
  buttons skip starred archived superstarred threads anyway. The star is now
  read from its live state everywhere: bundling, the live pop-out, and the
  archive switches.

## [4.4.0] - 2026-09-10

### Added
- **Delete/trash a whole bundle.** Bundle rows gain a delete-all button next to
  archive-all and snooze: it selects the bundle's threads and clicks Gmail's own
  Delete, so the conversations move to Trash and Gmail's undo toast still
  applies. Off by default under Options → Features (more destructive than
  archive; no Inbundly-side confirm, and no delete path that bypasses Gmail).

## [4.3.0] - 2026-09-10

### Added
- **The open bundle is remembered.** Reload the tab, refresh, click the Inbox tab, or
  change pages — the bundle you had open reopens (per page and tab, for the browser
  session). Turn off under Options → Features ("Remember the open bundle").
- **Snooze a whole bundle.** Bundle rows gain a snooze button next to archive-all: it
  selects the bundle's threads and opens Gmail's own snooze menu, so the time you pick
  applies to the whole bundle. Turn off under Options → Features.
- **Sender bundles.** Unlabeled messages that share a sender now bundle together — by
  domain (`acme.com`), or by the exact address on personal-mail domains like gmail.com.
  Labels, priority rules, and custom bundles always win, and a sender bundle only forms
  from 2+ threads. The bundle's "View all" searches `from:`. Turn off under Options →
  Bundle setup ("Sender bundles").

- **Testing infrastructure.** A codified feature testing matrix (`TESTING.md`),
  a Playwright e2e suite that runs the built extension against a Gmail-shaped
  fixture page (`e2e/`, `npm run test:e2e`), and GitHub Actions CI running the
  unit and e2e suites on every push and PR.

### Changed
- **Options save automatically.** The Save button is gone: every setting is stored the
  moment you change it (the bundle/priority lists shortly after you stop typing), with a
  "Saved" flash as confirmation. Each change writes only its own setting, so options you
  never touched now follow new defaults in future versions — the old Save button froze
  every option at its then-current value, which is why some long-time users never saw the
  archive-all button appear.

## [4.2.0] - 2026-09-09

### Added
- **Per-bundle select-all checkbox** ([#27](https://github.com/benoror/inbundly/issues/27)).
  Each bundle row now has a checkbox — drawn by Gmail's own material styles, dimmed until
  hover like Gmail's — that selects or deselects every message in the bundle. Gmail's own
  toolbar actions — Archive, Delete, Mark as read, Move — then apply to the selection. It
  shows Gmail's indeterminate icon when only part of the bundle is selected.

### Changed
- **The archive-all button is now on by default** ([#27](https://github.com/benoror/inbundly/issues/27)).
  It was hidden behind Options → Features, so few users found it. Turn it off there if you
  prefer plain bundle rows. A stored preference is unaffected.

### Fixed
- **Bundling no longer disappears after a slow inbox load.** When Gmail painted a partial
  page and streamed the remaining rows in afterwards, those rows stayed unbundled until the
  master switch was toggled off and on. Inbundly now detects the late rows and rebundles
  the list automatically.

## [4.1.0] - 2026-08-22

### Added
- **Master bundling on/off switch.** Pause bundling without disabling the extension.
  A synced `bundlingEnabled` setting is surfaced three ways — a switch in Gmail's search
  bar (next to the pinned-messages toggle), a switch on the Options page, and a toggle in
  the toolbar popup — all reflecting each other and syncing across devices. When off,
  Inbundly goes dormant: the inbox is a plain Gmail list and injected controls (pinned
  toggle, "Bundle selected") are hidden.

### Changed
- **The open bundle stays put while you work in it.** Archiving/deleting/snoozing a thread
  in an open bundle no longer reorders the bundle — it holds its position until you collapse
  it. It also stays open when only one thread is left, regardless of the "skip single-item
  bundles" setting, so it no longer vanishes mid-workflow.

### Fixed
- **Selected thread no longer shifts left inside an open bundle.** Checking/selecting a
  bundled message kept its indent instead of snapping to the edge.
- **No crash in message popout windows.** Theme detection no longer throws when there is
  no navigation sidepane (e.g. a popped-out message), which had taken down the content
  script.

## [4.0.2] - 2026-08-12

### Changed
- Store title / extension **name** simplified to `Inbundly` (cleaner listing + vanity
  URL slug). The "Inbox Bundles for Gmail" descriptor now lives in the store
  summary/description, which stores also index.

[4.1.0]: https://github.com/benoror/inbundly/releases/tag/v4.1.0
[4.0.2]: https://github.com/benoror/inbundly/releases/tag/v4.0.2

## [4.0.1] - 2026-08-11

### Added
- **Options → About:** a GitHub Sponsors link and a `support@inbundly.com` contact.

[4.0.1]: https://github.com/benoror/inbundly/releases/tag/v4.0.1

## [4.0.0] - 2026-08-10

**Rebrand: inboxy → Inbundly.** Same bundling engine (all v3.x features intact), new
identity — plus a public site and store-ready packaging. Remains a GPL-3.0 fork of
`teresa-ou/inboxy` with upstream attribution retained (see `NOTICE.md`).

### Added
- New **Inbundly** brand: logo/wordmark, a theme-flipping extension icon set (dark tile on
  light toolbars, light tile on dark, via `theme_icons`), and a Catppuccin-modernized palette.
- Redesigned **options** and **popup** pages with light + dark theming, self-contained
  (no remote web fonts), and a branded favicon on the options tab.
- **Marketing site** under `docs/` (GitHub Pages, `inbundly.com`): landing page + a
  **Privacy Policy** page (required for Chrome Web Store).
- `NOTICE.md` documenting modifications and dates per GPL-3.0 §5a; contributor copyright
  `Copyright (C) 2026 Ben Orozco` added alongside the retained `Copyright (C) 2020 Teresa Ou`.

### Changed
- Extension **name** → `Inbundly – Inbox Bundles for Gmail`; `homepage_url` → `inbundly.com`.
- Internal CSS/JS identifiers renamed `inboxy`→`inbundly` in lockstep (root `html.inbundly`
  class, `--inbundly-*` custom properties, `InbundlyClasses`, `InbundlyStyler`,
  `data-inbundly-section`).
- `package.json`: `name` → `inbundly`, `license` → `GPL-3.0-only`, real `description`.

### Note
- **Breaking for external userstyles:** any Stylus/userstyle targeting the old `.inboxy`
  root class or `--inboxy-*` variables must switch to `.inbundly` / `--inbundly-*`.
- Saved data is preserved — the `customBundles` storage key is unchanged.

[4.0.0]: https://github.com/benoror/inbundly/releases/tag/v4.0.0

## [3.2.0] - 2026-08-10

### Added
- **Bundling across all Gmail inbox types.** inboxy previously only bundled the
  Default inbox; the sectioned inbox types — **Important first**, **Unread
  first**, **Starred first**, **Priority Inbox**, and **Multiple Inboxes** —
  render several stacked message lists at once, and only one of them got
  bundled. Every visible section is now discovered and bundled independently:
  bundle state, toggling, the open-bundle highlight, and the message observers
  are all scoped per section, so the same label can bundle separately in two
  sections without colliding. In these multi-section views inboxy no longer adds
  its own date-row dividers — Gmail's section headings already group the list, so
  the dividers only apply to the single-list Default inbox (and still honor the
  "Group messages by date" option there).

[3.2.0]: https://github.com/benoror/inbundly/releases/tag/v3.2.0

## [3.1.2] - 2026-08-09

### Fixed
- **Bundling ignored labels when Gmail left chip `title` empty.** Newer Gmail
  builds leave `.at[title]` blank on message-list label chips, so
  `getLabelStrings` returned empty strings and priority rules never matched.
  Label names are now resolved from `aria-label`, nested `title`, or `.av` text
  as fallbacks (same path used for bundle coloring and hiding Inbox chips).

[3.1.2]: https://github.com/benoror/inbundly/releases/tag/v3.1.2

## [3.1.1] - 2026-08-09

### Fixed
- **Stored options could lose a race on first paint.** The first bundle pass
  sometimes ran before `chrome.storage.sync.get` finished, so defaults like
  `keepStarredUnbundled: true` stuck even after the Options toggle was saved off.
  Bootstrapping now waits for options and custom bundles before `tryStart()`.

[3.1.1]: https://github.com/benoror/inbundly/releases/tag/v3.1.1

## [3.1.0] - 2026-08-09

### Added
- **Keep starred messages outside bundles** — new Options → Bundle setup toggle
  (`keepStarredUnbundled`, on by default). Matches the previous Inbox-style pinning
  behavior; turn it off to leave starred messages in their bundles. Live sync applies
  the change, and star-click scroll compensation only runs when the option is enabled.

### Changed
- **Options page reorganization.** Settings are grouped into Bundle setup, Appearance,
  Features, Advanced, Custom bundles, and Sync & backup, with denser controls moved
  under Advanced.

[3.1.0]: https://github.com/benoror/inbundly/releases/tag/v3.1.0

## [3.0.0] - 2026-08-08

### Fixed
- **Settings never synced between computers.** `dist/manifest.json` had no `key`, so
  each unpacked install got an extension ID derived from the folder it was loaded from.
  `chrome.storage.sync` is partitioned per extension ID, so two laptops running the same
  build kept two separate, never-syncing copies of the options. The manifest now pins a
  `key` (extension ID `cpggdbckpaoikhddngoeepdedfkleiab`) plus a Firefox
  `browser_specific_settings.gecko.id`.

### Added
- **Options → Sync & backup** — shows the extension ID this install is using (it must
  match across computers for sync to work) and exports/imports all settings and custom
  bundles as a JSON file, for moving them when sync is unavailable.
- Jest coverage for the options page itself (`test/OptionsPage.test.js` runs the real
  `dist/options/options.js` against the real markup in jsdom) and for the pinned
  extension ID (`test/ExtensionId.test.js`).

### ⚠️ Breaking
- The pinned `key` **changes the extension ID**, so Chrome treats this as a new
  extension: options and custom bundles saved under the previous per-machine ID are not
  carried over. Before updating, export your settings (Options → Sync & backup, or just
  copy the Priority/label lists), then re-save or import once on the new build. This is
  the one-time cost of getting sync to work across devices from here on.

[3.0.0]: https://github.com/benoror/inbundly/releases/tag/v3.0.0

## [2.1.1] - 2026-08-08

### Changed
- **All options sync live across devices.** Settings were already stored in
  `chrome.storage.sync` (and Firefox Sync via the same API); Gmail tabs and the
  options page now apply remote changes immediately — bundling rules, colors,
  feature toggles, and custom bundles — instead of only picking them up after a
  reload. Defaults/key groups live in `src/util/Options.js`.

### Fixed
- **Inbox sometimes left unbundled after navigation.** `tryBundling` used to throw
  after ~5s if Gmail's message list wasn't painted yet, which also skipped starting
  the navigation observers — so returning to Inbox never recovered without a full
  refresh. Observers now start as soon as Gmail's main UI exists, the fatal throw
  is gone, and bundling soft-retries when the list appears late
  (`src/content.js`, `src/util/CoalescedRetry.js`).

[2.1.1]: https://github.com/benoror/inbundly/releases/tag/v2.1.1

## [2.1.0] - 2026-07-27

### Added
- **Custom bundles** — select any messages in Gmail and click the floating
  "Bundle selected" button to group them on the fly, with no Gmail label required.
  Custom bundles override label-based grouping, are kept even when they hold a single
  message, stick across reloads, and sync to your other signed-in Chrome browsers.
  Selecting messages already in a bundle turns the button into "Remove from bundle".
  Manage (rename/delete) them under Options → Custom bundles.
  - Keyed by Gmail's stable `data-legacy-thread-id` and persisted in
    `chrome.storage.sync` (`containers/CustomBundles.js`); the bundle key is the user's
    name prefixed with `0x1E` so it flows through the label-keyed pipeline without
    colliding with a real label or a combined-label (`0x1F`) key.

[2.1.0]: https://github.com/benoror/inbundly/releases/tag/v2.1.0

## [2.0.0] - 2026-07-27

First feature release of the fork. Forked from upstream v1.6.5 and brings Gmail bundling
closer to the original Google Inbox experience, plus the tooling and tests to maintain it.

### Added
- **Label-color bundles** — tint each bundle to match its Gmail label color, in one of
  two styles: a subtle, theme-aware background fill, or an accent bar + text only. The
  color runs the full height of open bundles.
- **Opt-in Stylus / Catppuccin color-matching** — snap bundle colors to a detected
  Catppuccin palette (`src/util/ThemePalette.js`).
- **Combine labels** — optionally bundle by the whole *set* of a thread's labels, so
  threads labeled `A + B` form their own bundle distinct from just `A`. Combined-bundle
  titles are compacted by factoring shared parent labels (`src/util/LabelSet.js`).
- **Priority bundles** — force chosen labels (or label sets) to always bundle together
  regardless of a thread's other labels. Join with `+` to require several; add a trailing
  `/*` to include a label's whole sub-label subtree; first matching rule wins.
- **`/*` subtree wildcard in the include/exclude label list** — the same multi-level,
  parent-inclusive wildcard now works in the "Only bundle…/Bundle all except…" list,
  reusing `matchLabelPattern`.
- **Skip single-item bundles** option (on by default) — labels with a single thread show
  as regular messages.
- Options to **hide the pinned-messages toggle** and the **bundle archive-all button**.
- `npm run watch` webpack script, a `CLAUDE.md` project guide, and new Jest suites
  (`ThemePalette`, `LabelSet`, `SelectiveBundling`, `DomUtils`, `DateDivider`).

### Changed
- combine-labels and bundle-colors are enabled by default.
- Tightened vertical spacing of expanded bundles.
- Fork-aware README and Options → Help / Get-started copy.
- `package.json` and `dist/manifest.json` now share a single version (2.0.0), starting
  this fork's own release line.
- Jest ignores `.claude/` worktrees so nested worktrees don't pollute test runs.

### Fixed
- Crash when a message row has no date cell.
- Raw NUL byte in the combined-label separator.

[2.0.0]: https://github.com/benoror/inbundly/releases/tag/v2.0.0
