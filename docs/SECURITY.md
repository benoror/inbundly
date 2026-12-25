# Inbundly security

Threat model for Inbundly. The public privacy policy is [privacy.html](privacy.html);
this file is the engineering view behind it.
Related: [PRODUCT.md](PRODUCT.md), [DESIGN.md](DESIGN.md).

## What Inbundly is

Inbundly is a **pure client-side browser extension**. It has no backend, accounts,
authentication, webhooks, tenants, or API, and no background script or service
worker ([AGENTS.md](../AGENTS.md)). It runs a content script in Gmail and
rearranges the message list Gmail already rendered.

## Assets

- Mail metadata visible in Gmail's list (senders, subjects, labels, dates). Read
  locally, never sent anywhere.
- Stored settings and custom bundles (bundle names plus Gmail thread ids).
- The integrity of the shipped extension and its extension ID.

## Trust boundaries

| Boundary | Trusted side | Untrusted side |
|---|---|---|
| Gmail page DOM | Inbundly code | Email content and Gmail markup rendered into the list |
| `chrome.storage.sync` | Values Inbundly wrote | Values synced from other devices, imported JSON |
| JSON import file | Options page | Any file the user picks |
| npm and CI | Lockfile-pinned devDependencies | Upstream packages, workflow actions |
| Stores | Reviewed package | Store dashboards and review |

## Permissions and hosts

- `permissions`: `["storage"]` only (`dist/manifest.json`).
- Content script matches `*://mail.google.com/mail/*`, `all_frames: false`. No
  separate `host_permissions` entry.
- `web_accessible_resources`: `assets/*.svg`, only for `https://mail.google.com/*`.
- Firefox declares `data_collection_permissions.required: ["none"]`.

## Untrusted content and XSS

- Gmail renders email content written by anyone who can send mail. Inbundly reads
  label names, sender names, dates, and thread ids from the list DOM.
- Text taken from Gmail's list (labels, senders, dates) is placed into
  Inbundly's own UI, and custom bundle names shown on the Options page are set
  with `textContent` (`dist/options/options.js`).
- No `eval`, `new Function`, or remote scripts. No `fetch`, `XMLHttpRequest`,
  `sendBeacon`, or `postMessage` in `src/` or the extension pages.

## Storage, sync, and import/export

- `chrome.storage.sync` holds options and custom bundles. If browser sync is on,
  the browser syncs it through the user's browser account; Inbundly keeps no copy
  elsewhere ([privacy.html](privacy.html)).
- `sessionStorage` holds only the remembered open bundle, per tab.
- Export downloads `inbundly-settings-<date>.json` with all of
  `chrome.storage.sync`: settings, custom bundle names, and thread ids. Treat it
  like any personal file.
- Import keeps only recognized option keys and custom bundles whose thread ids are
  strings (`pickImportableSettings`). Option values are not type-checked, so an
  edited file can store an unexpected value type for a known key. Import writes
  immediately, with no confirmation step.

## Network, telemetry, secrets

- The extension makes no network requests of its own and has no analytics,
  cookies, or trackers ([privacy.html](privacy.html)).
- No secrets in the repo. The manifest `key` is a public key; the matching
  private key is not kept ([AGENTS.md](../AGENTS.md)).
- inbundly.com uses Cloudflare Web Analytics; the extension does not.

## Supply chain, CI, publishing

- No third-party runtime dependencies. Build and test tools (webpack, Babel, Jest,
  Playwright, sharp, opentype.js) are devDependencies pinned by
  `package-lock.json`, installed with `npm ci` in CI.
- CI (`.github/workflows/ci.yml`) runs unit tests, build, and e2e on pushes to
  `master` and on pull requests.
- Store packages come from `npm run package` (`scripts/package.mjs`), never a raw
  `dist/` zip: stores that assign their own ID reject `key`.
- Store submissions are manual ([STORE_LISTING.md](../STORE_LISTING.md)).

## Reporting a vulnerability

Report privately by email to [support@inbundly.com](mailto:support@inbundly.com)
rather than in a public issue.

## Requires human confirmation

These need the maintainer's explicit go-ahead before they land or ship:

- Adding or changing manifest permissions, content script matches, or
  web-accessible resources.
- Changing or removing the manifest `key` or Firefox gecko id (changes the
  extension ID; stored settings become unreachable).
- Breaking storage changes: renaming or dropping option or storage keys, or
  changing the custom bundles schema.
- Adding any network request, telemetry, remote code, or runtime dependency.
- Opening a PR, pushing a branch, or merging on the public repository.
- Tagging a release, creating a GitHub Release, or uploading release assets.
- Uploading or submitting a package to any extension store.
