// Inbundly: Google Inbox-style bundles for Gmail (a fork of inboxy).
// Copyright (C) 2026  Ben Orozco

// A bundle stays one row across inbundly's date dividers (TESTING.md 7.6):
// it sits under the divider of its newest thread, and its older threads
// (This month, Earlier, ...) live inside it instead of starting a second
// bundle under a later divider. Opening it shows them all under its row.

const { test, expect } = require('@playwright/test');
const { inboxPage } = require('./fixture/inbox');
const { launchWithExtension, serveInbox, openInbox } = require('./helpers/gmail');

let context;
let cleanup;

test.beforeAll(async () => {
    ({ context, cleanup } = await launchWithExtension());
    await serveInbox(context, inboxPage({
        threads: [
            { email: 'a@corp-one.com', subject: 'Work today', labels: ['Work'], daysAgo: 0 },
            { email: 'p@plain-one.com', subject: 'Plain today', daysAgo: 0 },
            { email: 'b@corp-two.com', subject: 'Work last week', labels: ['Work'], daysAgo: 8 },
            { email: 'q@plain-two.com', subject: 'Plain last week', daysAgo: 8 },
            { email: 'c@corp-three.com', subject: 'Work old', labels: ['Work'], daysAgo: 70 },
            { email: 'r@plain-three.com', subject: 'Plain old', daysAgo: 70 },
        ],
    }));
});

test.afterAll(async () => {
    await cleanup();
});

// Visible rows in display (flex order) order: [order, kind, text].
function layout(page) {
    return page.evaluate(() => [...document.querySelectorAll('.flex-table-body > *')]
        .filter(el => getComputedStyle(el).display !== 'none' && el.style.order)
        .map(el => [Number(el.style.order),
            el.classList.contains('date-row') ? 'divider'
                : el.classList.contains('bundle-row') ? 'bundle' : 'row',
            el.textContent.replace(/\s+/g, ' ').trim()])
        .sort((a, b) => a[0] - b[0]));
}

test('7.6 one bundle row under its newest thread\'s divider holds the older threads', async () => {
    const page = await openInbox(context);

    const rows = await layout(page);
    const bundles = rows.filter(r => r[1] === 'bundle');
    expect(bundles).toHaveLength(1);
    expect(bundles[0][2]).toContain('Work');
    await expect(page.locator('.bundle-row .bundle-count')).toHaveText('(3)');

    // The bundle sits in the first (Today) group, before any later divider.
    const dividers = rows.filter(r => r[1] === 'divider');
    expect(dividers.length).toBeGreaterThanOrEqual(2);
    expect(dividers[0][2]).toContain('Today');
    expect(bundles[0][0]).toBeGreaterThan(dividers[0][0]);
    expect(bundles[0][0]).toBeLessThan(dividers[1][0]);

    // The old Work threads are hidden inside it, not drawn under later dividers.
    await expect(page.locator('tr.bundled-message')).toHaveCount(3);
    await page.close();
});

test('7.6 opening the bundle lists every member under its row, oldest included', async () => {
    const page = await openInbox(context);
    await page.click('.bundle-row');

    const rows = await layout(page);
    const bundleIndex = rows.findIndex(r => r[1] === 'bundle');
    const members = rows.slice(bundleIndex + 1, bundleIndex + 4).map(r => r[2]);
    expect(members.join(' | ')).toContain('Work today');
    expect(members.join(' | ')).toContain('Work last week');
    expect(members.join(' | ')).toContain('Work old');
    // ...and the next group's divider comes only after them.
    const nextDivider = rows.findIndex((r, i) => i > bundleIndex && r[1] === 'divider');
    expect(nextDivider).toBeGreaterThan(bundleIndex + 3);
    await page.close();
});
