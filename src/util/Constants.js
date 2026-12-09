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

/**
 * The amount that the order property is incremented by,
 * for non-bundled-message elements. 
 *
 * This should be equal to (or greater than) the maximum number of messages per page,
 * since we reserve the order numbers in between the jumps for bundled messages. 
 * (Worst case, all messages on a page share a common label, and all belong in the same bundle.)
 */
const ORDER_INCREMENT = 100;

const NO_TAB = '__NO_TAB';

// Joins the labels of a combined-label bundle into a single bundle key.
// Uses the ASCII unit separator (0x1F), which never appears in a Gmail label, so splitting the
// key back into its parts is unambiguous (and a no-op for single-label keys).
const LABEL_SET_SEPARATOR = String.fromCharCode(31);

const GmailClasses = {
    ARCHIVE_BUTTON: 'brq bqX',
    CELL: 'xY',
    // Gmail's material checkbox: its stylesheet draws an element with these
    // classes (as a direct child of a CELL) in both themes — dimmed at rest,
    // ripple on hover, and per-state icons via the two state classes below.
    CHECKBOX: 'oZ-jc T-Jo J-J5-Ji',
    CHECKBOX_CHECKED: 'T-Jo-Jp',
    CHECKBOX_INDETERMINATE: 'T-Jo-ayH',
    // Gmail's keyboard cursor: the row j/k walk and e/x/Enter act on.
    CURSOR: 'btb',
    DATE_CELL: 'xW',
    IMPORTANCE_MARKER: 'WA',
    PERSONAL_LEVEL_INDICATOR: 'bnk',
    READ: 'yO',
    ROW: 'zA',
    SELECTED: 'x7',
    SNOOZED: 'cL',
    STARRED: 'T-KT-Jp',
    UNSTARRED: 'aXw',
    SUBJECT_CELL: 'a4W',
    UNREAD: 'zE',
    UNREAD_SENDER: 'zF',
};

const InbundlyClasses = {
    BUNDLE_CHECKBOX: 'bundle-checkbox',
    BUNDLE_ROW: 'bundle-row',
    BUNDLED_MESSAGE: 'bundled-message',
    BUNDLING_DISABLED: 'bundling-disabled',
    // Inbundly's keyboard cursor on a bundle row (Gmail's own cursor mark only
    // ever lands on Gmail's rows).
    CURSOR: 'inbundly-cursor',
    DARK_THEME: 'dark-theme',
    HIDE_BUNDLE_ARCHIVE: 'hide-bundle-archive',
    HIDE_BUNDLE_DELETE: 'hide-bundle-delete',
    HIDE_BUNDLE_SNOOZE: 'hide-bundle-snooze',
    HIDE_PINNED_TOGGLE: 'hide-pinned-toggle',
    // On <html> while the user drives the list from the keyboard (set on a
    // key this handler takes, cleared on the next mouse press), so the
    // cursor ring on plain rows shows for keyboard use only.
    KEYBOARD_MODE: 'inbundly-keyboard',
    MESSAGES_DARK_THEME: 'messages-dark-theme',
    MESSAGES_DEFAULT_THEME: 'messages-default-theme',
    INBUNDLY: 'inbundly',
    LABEL_COLORED: 'label-colored',
    LABEL_COLOR_ACCENT: 'label-color-accent',
    LAST: 'last',
    MAY_CONTINUE: 'may-continue',
    SHOW_PINNED_TOGGLE: 'show-pinned-toggle',
    VIEW_ALL_LINK: 'view-all-link',
    VISIBLE: 'visible',
};

const PAGE = '.BltHke.nH.oy8Mbf';
const MAIN = `[role="main"]`;
// Each visible tab panel (.ae4) is one inbox "section". The Default inbox type
// shows a single visible panel; the sectioned types (Important/Unread/Starred
// first, Priority Inbox, Multiple Inboxes) show several visible panels at once,
// each with its own message list. `CURRENT_TABPANEL` therefore yields ALL the
// panels inbundly must bundle, not just one — do not assume a single match.
const CURRENT_TABPANEL = `${MAIN} .ae4:not([style*="none"])`;
const MESSAGE_LIST_CONTAINER = '.Cp';
const POSSIBLE_MESSAGE_LISTS = `${CURRENT_TABPANEL} ${MESSAGE_LIST_CONTAINER}`;
const LABELS = `.ar.as .at`;

// Data attribute stamped on each section's table body so a message row can be
// mapped back to the section it belongs to (used to scope bundle toggling).
const SECTION_ATTR = 'data-inbundly-section';

// Stamped on each message row by a bundle pass: '1' when the pass kept the row
// out of its bundle for its star (keepStarredUnbundled), '0' otherwise.
const PINNED_STAMP_ATTR = 'data-inbundly-pinned';
const Selectors = {
    // Per-message checkboxes only: inbundly's own bundle select-all checkbox
    // carries the same Gmail classes (GmailClasses.CHECKBOX) so Gmail's
    // stylesheet draws it, and must not get the quick-select click handler
    // (which re-dispatches click() on its target, double-toggling it).
    CHECKBOXES:
        `${CURRENT_TABPANEL} tr td .oZ-jc.T-Jo.J-J5-Ji:not(.${InbundlyClasses.BUNDLE_CHECKBOX})`,
    CURRENT_TAB: `${MAIN} [role="tab"][aria-selected="true"]`,
    CURRENT_TABPANEL: CURRENT_TABPANEL,
    // The row Gmail marks as its keyboard cursor, in the visible section(s).
    CURSOR_ROW: `${CURRENT_TABPANEL} tr.${GmailClasses.ROW}.${GmailClasses.CURSOR}`,
    INBOX_LABEL: `${LABELS}[title="Inbox"]`,
    INBUNDLY: `.${InbundlyClasses.INBUNDLY}`,
    LABEL_CONTAINERS: '.ar.as',
    LABELS: LABELS,
    IMPORTANCE_MARKER: `.${GmailClasses.ROW} .${GmailClasses.IMPORTANCE_MARKER}`,
    INBOX_TAB: '.TO[data-tooltip="Inbox"]',
    MAIN: MAIN,
    MESSAGE_CHECKBOX: '.oZ-jc.T-Jo.J-J5-Ji',
    MESSAGE_LIST_CONTAINER: MESSAGE_LIST_CONTAINER,
    MESSAGE_DATE: '.xW span',
    MESSAGE_DATE_SPAN: `.xW span span`,
    MESSAGE_PANE: '.bkK > .nH',
    MESSAGE_SNOOZED_TEXT: `.byZ.xY .cL`,
    POSSIBLE_MESSAGE_LISTS: POSSIBLE_MESSAGE_LISTS,
    PAGE: PAGE,
    PAGECHANGING_BUTTONS: '.ar5 .Di *',
    // The toolbar's "1–50 of 2,345" counter: three .ts spans (first, last,
    // total). Gmail keeps hidden toolbars of other views in the DOM too.
    PAGER_COUNTER: `${MAIN} .Dj`,
    PERSONAL_LEVEL_INDICATOR:   
        `.${GmailClasses.ROW} > .${GmailClasses.PERSONAL_LEVEL_INDICATOR}:not(.byv)`,
    READ_MESSAGE: `tr.${GmailClasses.ROW}.${GmailClasses.READ}`,
    REFRESH: '.T-I.J-J5-Ji[act="20"]',
    SAMPLE_MESSAGE: `${POSSIBLE_MESSAGE_LISTS} tr.${GmailClasses.ROW}.${GmailClasses.READ}:not(.bundled-message):not(.btb)`,
    SEARCH_FORM: '#gb form',
    SELECTED: `${CURRENT_TABPANEL} tr.${GmailClasses.SELECTED}:not(.${InbundlyClasses.BUNDLE_ROW})`,
    SENDERS: '.yX.xY .yW .bA4 span[email]',
    SCROLLABLE_CONTAINER: '.Tm.aeJ',
    SIDEPANE_TEXT: '.TO .nU',
    STARRED: `.T-KT.${GmailClasses.STARRED}`,
    TAB: `${MAIN} [role="tab"]`,
    // Gmail stamps every message row with a stable, durable thread id (the same
    // hex id it uses in thread URLs) on a descendant span. Unlike the row's own
    // generated id, this survives reloads, so it's the key we persist custom
    // bundle membership against.
    THREAD_ID: '[data-legacy-thread-id]',
    TABPANELS: `${MAIN} [role="tabpanel"]`,
    TABLE_BODY: `.F tbody`,
    TOOLBAR_ARCHIVE_BUTTON: `.G-atb:not([style*="none"]) .T-I.J-J5-Ji[act="7"]`,
    // Delete/Trash. act="10" is the stable code (like archive's act="7");
    // tooltip / aria-label are English fallbacks if Gmail drops the act.
    TOOLBAR_DELETE_BUTTON: `.G-atb:not([style*="none"]) .T-I.J-J5-Ji[act="10"],
        .G-atb:not([style*="none"]) .T-I.J-J5-Ji[data-tooltip="Delete"],
        .G-atb:not([style*="none"]) .T-I.J-J5-Ji[aria-label="Delete"]`,
    // Gmail's envelope button reads "Mark as read" only while the selection
    // holds an unread thread (it flips to "Mark as unread" otherwise), so this
    // matches exactly when there is something to mark. Matched by tooltip /
    // aria-label like snooze (English-only): its act code is not relied on.
    TOOLBAR_MARK_READ_BUTTON: `.G-atb:not([style*="none"]) .T-I.J-J5-Ji[data-tooltip="Mark as read"],
        .G-atb:not([style*="none"]) .T-I.J-J5-Ji[aria-label="Mark as read"]`,
    // The snooze button carries no stable act code, so match its tooltip
    // (with an aria-label fallback). English-only, like the date headings.
    TOOLBAR_SNOOZE_BUTTON: `.G-atb:not([style*="none"]) .T-I.J-J5-Ji[data-tooltip="Snooze"],
        .G-atb:not([style*="none"]) .T-I.J-J5-Ji[aria-label="Snooze"]`,
    UNSTARRED: `.T-KT.aXw`,
};

// Selectors for elements assuming we are selecting within TABLE_BODY
const TableBodySelectors = {
    MESSAGE_NODES: `tr.${GmailClasses.ROW}`,
};

const Urls = {
    STARRED_PAGE_HASH: 'search/is%3Astarred+label%3Ainbox',
};

const Element = {
    DATE_DIVIDER: 1,
    BUNDLE: 2,
    UNBUNDLED_MESSAGE: 3,
};

export {
    ORDER_INCREMENT,
    NO_TAB,
    LABEL_SET_SEPARATOR,
    SECTION_ATTR,
    PINNED_STAMP_ATTR,
    GmailClasses,
    InbundlyClasses,
    Selectors, 
    TableBodySelectors,
    Urls,
    Element,
};