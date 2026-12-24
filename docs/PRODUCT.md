# Inbundly product

What Inbundly is, who it is for, and what it deliberately does not do. Feature
detail lives in [README.md](../README.md#features); this is the short version for
decisions. Related: [DESIGN.md](DESIGN.md), [SECURITY.md](SECURITY.md).

## Identity

- A Manifest V3 browser extension that brings Google Inbox-style **bundles** to
  Gmail: it groups the message list into tidy, collapsible bundles, right inside
  Gmail (`dist/manifest.json`, [README.md](../README.md)).
- A maintained, rebranded fork of [teresa-ou/inboxy](https://github.com/teresa-ou/inboxy)
  with its own release line ([NOTICE.md](../NOTICE.md)). GPL-3.0.
- Free and open source. No accounts, no servers ([privacy policy](privacy.html)).

## Target users

- People who liked Inbox bundles and want that grouping back in Gmail.
- People who organize mail with Gmail labels and want one row per label instead
  of one row per thread.
- Users of Chrome, Brave, Microsoft Edge, and Firefox ([README.md](../README.md#install)).

## Core capabilities

- **Label bundles.** Threads sharing a label collapse into one bundle row.
- **Sender bundles.** Unlabeled mail from the same sender groups by domain, or by
  exact address on personal-mail domains. On by default.
- **Combined-label and priority bundles.** Bundle by the whole label set, or force
  chosen labels and subtrees (`School/*`) into one bundle by rule.
- **Custom bundles.** Select messages, click "Bundle selected", name the group. No
  Gmail label needed.
- **Starred threads step out** of their bundle, Inbox-style pinning. On by default.
- **Bundle actions.** Select all, archive all, snooze, delete (delete off by
  default), each driving Gmail's own toolbar on the selection.
- **Archive options.** Skip starred, mark read, unstar when archiving. Off by default.
- **Date headings** with their own archive button; **keyboard navigation** that
  knows about bundles (`j`/`k`, `Enter`, `x`, `e`, `b`, `#`, `Escape`).
- **Other views.** Search results, label views, Snoozed, Starred, Important, and
  All Mail can bundle too. Off by default.
- **Appearance.** Light and dark themes, optional label-color tinting, optional
  Stylus/Catppuccin palette matching.
- **Options page** by topic, with search and autosave. Settings and custom bundles
  sync across browsers signed into the same browser account (`chrome.storage.sync`),
  with JSON export/import under Sync & backup.

## Goals

- Make a busy Gmail inbox scannable: fewer rows, grouped by what the mail is about.
- Stay native to Gmail: its rows, checkboxes, toolbar, snooze menu, undo, themes.
- Keep the user in control: extras are Options switches with a stated default.
- Keep mail on the device: only rearrange what Gmail already rendered.
- Stay small, with no runtime dependencies (see [DESIGN.md](DESIGN.md)).

## Non-goals

- **No Gmail API, no fetching mail.** The "more on older pages" hint shows no
  count because an exact count would need a fetch or the Gmail API, which Inbundly
  does not do ([CLAUDE.md](../CLAUDE.md)).
- **No backend, accounts, analytics, or ads** in the extension ([privacy.html](privacy.html)).
- **No changes to Gmail's own archive paths** (row hover icon, toolbar on a manual
  selection, `e` on a thread) ([CLAUDE.md](../CLAUDE.md)).
- **Some views never bundle:** conversations, Sent, Drafts, Spam, Trash, settings.
- **No upstream contributions.** PRs, tags, and releases live on `benoror/inbundly`.
- **No cross-store sync.** Installs from different stores have different extension
  IDs, so their settings do not sync ([README.md](../README.md#syncing-settings-between-computers)).
- Safari is not listed as supported anywhere in the repo.

Open [GitHub issues](https://github.com/benoror/inbundly/issues) are requests, not
commitments.

## Supported surfaces

| Surface | Status |
|---|---|
| Gmail web (`*://mail.google.com/mail/*`) | The only page the content script runs on |
| Chrome / Brave | Chrome Web Store |
| Microsoft Edge | Microsoft Edge Add-ons |
| Firefox | Firefox Add-ons (add-on id `inbundly@benoror.github.io`) |
| From source | Build and load `dist/` unpacked |

Store links are kept in [README.md](../README.md#install), the single source of truth.

## Release and store reality

- Version 4.6.0 is current (`package.json` and `dist/manifest.json` must match;
  `test/VersionSync.test.js` enforces it).
- Semantic versioning, `v`-prefixed tags, a `CHANGELOG.md` entry per release
  ([CLAUDE.md](../CLAUDE.md#releasing)).
- `npm run package` builds one zip per store. Chrome and Edge zips drop the
  manifest `key`, which the Chrome Web Store rejects; Firefox keeps the gecko id.
- Store uploads and submissions are done by hand in each store's dashboard
  ([STORE_LISTING.md](../STORE_LISTING.md)).
