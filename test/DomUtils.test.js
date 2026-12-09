// Inbundly: Google Inbox-style bundles for Gmail (a fork of inboxy).
// Copyright (C) 2020  Teresa Ou
// Copyright (C) 2026  Ben Orozco

// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.

// You should have received a copy of the GNU General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.

import DomUtils from '../src/util/DomUtils';

/**
 * Build a message row containing a Gmail-style label chip, mirroring the
 * `.ar.as > .at[title] > .au > .av` structure that getLabelColors reads from.
 */
function messageWithLabel(title, { background, color, emptyTitle = false } = {}) {
    const message = document.createElement('tr');
    const container = document.createElement('div');
    container.className = 'ar as';

    const chip = document.createElement('div');
    chip.className = 'at';
    if (!emptyTitle) {
        chip.title = title;
    }
    if (background) {
        chip.style.backgroundColor = background;
    }

    const inner = document.createElement('div');
    inner.className = 'au';
    const text = document.createElement('div');
    text.className = 'av';
    if (color) {
        text.style.color = color;
    }
    text.textContent = title;

    inner.appendChild(text);
    chip.appendChild(inner);
    container.appendChild(chip);
    message.appendChild(container);
    return message;
}

//
// getThreadId
//

test('getThreadId - reads the stable legacy thread id from the row', () => {
    const message = document.createElement('tr');
    const span = document.createElement('span');
    span.setAttribute('data-legacy-thread-id', '19fa54e3abd9ff57');
    message.appendChild(span);

    expect(DomUtils.getThreadId(message)).toBe('19fa54e3abd9ff57');
});

test('getThreadId - returns null when the row has no thread id', () => {
    const message = document.createElement('tr');
    expect(DomUtils.getThreadId(message)).toBeNull();
});

//
// getSenderEmails / getLatestSenderEmail
//

function messageWithSenders(emails) {
    const message = document.createElement('tr');
    const cell = document.createElement('td');
    cell.className = 'yX xY';
    const yW = document.createElement('div');
    yW.className = 'yW';
    const bA4 = document.createElement('span');
    bA4.className = 'bA4';
    emails.forEach(email => {
        const span = document.createElement('span');
        if (email) {
            span.setAttribute('email', email);
        }
        bA4.appendChild(span);
    });
    yW.appendChild(bA4);
    cell.appendChild(yW);
    message.appendChild(cell);
    return message;
}

test('getSenderEmails - reads every sender address in DOM order', () => {
    const message = messageWithSenders(['old@acme.com', 'new@acme.com']);
    expect(DomUtils.getSenderEmails(message)).toEqual(['old@acme.com', 'new@acme.com']);
});

test('getLatestSenderEmail - picks the most recent sender', () => {
    const message = messageWithSenders(['old@acme.com', 'new@other.com']);
    expect(DomUtils.getLatestSenderEmail(message)).toBe('new@other.com');
});

test('getLatestSenderEmail - returns null when no address is exposed', () => {
    expect(DomUtils.getLatestSenderEmail(document.createElement('tr'))).toBeNull();
});

//
// getLabelStrings / getLabelName
//

test('getLabelStrings - reads titles from classic chips', () => {
    const message = messageWithLabel('IH/Kamek.ai');
    message.appendChild(messageWithLabel('Procevi').firstChild);

    expect(DomUtils.getLabelStrings(message)).toEqual(['IH/Kamek.ai', 'Procevi']);
});

test('getLabelStrings - falls back to .av text when chip title is empty', () => {
    const message = messageWithLabel('IH/Kamek.ai', { emptyTitle: true });
    message.appendChild(messageWithLabel('Procevi', { emptyTitle: true }).firstChild);

    expect(DomUtils.getLabelStrings(message)).toEqual(['IH/Kamek.ai', 'Procevi']);
});

test('getLabelStrings - falls back to a titled descendant when .at title is empty', () => {
    const message = document.createElement('tr');
    const container = document.createElement('div');
    container.className = 'ar as';
    const chip = document.createElement('div');
    chip.className = 'at';
    const nested = document.createElement('span');
    nested.title = 'IH/Spoînt/BrokerLit';
    nested.textContent = 'BrokerLit';
    chip.appendChild(nested);
    container.appendChild(chip);
    message.appendChild(container);

    expect(DomUtils.getLabelStrings(message)).toEqual(['IH/Spoînt/BrokerLit']);
});

test('getLabelName - prefers a full-path sibling title over short .av text', () => {
    const message = document.createElement('tr');
    const cell = document.createElement('td');
    const tooltip = document.createElement('div');
    tooltip.title = 'IH/Kamek.ai';
    const container = document.createElement('div');
    container.className = 'ar as';
    const chip = document.createElement('div');
    chip.className = 'at';
    const av = document.createElement('div');
    av.className = 'av';
    av.textContent = 'Kamek.ai';
    chip.appendChild(av);
    container.appendChild(chip);
    cell.appendChild(tooltip);
    cell.appendChild(container);
    message.appendChild(cell);

    expect(DomUtils.getLabelName(chip)).toBe('IH/Kamek.ai');
    expect(DomUtils.getLabelStrings(message)).toEqual(['IH/Kamek.ai']);
});

test('getLabelColors - still finds a chip when only .av carries the name', () => {
    const message = messageWithLabel('Work', {
        background: 'rgb(251, 233, 231)',
        color: 'rgb(0, 0, 0)',
        emptyTitle: true,
    });

    expect(DomUtils.getLabelColors(message, 'Work')).toEqual({
        background: 'rgb(251, 233, 231)',
        color: 'rgb(0, 0, 0)',
    });
});

//
// getLabelColors
//

test('getLabelColors - reads background and text color from the label chip', () => {
    const message = messageWithLabel('Work', {
        background: 'rgb(251, 233, 231)',
        color: 'rgb(0, 0, 0)',
    });

    expect(DomUtils.getLabelColors(message, 'Work')).toEqual({
        background: 'rgb(251, 233, 231)',
        color: 'rgb(0, 0, 0)',
    });
});

test('getLabelColors - returns null when the label has no custom color', () => {
    const message = messageWithLabel('Work');
    expect(DomUtils.getLabelColors(message, 'Work')).toBeNull();
});

test('getLabelColors - returns null when the label is not present', () => {
    const message = messageWithLabel('Work', { background: 'rgb(1, 2, 3)' });
    expect(DomUtils.getLabelColors(message, 'School')).toBeNull();
});

//
// pickAccentColor
//

test('pickAccentColor - light theme picks the darker of the two colors', () => {
    // Light-green background with dark-green text -> dark green reads on white
    const colors = { background: 'rgb(66, 214, 146)', color: 'rgb(9, 66, 40)' };
    expect(DomUtils.pickAccentColor(colors, false)).toBe('rgb(9, 66, 40)');
});

test('pickAccentColor - light theme avoids a white label text color', () => {
    // Blue background with white text -> white would vanish, so pick the blue
    const colors = { background: 'rgb(74, 134, 232)', color: 'rgb(255, 255, 255)' };
    expect(DomUtils.pickAccentColor(colors, false)).toBe('rgb(74, 134, 232)');
});

test('pickAccentColor - dark theme picks the lighter of the two colors', () => {
    const colors = { background: 'rgb(66, 214, 146)', color: 'rgb(9, 66, 40)' };
    expect(DomUtils.pickAccentColor(colors, true)).toBe('rgb(66, 214, 146)');
});

test('pickAccentColor - falls back to background when there is no text color', () => {
    expect(DomUtils.pickAccentColor({ background: 'rgb(1, 2, 3)', color: null }, false))
        .toBe('rgb(1, 2, 3)');
});

test('getLabelColors - matches the correct label among several', () => {
    const message = document.createElement('tr');
    message.appendChild(
        messageWithLabel('Work', { background: 'rgb(251, 233, 231)' }).firstChild);
    message.appendChild(
        messageWithLabel('School', { background: 'rgb(200, 230, 201)' }).firstChild);

    expect(DomUtils.getLabelColors(message, 'School')).toEqual({
        background: 'rgb(200, 230, 201)',
        color: null,
    });
});

/**
 * Build a `[role="main"]` fixture with the given panels. Each panel is described
 * by { hidden, lists }, where `lists` is an array of booleans — one `.Cp` per
 * entry, `true` meaning it holds a real `.F tbody` message table.
 */
function buildMain(panels) {
    const main = document.createElement('div');
    main.setAttribute('role', 'main');
    panels.forEach(({ hidden = false, lists }) => {
        const panel = document.createElement('div');
        panel.className = 'ae4';
        if (hidden) {
            panel.style.display = 'none';
        }
        lists.forEach(hasTable => {
            const cp = document.createElement('div');
            cp.className = 'Cp';
            if (hasTable) {
                const table = document.createElement('table');
                table.className = 'F';
                table.appendChild(document.createElement('tbody'));
                cp.appendChild(table);
            }
            panel.appendChild(cp);
        });
        main.appendChild(panel);
    });
    document.body.appendChild(main);
    return main;
}

afterEach(() => {
    document.body.innerHTML = '';
});

test('getSectionMessageLists - single visible panel yields its one real list', () => {
    // Default inbox: one visible panel with a placeholder .Cp then the real one.
    buildMain([{ lists: [false, true] }]);
    const lists = DomUtils.getSectionMessageLists();
    expect(lists.length).toBe(1);
    expect(lists[0].querySelector('.F tbody')).not.toBeNull();
});

test('getSectionMessageLists - one list per visible section', () => {
    // Priority Inbox / "X first": several visible panels, one list each.
    buildMain([
        { lists: [true] },
        { lists: [true] },
        { lists: [true] },
    ]);
    expect(DomUtils.getSectionMessageLists().length).toBe(3);
});

test('getSectionMessageLists - skips hidden panels', () => {
    buildMain([
        { lists: [true] },
        { hidden: true, lists: [true] },
        { lists: [true] },
    ]);
    expect(DomUtils.getSectionMessageLists().length).toBe(2);
});

test('getSectionMessageLists - ignores panels with no message table', () => {
    buildMain([
        { lists: [true] },
        { lists: [false] },
    ]);
    expect(DomUtils.getSectionMessageLists().length).toBe(1);
});

test('getSectionId - reads the stamped section from a row ancestor', () => {
    const tbody = document.createElement('tbody');
    const table = document.createElement('table');
    table.className = 'F';
    table.appendChild(tbody);
    tbody.setAttribute('data-inbundly-section', '2');
    const row = document.createElement('tr');
    tbody.appendChild(row);

    expect(DomUtils.getSectionId(row)).toBe('2');
});

test('getSectionId - null when the row is not inside a bundled section', () => {
    const row = document.createElement('tr');
    expect(DomUtils.getSectionId(row)).toBeNull();
});

describe('htmlToElement', () => {
    test('returns a fresh node on every call for the same markup', () => {
        const a = DomUtils.htmlToElement('<span class="x"></span>');
        const b = DomUtils.htmlToElement('  <span class="x"></span>  ');
        expect(a).not.toBe(b);
        expect(a.outerHTML).toBe('<span class="x"></span>');
        expect(b.outerHTML).toBe('<span class="x"></span>');
        a.classList.add('changed');
        expect(DomUtils.htmlToElement('<span class="x"></span>').className).toBe('x');
    });

    test('parses table cells and keeps nested content', () => {
        const td = DomUtils.htmlToElement('<td class="xY"><a href="#x"><div>View all</div></a></td>');
        expect(td.tagName).toBe('TD');
        expect(td.querySelector('a').getAttribute('href')).toBe('#x');
    });
});
