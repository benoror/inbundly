// Inbundly: Google Inbox-style bundles for Gmail (a fork of inboxy).
// Copyright (C) 2020  Teresa Ou
// Copyright (C) 2026  Ben Orozco

// Gmail-shaped fixture page for the Playwright e2e suite.
//
// The DOM here follows the selector contract in src/util/Constants.js — the
// only Gmail surface the extension can see. Structure verified against live
// Gmail on 2026-09-09 (see TESTING.md, "How the e2e suite works"). When Gmail
// markup changes, update Constants.js and this file together.
//
// The page also emulates the Gmail behaviors the extension depends on:
//  - clicking a row checkbox toggles aria-checked and the row's `x7`
//    (selected) class, and shows/hides the toolbar action cluster;
//  - toolbar action clicks are recorded on window.__gmail.clicks; Archive
//    and Mark as read also land on window.__gmail.actions with the selected
//    rows' subjects, Mark as read flips the selected rows to read (`yO`), and
//    the envelope button reads "Mark as read" only while the selection holds
//    an unread row, "Mark as unread" otherwise, as Gmail's does;
//  - a row's star is Gmail's span.T-KT in td.apU with an img.T-KT-JX inside,
//    named by aria-label / data-tooltip / alt ("Starred", "Not starred", or a
//    superstar's name such as "Red star"); clicking it records a star /
//    unstar action. By default (`starToggle: 'attributes'`) the click flips
//    only the star's names in place and leaves the class it was rendered
//    with, so only a Refresh (which repaints from the new server state)
//    redraws the class; `starToggle: 'class'` also swaps the classes;
//  - the Refresh button (act="20") rebuilds the message list from pristine
//    rows, the way Gmail repaints it (the extension clicks it after an
//    option changes and rebundles from the rerender); counted on
//    window.__gmail.refreshes;
//  - the keyboard cursor: rows are focusable (tabindex=-1), the cursor row
//    carries `btb`, j/k walk Gmail's own DOM-ordered list (hidden rows
//    included), and e/x/Enter act on the checked rows or the cursor row.
//    Thread actions land on window.__gmail.actions. By default the cursor
//    follows DOM focus, the model the extension relies on (TESTING.md §12);
//    `cursorFollowsFocus: false` builds a Gmail whose cursor ignores focus,
//    for the extension's fallback paths.

function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
}

/**
 * Gmail-style date tooltip for `daysAgo`, e.g. "Wed, Sep 9, 2026, 10:00 AM".
 * Bundler date grouping parses this with `new Date(title)`.
 */
function dateTitle(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    d.setHours(10, 0, 0, 0);
    return d.toLocaleString('en-US', {
        weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
        hour: 'numeric', minute: '2-digit',
    });
}

function dateText(daysAgo) {
    if (daysAgo === 0) {
        return '10:00 AM';
    }
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric' });
}

let nextThreadNumber = 1;

/**
 * Gmail's row star: `starred` false, true (yellow star) or a superstar name.
 * Shared with the page script (toString) so a Refresh repaints the new state.
 */
function starMarkup(starred) {
    const name = starred === true ? 'Starred' : (starred || 'Not starred');
    const classes = starred === true ? 'T-KT T-KT-Jp' : (starred ? 'T-KT' : 'aXw T-KT');
    return `<span class="${classes}" role="button" aria-label="${name}" ` +
        `data-tooltip="${name}"><img class="T-KT-JX" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt="${name}"></span>`;
}

/**
 * One Gmail message row. Options:
 *   sender  - display name (default derived from email)
 *   email   - sender address (put on span[email], like Gmail)
 *   subject - subject text
 *   labels  - visible label chip names (Gmail shows these when labels are
 *             shown in the message list)
 *   daysAgo - age of the thread (drives the date cell), default 0
 *   unread  - bold/unread styling class (zE) vs read (yO), default false
 *   starred - star cell state, default false. true is Gmail's yellow star
 *             (class T-KT-Jp, "Starred"); a string is a superstar's name
 *             (e.g. 'Red star'), drawn without T-KT-Jp
 *
 * Optional, for the marketing render page (marketing/render/); the e2e specs
 * leave them unset and get the rows they always had:
 *   snippet     - snippet text after the subject (Gmail's .y2 span)
 *   labelColors - { [label]: { background, color } } inline chip colors, the
 *                 way Gmail paints a colored label chip
 *   dateText /
 *   dateTitle   - fixed date cell text and tooltip, instead of the ones
 *                 derived from daysAgo and the current clock
 */
function threadRow({
    sender,
    email = 'someone@example.com',
    subject = 'A subject',
    labels = [],
    daysAgo = 0,
    unread = false,
    starred = false,
    snippet = null,
    labelColors = {},
    dateText: fixedDateText = null,
    dateTitle: fixedDateTitle = null,
} = {}) {
    // Hex thread id shaped like Gmail's data-legacy-thread-id.
    const threadId = '1a' + (nextThreadNumber++).toString(16).padStart(13, '0');
    // Real Gmail rows carry a unique element id; the bulk-action disable rule
    // compares selected rows to bundle members by it.
    const rowId = `:fixture-row-${threadId}`;
    const name = sender || (email ? email.split('@')[0] : 'Sender');
    const chipStyle = l => {
        const c = labelColors[l];
        return c ? ` style="background-color: ${escapeHtml(c.background)}; color: ${escapeHtml(c.color)};"` : '';
    };
    const labelChips = labels.map(l => `
        <div class="ar as" title=""><div class="at" title="${escapeHtml(l)}"${chipStyle(l)}>
            <div class="av">${escapeHtml(l)}</div>
        </div></div>`).join('');
    const star = starMarkup(starred);

    return `
        <tr class="zA ${unread ? 'zE' : 'yO'}" role="row" id="${rowId}" tabindex="-1">
            <td class="PF xY"></td>
            <td class="oZ-x3 xY" data-tooltip="Select">
                <div class="oZ-jc T-Jo J-J5-Ji" role="checkbox" aria-checked="false" tabindex="-1"></div>
            </td>
            <td class="apU xY">${star}</td>
            <td class="yX xY" role="gridcell">
                <div class="yW">
                    <span class="bA4">
                        <span class="${unread ? 'zF' : 'yP'}" email="${escapeHtml(email)}" name="${escapeHtml(name)}"
                            data-legacy-thread-id="${threadId}">${escapeHtml(name)}</span>
                    </span>
                </div>
            </td>
            <td class="xY a4W" role="gridcell">
                <div class="xS"><div class="xT">
                    <div class="y6"><span><span>${escapeHtml(subject)}</span></span></div>${snippet === null ? '' : `
                    <span class="y2"><span class="Zt">&nbsp;-&nbsp;</span>${escapeHtml(snippet)}</span>`}
                    ${labelChips}
                </div></div>
            </td>
            <td class="byZ xY" role="gridcell"></td>
            <td class="yf xY"></td>
            <td class="xW xY" role="gridcell">
                <span title="${escapeHtml(fixedDateTitle || dateTitle(daysAgo))}"><span>${escapeHtml(fixedDateText || dateText(daysAgo))}</span></span>
            </td>
        </tr>`;
}

/**
 * A full Gmail-shaped inbox page holding the given thread rows.
 * `threads` is an array of threadRow() option objects.
 *
 * `tab` names the selected category tab (`null` renders no tablist, as Gmail
 * does outside the Inbox: search results, label views, Snoozed). The list
 * markup is the same in every view; which view the extension sees is decided
 * by the URL hash the page is opened at (e2e/helpers/gmail.js openView).
 *
 * Extension points for the marketing render page (marketing/render/), all off
 * by default so the e2e specs get the bare page they always had:
 *   head               - extra markup at the end of <head> (a stylesheet)
 *   wrapBefore /
 *   wrapAfter          - markup around the Gmail page (stand-in chrome: top
 *                        bar, navigation, the message pane wrapper)
 *   bodyEnd            - extra markup at the end of <body>, after the Gmail
 *                        emulation script
 *   archiveRemovesRows - Archive takes the archived rows out of the list and
 *                        repaints it, as Gmail does, instead of only
 *                        recording the action
 *   pager              - { first, last, total } renders Gmail's toolbar
 *                        counter ("1–50 of 1,234"); total may be a word
 *                        ("many"). Off by default (no counter).
 */
function inboxPage({
    threads = [],
    tab = 'Primary',
    cursorFollowsFocus = true,
    head = '',
    wrapBefore = '',
    wrapAfter = '',
    bodyEnd = '',
    archiveRemovesRows = false,
    starToggle = 'attributes',
    pager = null,
} = {}) {
    const rows = threads.map(threadRow).join('\n');
    const pagerHtml = pager === null ? '' : `
      <div class="ar5 J-J5-Ji"><span class="Di"><div class="J-J5-Ji amH J-JN-I">
        <span class="Dj"><span><span class="ts">${escapeHtml(pager.first)}</span>–<span class="ts">${escapeHtml(pager.last)}</span></span> of <span class="ts">${escapeHtml(pager.total)}</span></span>
      </div></span></div>`;
    const tablist = tab === null ? '' : `
    <div role="tablist">
      <div role="tab" aria-selected="true" aria-label="${escapeHtml(tab)}">${escapeHtml(tab)}</div>
    </div>`;

    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Inbox - fixture - Gmail</title>
<style>
  /* Just enough layout for offset math; the extension ships its own CSS. */
  body { margin: 0; font: 13px sans-serif; }
  tr.zA { height: 28px; }
  /* Gmail's stylesheet gives these size; tests need real bounding boxes. */
  .G-atb .T-I { display: inline-block; width: 24px; height: 24px; }
  td.oZ-x3 .oZ-jc { display: inline-block; width: 16px; height: 16px; }
</style>${head}
</head>
<body>
<input id="fixture-search" aria-label="Search mail">${wrapBefore}
<div class="nH">
  <div class="BltHke nH oy8Mbf" role="main">
    <div class="G-atb" gh="tm">
      <div class="G-Ni" style="display: none;">
        <div class="T-I J-J5-Ji" act="7" aria-label="Archive" role="button"></div>
        <div class="T-I J-J5-Ji" act="10" data-tooltip="Delete" aria-label="Delete" role="button"></div>
        <div class="T-I J-J5-Ji" data-tooltip="Mark as read" aria-label="Mark as read" role="button" id="fixture-envelope"></div>
        <div class="T-I J-J5-Ji" data-tooltip="Snooze" aria-label="Snooze" role="button"></div>
      </div>
      <div class="T-I J-J5-Ji" act="20" aria-label="Refresh" role="button"></div>${pagerHtml}
    </div>${tablist}
    <div class="UI">
      <div class="aDP">
        <div class="ae4 aDM" role="tabpanel">
          <div class="Cp"></div>
          <div class="Cp">
            <div>
              <table class="F cf zt" role="grid">
                <tbody class="flex-table-body">
${rows}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>${wrapAfter}
<script>
(function emulateGmail() {
    window.__gmail = { clicks: [], actions: [], refreshes: 0 };

    // Gmail behavior: the envelope button offers "Mark as read" while the
    // selection holds an unread row, "Mark as unread" once it is all read.
    function updateEnvelope() {
        const envelope = document.getElementById('fixture-envelope');
        const anyUnread = messageRows().some(r => isSelected(r) && r.classList.contains('zE'));
        const label = anyUnread ? 'Mark as read' : 'Mark as unread';
        // Like Gmail, write only on change: a selection that grows while the
        // toolbar is already revealed mutates nothing in the toolbar.
        if (envelope.getAttribute('data-tooltip') !== label) {
            envelope.setAttribute('data-tooltip', label);
            envelope.setAttribute('aria-label', label);
        }
    }

    // Gmail behavior: a row checkbox click toggles the row's selected state
    // and reveals the toolbar's action cluster while anything is selected.
    function wireCheckboxes() {
        document.querySelectorAll('td.oZ-x3 .oZ-jc').forEach(cb => {
            cb.addEventListener('click', () => {
                const on = cb.getAttribute('aria-checked') === 'true';
                cb.setAttribute('aria-checked', on ? 'false' : 'true');
                cb.closest('tr').classList.toggle('x7', !on);
                updateEnvelope();
                // Only message rows count as selected: the extension mirrors a
                // full selection onto its bundle row as x7 too, and clears it
                // asynchronously, so matching it here would keep the toolbar
                // revealed after a deselect-all (real Gmail uses its own model).
                const anySelected = !!document.querySelector('tr.zA.x7:not(.bundle-row)');
                const cluster = document.querySelector('.G-Ni');
                const display = anySelected ? '' : 'none';
                if (cluster.style.display !== display) {
                    cluster.style.display = display;
                }
            });
        });
    }
    wireCheckboxes();

    // Gmail behavior: clicking a row's star toggles it in place. The names
    // (aria-label, data-tooltip, the img's alt) always follow; the class only
    // with starToggle 'class'. The server state changes too, so a Refresh
    // repaints the row with the new star.
    const STAR_TOGGLE = ${JSON.stringify(starToggle)};
    ${starMarkup.toString()}
    const NOT_STARRED_NAME = 'Not starred';
    function isStarredNow(star) {
        return star.getAttribute('aria-label') !== NOT_STARRED_NAME;
    }
    function setStarName(star, name) {
        star.setAttribute('aria-label', name);
        star.setAttribute('data-tooltip', name);
        const img = star.querySelector('img');
        if (img) {
            img.setAttribute('alt', name);
        }
    }
    function wireStars() {
        document.querySelectorAll('td.apU .T-KT').forEach(star => {
            star.addEventListener('click', () => {
                const starred = isStarredNow(star);
                setStarName(star, starred ? NOT_STARRED_NAME : 'Starred');
                if (STAR_TOGGLE === 'class') {
                    star.classList.toggle('T-KT-Jp', !starred);
                    star.classList.toggle('aXw', starred);
                }
                const row = star.closest('tr');
                updatePristineStar(row.id, !starred);
                record(starred ? 'unstar' : 'star', [row]);
            });
        });
    }
    function updatePristineStar(rowId, starred) {
        const scratch = document.createElement('div');
        scratch.innerHTML = pristineList;
        const cell = [...scratch.querySelectorAll('tr.zA')]
            .find(r => r.id === rowId);
        if (cell) {
            cell.querySelector('td.apU').innerHTML = starMarkup(starred);
            pristineList = scratch.innerHTML;
        }
    }
    wireStars();

    // Record toolbar action clicks so tests can assert them. Archive and
    // Mark as read also land on the actions log, with the rows they act on;
    // Mark as read flips those rows to read and the envelope follows.
    document.querySelectorAll('.G-atb .T-I').forEach(button => {
        button.addEventListener('click', () => {
            const tooltip = button.getAttribute('data-tooltip');
            window.__gmail.clicks.push(tooltip || 'act:' + button.getAttribute('act'));
            const selected = messageRows().filter(isSelected);
            if (button.getAttribute('act') === '7') {
                record('archive', selected);
                if (ARCHIVE_REMOVES_ROWS) {
                    removeFromList(selected);
                }
            }
            else if (tooltip === 'Mark as read') {
                selected.forEach(r => {
                    r.classList.remove('zE');
                    r.classList.add('yO');
                });
                record('markRead', selected);
                updateEnvelope();
            }
        });
    });

    // Gmail behavior: Refresh repaints the list from the server, i.e. fresh
    // rows without anything the extension injected or stamped. This inline
    // script runs before the content script, so the snapshot is pristine.
    const listContainer = [...document.querySelectorAll('.Cp')]
        .find(cp => cp.querySelector('table.F'));
    let pristineList = listContainer.innerHTML;
    function repaintList() {
        listContainer.innerHTML = pristineList;
        wireCheckboxes();
        wireStars();
        wireRowClicks();
    }
    document.querySelector('.G-atb .T-I[act="20"]').addEventListener('click', () => {
        window.__gmail.refreshes += 1;
        repaintList();
    });

    // Gmail behavior (archiveRemovesRows only): archived threads leave the
    // list, which Gmail repaints without them; nothing is selected after.
    const ARCHIVE_REMOVES_ROWS = ${archiveRemovesRows ? 'true' : 'false'};
    function removeFromList(rows) {
        const ids = new Set(rows.map(r => r.id));
        const scratch = document.createElement('div');
        scratch.innerHTML = pristineList;
        scratch.querySelectorAll('tr.zA').forEach(r => {
            if (ids.has(r.id)) {
                r.remove();
            }
        });
        pristineList = scratch.innerHTML;
        repaintList();
        document.querySelector('.G-Ni').style.display = 'none';
    }

    // --- Keyboard cursor -------------------------------------------------
    // Gmail's own list is the DOM order of its rows; bundle rows are not in
    // it, and rows hidden inside a collapsed bundle are.
    const CURSOR_FOLLOWS_FOCUS = ${cursorFollowsFocus ? 'true' : 'false'};

    function messageRows() {
        return [...document.querySelectorAll('tr.zA:not(.bundle-row)')];
    }
    function isSelected(row) {
        return row.classList.contains('x7');
    }
    function subjectOf(row) {
        const subject = row.querySelector('.y6 span span');
        return subject ? subject.textContent : '';
    }
    function cursorRow() {
        return document.querySelector('tr.zA.btb:not(.bundle-row)');
    }
    function markCursor(row) {
        messageRows().forEach(r => r.classList.toggle('btb', r === row));
    }
    function record(type, rows) {
        window.__gmail.actions.push({ type, subjects: rows.map(subjectOf) });
    }

    if (CURSOR_FOLLOWS_FOCUS) {
        document.addEventListener('focusin', e => {
            const row = e.target.closest && e.target.closest('tr.zA:not(.bundle-row)');
            if (row) {
                markCursor(row);
            }
        });
    }

    document.addEventListener('keydown', e => {
        if (e.target.closest('input, textarea')) {
            return;
        }
        const list = messageRows();
        const current = cursorRow();
        const index = list.indexOf(current);
        const actOn = () => {
            const selected = list.filter(isSelected);
            return selected.length ? selected : (current ? [current] : []);
        };
        switch (e.key) {
            case 'j':
            case 'ArrowDown':
            case 'k':
            case 'ArrowUp': {
                const forward = e.key === 'j' || e.key === 'ArrowDown';
                const next = index === -1
                    ? list[forward ? 0 : list.length - 1]
                    : list[index + (forward ? 1 : -1)];
                if (next) {
                    markCursor(next);
                    if (CURSOR_FOLLOWS_FOCUS) {
                        // A display:none row cannot take focus; Gmail's
                        // internal cursor still moves there.
                        next.focus();
                    }
                }
                break;
            }
            case 'e':
                record('archive', actOn());
                break;
            case 's':
                record('star', actOn());
                break;
            case 'x':
                if (current) {
                    current.querySelector('.oZ-jc').click();
                }
                break;
            case 'Enter':
            case 'o':
                if (current) {
                    record('open', [current]);
                }
                break;
        }
    });

    // Clicking a row (not its checkbox or star) opens the thread.
    function wireRowClicks() {
        messageRows().forEach(row => {
            row.addEventListener('click', e => {
                if (!e.target.closest('.oZ-jc, .T-KT')) {
                    record('open', [row]);
                }
            });
        });
    }
    wireRowClicks();
})();
</script>${bodyEnd}
</body>
</html>`;
}

module.exports = { inboxPage, threadRow, dateTitle };
