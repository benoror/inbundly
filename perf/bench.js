// Inbundly: Google Inbox-style bundles for Gmail (a fork of inboxy).
// Copyright (C) 2026  Ben Orozco

// Perf harness: loads a built extension into Chromium (same harness as the
// e2e suite), serves a Gmail-shaped inbox of N threads, and replays the DOM
// churn Gmail produces. Main-thread cost is read from Chrome's own counters
// (CDP Performance.getMetrics), which include the content script's isolated
// world, so no instrumentation is added to the extension.
//
//   npm run build && node perf/bench.js [--dist dist] [--rows 50] [--runs 5]
//
// Scenarios (each reports a per-operation average over `runs` fresh pages):
//   refresh      Gmail repaints the list (Refresh): one full bundle pass.
//   hoverClosed  Gmail inserts/removes a node inside a row (its hover
//                toolbar), all bundles collapsed. 200 ops, one per task.
//   hoverOpen    The same with a bundle open.
//   rowClass     Gmail flips a class on a row (hover highlight). 200 ops.
//   toggle       Open and close a bundle (user clicks). 20 ops.
//   stream       Gmail streams 40 more rows into an already bundled list,
//                5 per task (slow first paint). Reports bundle redraws too.
//
// The fixture rows are lighter than live Gmail rows (fewer nodes per row),
// so absolute numbers are a floor; compare before/after on the same box.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('@playwright/test');
const { inboxPage, threadRow } = require('../e2e/fixture/inbox');

const args = process.argv.slice(2);
const arg = (name, def) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : def;
};
// --dist none runs the same churn with no extension: the fixture's own cost,
// to subtract from the other runs.
const DIST_ARG = arg('dist', path.join(__dirname, '..', 'dist'));
const NO_EXTENSION = DIST_ARG === 'none';
const DIST = NO_EXTENSION ? 'none' : path.resolve(DIST_ARG);
const ROWS = parseInt(arg('rows', '50'), 10);
const RUNS = parseInt(arg('runs', '5'), 10);
const ONLY = arg('only', null);
// --pager renders Gmail's "1–N of 2,000" counter, so the list continues and
// the "more on older pages" hint is computed in every pass.
const PAGER = args.includes('--pager');
const OPS = 200;

const LABELS = ['Work', 'Receipts', 'Travel', 'Newsletters', 'Family', 'Finance',
    'Social', 'Promos'];

// Deterministic pseudo-random so before/after see the same inbox.
function rng(seed) {
    let s = seed;
    return () => {
        s = (s * 1103515245 + 12345) & 0x7fffffff;
        return s / 0x7fffffff;
    };
}

function threads(n, seed = 1) {
    const r = rng(seed);
    const out = [];
    for (let i = 0; i < n; i++) {
        const roll = r();
        const labels = roll < 0.75
            ? [LABELS[Math.floor(r() * LABELS.length)]]
            : (roll < 0.85 ? [LABELS[0], LABELS[1]] : []);
        out.push({
            email: `user${Math.floor(r() * 12)}@domain${Math.floor(r() * 6)}.com`,
            subject: `Thread ${i}`,
            labels,
            daysAgo: Math.floor((i / n) * 90),
            unread: r() < 0.3,
            starred: r() < 0.05,
        });
    }
    return out;
}

const METRICS = ['TaskDuration', 'ScriptDuration', 'LayoutCount', 'LayoutDuration',
    'RecalcStyleCount', 'RecalcStyleDuration'];

async function metrics(cdp) {
    const { metrics: list } = await cdp.send('Performance.getMetrics');
    const m = {};
    list.forEach(({ name, value }) => { m[name] = value; });
    return m;
}

function delta(a, b, per) {
    const d = {};
    METRICS.forEach(k => {
        const v = (b[k] - a[k]) / per;
        d[k] = k.endsWith('Duration') ? v * 1000 : v; // seconds -> ms
    });
    return d;
}

async function launch() {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inbundly-perf-'));
    const context = await chromium.launchPersistentContext(userDataDir, {
        channel: 'chromium',
        args: NO_EXTENSION
            ? []
            : [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`],
    });
    return {
        context,
        cleanup: async () => {
            await context.close();
            fs.rmSync(userDataDir, { recursive: true, force: true });
        },
    };
}

async function openFresh(context, html) {
    await context.unroute('https://mail.google.com/**').catch(() => {});
    await context.route('https://mail.google.com/**', route =>
        route.fulfill({ status: 200, contentType: 'text/html', body: html }));
    const page = await context.newPage();
    await page.goto('https://mail.google.com/mail/u/0/#inbox');
    await page.waitForSelector(NO_EXTENSION ? '.F tbody tr' : '.bundle-row', { timeout: 15000 });
    await settle(page);
    // Count bundle rows drawn from here on (each full redraw draws a fresh set).
    await page.evaluate(() => {
        window.__perf = { bundleRowsAdded: 0 };
        new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
            if (n.classList && n.classList.contains('bundle-row')) {
                window.__perf.bundleRowsAdded += 1;
            }
        }))).observe(document.body, { childList: true, subtree: true });
    });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    return { page, cdp };
}

// Let pending tasks, frames and the extension's own timers drain.
async function settle(page, ms = 150) {
    await page.evaluate(ms => new Promise(r =>
        requestAnimationFrame(() => setTimeout(r, ms))), ms);
}

async function measure(cdp, page, ops, fn) {
    const before = await metrics(cdp);
    await fn();
    await settle(page, 300);
    const after = await metrics(cdp);
    return delta(before, after, ops);
}

// Gmail-like churn, each op in its own task.
const CHURN = {
    hover: (ops) => new Promise(resolve => {
        const rows = [...document.querySelectorAll('tr.zA:not(.bundle-row)')];
        let i = 0;
        (function step() {
            if (i >= ops) { resolve(); return; }
            const row = rows[(i * 7) % rows.length];
            const cell = row.lastElementChild;
            const tb = document.createElement('ul');
            tb.className = 'bqY';
            tb.innerHTML = '<li class="bqX brq"></li><li class="bqX bru"></li>';
            cell.appendChild(tb);
            setTimeout(() => { tb.remove(); i++; setTimeout(step, 0); }, 0);
        })();
    }),
    rowClass: (ops) => new Promise(resolve => {
        const rows = [...document.querySelectorAll('tr.zA:not(.bundle-row)')];
        let i = 0;
        (function step() {
            if (i >= ops) { resolve(); return; }
            rows[(i * 7) % rows.length].classList.toggle('aqw');
            i++;
            setTimeout(step, 0);
        })();
    }),
};

async function runScenario(context, name, html) {
    const { page, cdp } = await openFresh(context, html);
    let result;
    let redraws = null;
    if (name === 'refresh') {
        const n = 10;
        result = await measure(cdp, page, n, async () => {
            for (let i = 0; i < n; i++) {
                await page.evaluate(noExtension => new Promise(resolve => {
                    document.querySelector('.G-atb .T-I[act="20"]').click();
                    const wait = () => document.querySelector('.bundle-row')
                        ? setTimeout(resolve, 30) : requestAnimationFrame(wait);
                    noExtension ? setTimeout(resolve, 30) : wait();
                }), NO_EXTENSION);
            }
        });
    }
    else if (name === 'hoverClosed' || name === 'hoverOpen') {
        if (name === 'hoverOpen' && !NO_EXTENSION) {
            await page.click('.bundle-row');
            await settle(page);
        }
        result = await measure(cdp, page, OPS,
            () => page.evaluate(CHURN.hover, OPS));
    }
    else if (name === 'toggle') {
        if (NO_EXTENSION) {
            await page.close();
            return { result: Object.fromEntries(METRICS.map(k => [k, 0])), redraws: null };
        }
        const n = 20;
        result = await measure(cdp, page, n, () => page.evaluate(n => new Promise(resolve => {
            const row = document.querySelector('.bundle-row');
            let i = 0;
            (function step() {
                if (i >= n) { resolve(); return; }
                row.click();
                i++;
                setTimeout(step, 0);
            })();
        }), n));
    }
    else if (name === 'rowClass') {
        result = await measure(cdp, page, OPS,
            () => page.evaluate(CHURN.rowClass, OPS));
    }
    else if (name === 'stream') {
        const extra = threads(40, 99).map(threadRow);
        const start = await page.evaluate(() => window.__perf.bundleRowsAdded);
        result = await measure(cdp, page, 1, () => page.evaluate(rows => new Promise(resolve => {
            const tbody = document.querySelector('.F tbody');
            let i = 0;
            (function step() {
                if (i >= rows.length) { resolve(); return; }
                tbody.insertAdjacentHTML('beforeend', rows.slice(i, i + 5).join(''));
                i += 5;
                setTimeout(step, 0);
            })();
        }), extra));
        const end = await page.evaluate(() => window.__perf.bundleRowsAdded);
        const bundles = NO_EXTENSION ? 0 : await page.locator('.bundle-row').count();
        redraws = bundles ? (end - start) / bundles : 0;
        const unprocessed = await page.evaluate(() => [...document.querySelectorAll('tr.zA')]
            .filter(r => !r.style.order && !r.classList.contains('bundled-message')).length);
        if (unprocessed && !NO_EXTENSION) {
            throw new Error(`stream: ${unprocessed} rows left unbundled`);
        }
    }
    await page.close();
    return { result, redraws };
}

function median(xs) {
    const s = [...xs].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
}

(async () => {
    const html = inboxPage({
        threads: threads(ROWS),
        pager: PAGER ? { first: 1, last: ROWS, total: '2,000' } : null,
    });
    const { context, cleanup } = await launch();
    const scenarios = ['refresh', 'hoverClosed', 'hoverOpen', 'rowClass', 'toggle', 'stream']
        .filter(s => !ONLY || ONLY.split(',').includes(s));
    const report = {};
    try {
        for (const s of scenarios) {
            const runs = [];
            for (let r = 0; r < RUNS; r++) {
                runs.push(await runScenario(context, s, html));
            }
            const row = {};
            METRICS.forEach(k => { row[k] = +median(runs.map(x => x.result[k])).toFixed(3); });
            if (runs[0].redraws !== null) {
                row.redraws = median(runs.map(x => x.redraws));
            }
            report[s] = row;
        }
    }
    finally {
        await cleanup();
    }
    console.log(JSON.stringify({ dist: DIST, rows: ROWS, runs: RUNS, pager: PAGER, report }, null, 2));
})();
