// Inbundly: Google Inbox-style bundles for Gmail (a fork of inboxy).
// Copyright (C) 2026  Ben Orozco

// "More on older pages" hint (TESTING.md 7.5): the list goes on past this
// page and a bundle holds its oldest row. Read from Gmail's toolbar counter
// in the same pass; no fetch.

const { test, expect } = require('@playwright/test');
const { inboxPage } = require('./fixture/inbox');
const { launchWithExtension, serveInbox, openInbox } = require('./helpers/gmail');

const THREADS = [
    { email: 'a@corp-one.com', subject: 'Work 1', labels: ['Work'], daysAgo: 0 },
    { email: 'b@corp-two.com', subject: 'Travel 1', labels: ['Travel'], daysAgo: 1 },
    { email: 'c@corp-three.com', subject: 'Travel 2', labels: ['Travel'], daysAgo: 2 },
    { email: 'd@corp-four.com', subject: 'Work 2', labels: ['Work'], daysAgo: 40 },
];

async function withInbox(options, fn) {
    const { context, cleanup } = await launchWithExtension();
    try {
        await serveInbox(context, inboxPage({ threads: THREADS, ...options }));
        const page = await openInbox(context);
        await fn(page);
    }
    finally {
        await cleanup();
    }
}

test('7.5 the bundle holding the oldest row is marked when older pages exist', async () => {
    await withInbox({ pager: { first: 1, last: 4, total: '1,234' } }, async page => {
        const work = page.locator('.bundle-row', { hasText: 'Work' });
        await expect(work.locator('.bundle-may-continue')).toHaveCount(1);
        await expect(work).toHaveClass(/may-continue/);
        // A chip on the right, just before the date, not in the senders peek.
        const chip = work.locator('.bundle-date-cell > .bundle-may-continue + .bundle-date');
        await expect(chip).toHaveCount(1);
        await expect(work.locator('.bundle-senders')).not.toContainText('more on older pages');
        await expect(work.locator('.bundle-may-continue')).toBeVisible();
        const travel = page.locator('.bundle-row', { hasText: 'Travel' });
        await expect(travel.locator('.bundle-may-continue')).toHaveCount(0);
    });
});

test('7.5 a total Gmail gives as a word ("many") still counts as more', async () => {
    await withInbox({ pager: { first: 1, last: 4, total: 'many' } }, async page => {
        await expect(page.locator('.bundle-may-continue')).toHaveCount(1);
    });
});

test('7.5 no hint on the last page or without a counter', async () => {
    await withInbox({ pager: { first: 1, last: 4, total: 4 } }, async page => {
        await expect(page.locator('.bundle-row')).toHaveCount(2);
        await expect(page.locator('.bundle-may-continue')).toHaveCount(0);
    });
    await withInbox({}, async page => {
        await expect(page.locator('.bundle-row')).toHaveCount(2);
        await expect(page.locator('.bundle-may-continue')).toHaveCount(0);
    });
});

test('7.5 the hint survives a Gmail repaint and hides while the bundle is open', async () => {
    await withInbox({ pager: { first: 1, last: 4, total: 900 } }, async page => {
        await page.click('.G-atb .T-I[act="20"]');
        const work = page.locator('.bundle-row', { hasText: 'Work' });
        await expect(work.locator('.bundle-may-continue')).toHaveCount(1);
        await work.click();
        await expect(work.locator('.bundle-may-continue')).toBeHidden();
    });
});
