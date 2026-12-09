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

import BulkArchiveButton from './BulkArchiveButton';
import BundleCheckbox from './BundleCheckbox';
import BundleDeleteButton from './BundleDeleteButton';
import BundleSnoozeButton from './BundleSnoozeButton';

import { getCurrentViewSearchScope, labelSearchTerm } from '../util/MessagePageUtils';
import DomUtils from '../util/DomUtils';
import { formatLabelSetTitle } from '../util/LabelSet';
import { isCustomBundleKey, customBundleName } from '../util/CustomBundleKey';
import { isSenderBundleKey, senderBundleName } from '../util/SenderBundleKey';
import { latestMessageGlance } from '../util/MessageGlance';
import {
    GmailClasses,
    InbundlyClasses,
    Selectors,
    LABEL_SET_SEPARATOR,
} from '../util/Constants';

const MAX_MESSAGE_COUNT = 25;

/**
 * Create a table row for a bundle, to be shown in the list of messages. 
 */
function create(label, order, messages, hasUnread, toggleBundle, baseUrl, labelColors) {
    const displayedMessageCount = messages.length >= MAX_MESSAGE_COUNT
        ? `${MAX_MESSAGE_COUNT}+`
        : messages.length;
    const unreadClass = hasUnread ? GmailClasses.UNREAD : GmailClasses.READ;

    // A custom bundle's key carries the user's chosen name, and a sender
    // bundle's key the domain/address it groups by; show those verbatim.
    // Otherwise a combined-label bundle's key is several labels joined; present
    // them compactly (factoring any shared parent path). Single-label keys split
    // to themselves (no separator present).
    const isCustom = isCustomBundleKey(label);
    const isSender = isSenderBundleKey(label);
    const labels = label.split(LABEL_SET_SEPARATOR);
    const displayLabel = isCustom
        ? customBundleName(label)
        : isSender
            ? senderBundleName(label)
            : formatLabelSetTitle(labels);

    let spacerClass = '';
    if (document.querySelector(Selectors.IMPORTANCE_MARKER)) {
        spacerClass = GmailClasses.IMPORTANCE_MARKER;
    }
    else if (document.querySelector(Selectors.PERSONAL_LEVEL_INDICATOR)) {
        spacerClass = GmailClasses.PERSONAL_LEVEL_INDICATOR;
    }

    const sendersText = _generateSendersText(messages).join(', ');

    const html = `
        <tr class="${GmailClasses.ROW} ${InbundlyClasses.BUNDLE_ROW} ${unreadClass}">
            <td class="${GmailClasses.CELL} PF"></td>
            <td class="${GmailClasses.CELL} oZ-x3"></td>
            <td class="${GmailClasses.CELL} apU"></td>
            <td class="spacer ${GmailClasses.CELL} ${spacerClass}"></td>
            <td class="${GmailClasses.CELL} yX">
                <div class="bundle-and-count">
                    <span>${displayLabel}</span>
                    <span class="bundle-count">(${displayedMessageCount})</span>
                </div>
            </td>
            <td class="${GmailClasses.CELL} ${GmailClasses.SUBJECT_CELL}">
                <span class="bundle-senders">
                    ${sendersText}
                </span>
            </td>
            <td class="${GmailClasses.CELL} flex-grow"></td>
        </tr>
    `;

    const bulkArchiveButton = BulkArchiveButton.create(messages);
    const bulkArchiveTd = DomUtils.htmlToElement(`<td class="${GmailClasses.CELL}"></td>`);
    bulkArchiveTd.appendChild(bulkArchiveButton);

    const deleteButton = BundleDeleteButton.create(messages);
    const deleteTd = DomUtils.htmlToElement(`<td class="${GmailClasses.CELL}"></td>`);
    deleteTd.appendChild(deleteButton);

    const snoozeButton = BundleSnoozeButton.create(messages);
    const snoozeTd = DomUtils.htmlToElement(`<td class="${GmailClasses.CELL}"></td>`);
    snoozeTd.appendChild(snoozeButton);

    // A sender bundle searches by sender instead of label: the whole domain,
    // or the exact address for a freemail sender (the id contains an '@').
    const senderId = senderBundleName(label);
    const searchQuery = isSender
        ? 'from%3A' + encodeURIComponent(
            senderId.includes('@') ? senderId : '@' + senderId)
        : labels.map(labelSearchTerm).join('+');
    // Scoped to what the current view shows: label:Inbox in the Inbox, the
    // view's own query on a search page, in:snoozed in Snoozed, and so on.
    const scope = getCurrentViewSearchScope();
    const url = `${baseUrl}#search/${scope ? scope + '+' : ''}${searchQuery}`;
    const viewAllButtonHtml = `
        <td class="${GmailClasses.CELL}">
            <a 
                href="${url}" 
                class="view-all-link"
            >
                <div class="view-all">
                    View all
                </div>
            </a>
        </td>
    `;

    const el = DomUtils.htmlToElement(html);
    // The oZ-x3 cell is Gmail's checkbox column (PF is the 3px flag column), so
    // the select-all checkbox lines up with the per-message checkboxes when the
    // bundle is open.
    el.querySelector('.oZ-x3').appendChild(BundleCheckbox.create(messages));
    el.appendChild(snoozeTd);
    el.appendChild(bulkArchiveTd);
    el.appendChild(deleteTd);
    el.appendChild(_createGlanceCell(messages));
    // A custom bundle has no Gmail label to search, so it gets no "View all"
    // link — an empty cell keeps the row's column layout aligned.
    el.appendChild(DomUtils.htmlToElement(
        isCustom ? `<td class="${GmailClasses.CELL}"></td>` : viewAllButtonHtml));

    el.addEventListener('click', e => {
        if (!e.target.matches(`.${InbundlyClasses.VIEW_ALL_LINK}`) &&
            !e.target.matches('.view-all'))
        {
            toggleBundle(label);
        }

        // Don't propagate to handler for click-outside to close bundle
        e.stopPropagation();
    });
    el.style.order = order;

    if (labelColors) {
        el.classList.add(InbundlyClasses.LABEL_COLORED);
        el.style.setProperty('--inbundly-label-bg', labelColors.background);
        if (labelColors.color) {
            el.style.setProperty('--inbundly-label-fg', labelColors.color);
        }
        if (labelColors.accent) {
            el.style.setProperty('--inbundly-label-accent', labelColors.accent);
        }
        // Gray/neutral theme-matched bundles blend more strongly so their fill
        // stands out from the theme background instead of matching it.
        if (labelColors.neutral) {
            el.style.setProperty('--inbundly-label-mix', '42%');
        }
    }

    return el;
}

/**
 * Flag a bundle row whose bundle may go on past the current page (Bundler).
 */
function markMayContinue(row) {
    if (row.classList.contains(InbundlyClasses.MAY_CONTINUE)) {
        return;
    }
    row.classList.add(InbundlyClasses.MAY_CONTINUE);
    const hint = document.createElement('span');
    hint.className = 'bundle-may-continue';
    hint.title = 'This bundle may have more threads on older pages';
    hint.textContent = 'more on older pages';
    // Lead the senders cell: the label cell is narrow and truncates, and the
    // senders text ellipsizes at its end, so the start stays visible.
    const cell = row.querySelector(`.${GmailClasses.SUBJECT_CELL}`);
    if (cell) {
        cell.insertBefore(hint, cell.firstChild);
    }
    else {
        row.appendChild(hint);
    }
}

/**
 * The right-hand cell of the collapsed row: who wrote last, then when, so the
 * bundle can be read like a Gmail thread row without opening it. The sender's
 * address and Gmail's full date sit in the tooltips. Both go bold when the
 * latest thread is unread, as Gmail's own rows do. Built with DOM APIs since
 * the text is Gmail's, not ours.
 */
function _createGlanceCell(messages) {
    const glance = latestMessageGlance(messages);
    const unreadClass = glance.isUnread ? ' unread' : '';

    const cell = DomUtils.htmlToElement(`
        <td class="bundle-date-cell ${glance.isSnoozed ? '' : GmailClasses.DATE_CELL} ${GmailClasses.CELL}"></td>
    `);

    if (glance.sender) {
        const sender = document.createElement('span');
        sender.className = 'bundle-latest-sender' + unreadClass;
        sender.textContent = glance.sender.name;
        if (glance.sender.email) {
            sender.title = glance.sender.email;
        }
        cell.appendChild(sender);
    }

    const date = document.createElement('span');
    date.className = 'bundle-date' + unreadClass + (glance.isSnoozed ? ` ${GmailClasses.SNOOZED}` : '');
    date.textContent = glance.date;
    if (glance.dateTitle) {
        date.title = glance.dateTitle;
    }
    cell.appendChild(date);

    return cell;
}

function _generateSendersText(messages) {
    const dedupedSenders = [];
    const unreadStatusBySenders = {};

    for (let i = 0; i < messages.length; i++) {
        const message = messages[i];
        const sendersElements = [...message.querySelectorAll(Selectors.SENDERS)];;
        
        for (let j = sendersElements.length - 1; j >= 0; j--) {
            // textContent, not innerText: innerText is layout-aware, so reading
            // it right after the previous bundle row was appended forced a
            // synchronous style + layout of the whole page once per bundle.
            const sender = (sendersElements[j].textContent || '').trim();
            if (!unreadStatusBySenders.hasOwnProperty(sender)) {
                dedupedSenders.push(sender);
            }
            const isUnread = sendersElements[j].classList.contains(GmailClasses.UNREAD_SENDER);
            unreadStatusBySenders[sender] = !!unreadStatusBySenders[sender] || isUnread;
        }
    }

    return dedupedSenders.map(s => 
        unreadStatusBySenders[s] ? `<span class="unread-sender">${s}</span>` : s)
}

export default { create, markMayContinue };