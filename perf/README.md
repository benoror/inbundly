# Perf harness

`perf/bench.js` loads a built extension into Chromium through the same
harness as the e2e suite, serves the Gmail-shaped fixture
(`e2e/fixture/inbox.js`) with N generated threads (8 labels, some combined,
some unlabeled, a few starred, dates spread over 90 days, a fixed seed), and
replays the DOM churn Gmail produces. Cost comes from Chrome's own counters
(CDP `Performance.getMetrics`), which include the content script's isolated
world, so the extension carries no instrumentation.

```bash
npm run build
node perf/bench.js                      # dist/, 50 rows, 5 runs
node perf/bench.js --rows 100 --runs 7
node perf/bench.js --dist none          # control: same churn, no extension
node perf/bench.js --dist /tmp/old-dist # an older build, for before/after
node perf/bench.js --pager              # with Gmail's "1–N of 2,000" counter
node perf/bench.js --only refresh,stream
```

Each scenario runs on fresh pages; the report is the median over runs of the
per-operation average.

| Scenario | What Gmail does | Ops |
|----------|-----------------|-----|
| `refresh` | Repaints the list (Refresh): one full bundle pass | 10 |
| `hoverClosed` | Inserts/removes its hover toolbar inside a row, bundles closed | 200 |
| `hoverOpen` | The same with a bundle open | 200 |
| `rowClass` | Flips a class on a row (hover highlight) | 200 |
| `toggle` | The user opens/closes a bundle | 20 |
| `stream` | Streams 40 more rows into the bundled list, 5 per task (slow first paint) | 1 |

Metrics: `ScriptDuration` (JS, ms), `LayoutCount` / `LayoutDuration`,
`RecalcStyleDuration`, `TaskDuration` (all main-thread work, ms), and for
`stream` the number of full redraws (bundle rows drawn / bundles).

The fixture rows are lighter than live Gmail rows and the page around them is
tiny, so absolute numbers are a floor. In real Gmail a forced layout covers the
whole app, so the layout counts matter more than the milliseconds here.

## Results (perf-and-section-join, 2026-11-21)

Box: headless Chromium (Playwright 1243), median of 7 runs. "Before" is
master at 91772e0, "after" is this branch. "No ext" is `--dist none`: the
fixture's own cost (it renders without inbundly's CSS, so its layout numbers
are not comparable; use it for script time).

### 50 rows

| Scenario | Metric | No ext | Before | After |
|----------|--------|-------:|-------:|------:|
| refresh | script ms | 2.69 | 7.49 | 5.14 |
| refresh | layouts | 1 | 13 | 1 |
| refresh | task ms | 8.63 | 17.99 | 8.67 |
| hoverClosed | script ms | 0.081 | 0.512 | 0.112 |
| hoverOpen | script ms | 0.080 | 0.722 | 0.115 |
| hoverOpen | task ms | 0.80 | 1.12 | 0.46 |
| rowClass | script ms | 0.019 | 0.054 | 0.054 |
| toggle | layouts | - | 1.1 | 1.1 |
| stream | script ms | 1.89 | 57.8 | 13.7 |
| stream | layouts | 2 | 101 | 3 |
| stream | task ms | 11.2 | 150.1 | 24.3 |
| stream | redraws | - | 8 | 3 |

### 100 rows

| Scenario | Metric | No ext | Before | After |
|----------|--------|-------:|-------:|------:|
| refresh | script ms | 5.36 | 13.17 | 9.38 |
| refresh | layouts | 1 | 13 | 1 |
| refresh | task ms | 17.2 | 33.6 | 15.1 |
| hoverClosed | script ms | 0.078 | 0.756 | 0.111 |
| hoverOpen | script ms | 0.080 | 1.039 | 0.116 |
| stream | script ms | 2.01 | 81.5 | 15.8 |
| stream | layouts | 3 | 103 | 2 |
| stream | task ms | 14.9 | 231.3 | 25.3 |
| stream | redraws | - | 7.5 | 1.9 |

What the numbers say:

- **refresh, layouts 13 → 1.** Before, every bundle row forced a synchronous
  style + layout of the page: `BundleRow` read sender names with
  `innerText`, which is layout-aware, right after appending the previous
  row. 50 rows make ~12 bundles, hence 12 forced layouts plus the frame's own.
  After, the only layout is the frame's. Inbundly's script share per repaint
  drops from ~4.8 ms to ~2.5 ms (50 rows) and ~7.8 to ~4.0 ms (100 rows):
  each row's labels and star are read once per pass instead of 2-3 times,
  and repeated markup (button spans, empty cells) is cloned instead of
  re-parsed. The repaint now costs about what Gmail's own does.
- **hover, script ~0.43-0.96 ms → ~0.03 ms per event over the no-extension
  control.** Every hover-toolbar insert/remove used to run a full no-op pass
  (re-query the section, scan every row and its star) and, with a bundle
  open, reopen it and re-measure it with `offsetTop` (a forced layout).
  `MessageListWatcher` now ignores childList churn inside a row's cells
  (except the star cell), and a no-op pass skips the reopen when the open
  bundle is still drawn open. What's left is the observers' filters.
- **stream, 8 redraws → 3 (≈2 at 100 rows); 101 layouts → 3; 150 → 24 ms.**
  Rows streamed into an already bundled table each triggered an immediate
  full redraw, and both list observers fired a pass for the same change.
  Passes are now coalesced to one per animation frame (before paint, so the
  unbundled list is never drawn). Fewer redraws, each without forced layouts.
- **rowClass and toggle unchanged.** Row class flips were already cheap
  (`MessageSelectHandler` bails early). Opening a bundle needs one layout
  read to size the open-bundle area; reordering its reads and writes did not
  change the count, so that change was dropped.
- **The "more on older pages" hint costs nothing measurable.** With
  `--pager`, refresh script time was 5.23 / 5.06 ms without the hint and
  5.11 / 5.18 ms with it (two rounds, 9 runs each), with no added layouts.
  It is one `querySelectorAll` for the toolbar counter, read only when a
  section is redrawn.

Not measured here: the click-outside listener that `Bundler` added to the
list container on every redraw (one more closure per Gmail repaint for the
life of the tab). Now attached once per container; covered by a unit test,
not a benchmark.
