import BundleRow from '../src/components/BundleRow';
import { customBundleKey } from '../src/util/CustomBundleKey';
import { senderBundleKey } from '../src/util/SenderBundleKey';
import { labelSearchTerm } from '../src/util/MessagePageUtils';

const BASE = 'https://mail.google.com/mail/u/0/';

/**
 * A minimal Gmail-like message row with one sender span per name.
 */
function makeMessage(senders, { unread = false } = {}) {
    const tr = document.createElement('tr');
    const cell = document.createElement('td');
    cell.className = 'yX xY';
    const yw = document.createElement('div');
    yw.className = 'yW';
    const b = document.createElement('span');
    b.className = 'bA4';
    senders.forEach(name => {
        const span = document.createElement('span');
        span.setAttribute('email', 'x@example.com');
        if (unread) {
            span.className = 'zF';
        }
        span.textContent = name;
        b.appendChild(span);
    });
    yw.appendChild(b);
    cell.appendChild(yw);
    tr.appendChild(cell);
    return tr;
}

function render(label, messages = [makeMessage(['Alice'])], toggle = () => {}) {
    const row = BundleRow.create(label, 0, messages, false, toggle, BASE, null);
    document.body.appendChild(row);
    return row;
}

const labelName = row => row.querySelector('.bundle-and-count > span:not(.bundle-count)');
const senders = row => row.querySelector('.bundle-senders');
const viewAll = row => row.querySelector('a.view-all-link');

const PAYLOADS = [
    '<img src=x onerror="window.__pwned=1">',
    '<script>window.__pwned=1</script>',
    '" onmouseover="window.__pwned=1',
    "' onfocus='window.__pwned=1",
    '</span><svg onload="window.__pwned=1">',
];

beforeEach(() => {
    document.body.innerHTML = '';
    window.location.hash = '#inbox';
    delete window.__pwned;
});

describe('BundleRow markup safety', () => {
    test.each(PAYLOADS)('label name %p renders as literal text', payload => {
        const row = render(payload);
        expect(labelName(row).textContent).toBe(payload);
        expect(row.querySelectorAll('img, script, svg').length).toBe(0);
        expect(labelName(row).attributes.length).toBe(0);
    });

    test.each(PAYLOADS)('custom bundle name %p renders as literal text', payload => {
        const row = render(customBundleKey(payload));
        expect(labelName(row).textContent).toBe(payload);
        expect(row.querySelectorAll('img, script, svg').length).toBe(0);
        expect(viewAll(row)).toBeNull();
    });

    test.each(PAYLOADS)('sender bundle name %p renders as literal text', payload => {
        const row = render(senderBundleKey(payload));
        expect(labelName(row).textContent).toBe(payload);
        expect(row.querySelectorAll('img, script, svg').length).toBe(0);
    });

    test.each(PAYLOADS)('sender display name %p renders as literal text', payload => {
        const row = render('Work', [makeMessage([payload])]);
        expect(senders(row).textContent).toBe(payload);
        expect(row.querySelectorAll('img, script, svg').length).toBe(0);
    });

    test.each(PAYLOADS)('unread sender display name %p renders as literal text', payload => {
        const row = render('Work', [makeMessage([payload], { unread: true })]);
        const span = senders(row).querySelector('span.unread-sender');
        expect(span.textContent).toBe(payload);
        expect(span.attributes.length).toBe(1);
        expect(row.querySelectorAll('img, script, svg').length).toBe(0);
    });

    test('no injected handler runs', () => {
        PAYLOADS.forEach(p => render(p, [makeMessage([p], { unread: true })]));
        document.body.querySelectorAll('*').forEach(el => {
            el.dispatchEvent(new Event('mouseover'));
            el.dispatchEvent(new Event('error'));
        });
        expect(window.__pwned).toBeUndefined();
    });
});

describe('BundleRow legitimate names', () => {
    test('names with apostrophes, ampersands and angle brackets are not double-escaped', () => {
        const row = render("O'Reilly & Sons", [
            makeMessage(["O'Reilly & Sons"]),
            makeMessage(['Foo <bar>']),
        ]);
        expect(labelName(row).textContent).toBe("O'Reilly & Sons");
        expect(senders(row).textContent).toBe("O'Reilly & Sons, Foo <bar>");
        expect(row.innerHTML).not.toContain('&amp;amp;');
        expect(row.innerHTML).not.toContain('&amp;#39;');
    });

    test('accented and non-Latin names render as is', () => {
        const row = render('Facturación/México', [makeMessage(['José Ñandú', '日本語'])]);
        expect(labelName(row).textContent).toBe('Facturación/México');
        expect(senders(row).textContent).toBe('日本語, José Ñandú');
    });

    test('multi-sender previews keep order, dedupe, and mark unread senders', () => {
        const row = render('Work', [
            makeMessage(['Bob', 'Alice'], { unread: true }),
            makeMessage(['Carol', 'Alice']),
        ]);
        const peek = senders(row);
        expect(peek.textContent).toBe('Alice, Bob, Carol');
        expect([...peek.querySelectorAll('span.unread-sender')].map(s => s.textContent))
            .toEqual(['Alice', 'Bob']);
        expect(peek.children.length).toBe(2);
    });

    test('row keeps its structure, classes and click behavior', () => {
        const toggle = jest.fn();
        const row = render('Work', [makeMessage(['Alice'])], toggle);
        expect(row.tagName).toBe('TR');
        expect(row.classList.contains('bundle-row')).toBe(true);
        expect(row.querySelector('.bundle-count').textContent).toBe('(1)');
        expect(row.querySelector('.oZ-x3').children.length).toBe(1);
        expect(viewAll(row).querySelector('.view-all').textContent.trim()).toBe('View all');

        labelName(row).click();
        expect(toggle).toHaveBeenCalledWith('Work');
        toggle.mockClear();
        viewAll(row).querySelector('.view-all').click();
        expect(toggle).not.toHaveBeenCalled();
    });
});

describe('BundleRow View all href', () => {
    test('plain, spaced, nested and ampersand labels keep Gmail label: syntax', () => {
        expect(viewAll(render('Work')).getAttribute('href'))
            .toBe(`${BASE}#search/label%3AInbox+label%3AWork`);
        expect(viewAll(render('My Label')).getAttribute('href'))
            .toBe(`${BASE}#search/label%3AInbox+label%3AMy-Label`);
        expect(viewAll(render('Parent/Child')).getAttribute('href'))
            .toBe(`${BASE}#search/label%3AInbox+label%3AParent%2FChild`);
        expect(viewAll(render('Work & Play')).getAttribute('href'))
            .toBe(`${BASE}#search/label%3AInbox+label%3AWork---Play`);
    });

    const SPECIAL = ['a"b', "a'b", 'a<b', 'a>b', 'a#b', 'a%b', 'a?b', 'a+b', '100%',
        '"><img src=x onerror=alert(1)>', 'Facturación', '日本語'];

    test.each(SPECIAL)('label %p gives an href that stays inside the attribute', label => {
        const row = render(label);
        const a = viewAll(row);
        expect(a.attributes.length).toBe(2);
        expect(a.getAttribute('class')).toBe('view-all-link');
        const href = a.getAttribute('href');
        expect(href.startsWith(`${BASE}#search/label%3AInbox+label%3A`)).toBe(true);
        const term = href.slice(`${BASE}#search/label%3AInbox+label%3A`.length);
        expect(term).not.toMatch(/["'<>#?+\s]/);
        // Any % is the start of a percent-escape, never a raw character.
        expect(term.replace(/%[0-9A-F]{2}/g, '')).not.toContain('%');
        expect(row.querySelectorAll('img').length).toBe(0);
        // Round trip: decoding the term gives back the label.
        expect(decodeURIComponent(term)).toBe(label.split(' ').join('-'));
    });

    test('combined-label bundles join encoded terms with +', () => {
        const sep = String.fromCharCode(31);
        const href = viewAll(render(['A"B', 'C D'].join(sep))).getAttribute('href');
        expect(href).toBe(`${BASE}#search/label%3AInbox+label%3AA%22B+label%3AC-D`);
    });

    test('sender bundles keep their encoded from: query', () => {
        expect(viewAll(render(senderBundleKey('acme.com'))).getAttribute('href'))
            .toBe(`${BASE}#search/label%3AInbox+from%3A%40acme.com`);
    });
});

describe('labelSearchTerm', () => {
    test('percent-encodes characters that are not URL-safe', () => {
        expect(labelSearchTerm('a"b')).toBe('label%3Aa%22b');
        expect(labelSearchTerm("a'b")).toBe('label%3Aa%27b');
        expect(labelSearchTerm('a#b')).toBe('label%3Aa%23b');
        expect(labelSearchTerm('a%b')).toBe('label%3Aa%25b');
        expect(labelSearchTerm('Facturación')).toBe('label%3AFacturaci%C3%B3n');
    });
});
