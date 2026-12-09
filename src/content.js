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

import BundleToggler from './bundling/BundleToggler';
import Bundler from './bundling/Bundler';
import DateGrouper from './bundling/DateGrouper';
import SelectiveBundling from './bundling/SelectiveBundling';

import BundledMail from './containers/BundledMail';
import CustomBundles, { STORAGE_KEY as CUSTOM_BUNDLES_KEY } from './containers/CustomBundles';

import BundlingToggle from './components/BundlingToggle';
import PinnedToggle from './components/PinnedToggle';
import SelectionBundleControl from './components/SelectionBundleControl';

import KeyboardNavHandler from './handlers/KeyboardNavHandler';
import { logDebugMessage } from './util/Debug';
import TabPanelsObserver from './handlers/TabPanelsObserver';
import MessageListObserver from './handlers/MessageListObserver';
import MainParentObserver from './handlers/MainParentObserver';
import MessageListWatcher from './handlers/MessageListWatcher';
import StarHandler from './handlers/StarHandler';
import ThemeChangeHandler from './handlers/ThemeChangeHandler';

import ArchiveAction from './util/ArchiveAction';
import GmailToolbar from './util/GmailToolbar';
import StarState from './util/StarState';
import { 
    InbundlyClasses,
    Selectors,
} from './util/Constants';
import { createCoalescedRetry } from './util/CoalescedRetry';
import { 
    applyOptions as applyViewOptions,
    supportsBundling,
    isStarredPage,
} from './util/MessagePageUtils';
import {
    BUNDLING_OPTION_KEYS,
    UI_OPTION_KEYS,
    ARCHIVE_OPTION_KEYS,
    changesInclude,
    optionsFromChanges,
} from './util/Options';

// Bundling-rule keys are the bundling options minus the master switch; a change
// to one of these needs a Gmail refresh to re-derive the list, whereas
// bundlingEnabled drives its own enable/disable handling.
const BUNDLING_RULE_KEYS = BUNDLING_OPTION_KEYS.filter(k => k !== 'bundlingEnabled');


// Master on/off switch (Options + top-bar toggle + popup all write this).
// When false inbundly goes dormant: the list is left plain and every injected
// control is hidden except the master switch itself.
let bundlingEnabled = true;

// Resolves once the stored bundlingEnabled has been read. The first bundle pass
// waits on it (see handleContentLoaded) so a disabled inbox isn't bundled by the
// default `true` before storage answers — mirroring the bundling objects' own
// optionsReady gating.
let resolveBundlingEnabledReady;
const bundlingEnabledReady = new Promise(resolve => {
    resolveBundlingEnabledReady = resolve;
});

const html = document.querySelector('html');
if (html) {
    logDebugMessage('Applying styles');
    html.classList.add(InbundlyClasses.INBUNDLY);

    // The pinned-messages toggle and delete-all button are hidden by default;
    // the bulk-archive and snooze buttons are shown by default. All toggle
    // from the options page and sync across devices. Keep these fallbacks
    // equal to OPTION_DEFAULTS in util/Options.js.
    //
    // bundleOtherViews is read here too: it decides which pages bundle at
    // all (supportsBundling), so like the master switch it must be known
    // before the first bundle pass, or a search opened directly in a new tab
    // would be judged by the default.
    chrome.storage.sync.get(
        {
            showPinnedToggle: false,
            showBundleArchive: true,
            showBundleSnooze: true,
            showBundleDelete: false,
            bundlingEnabled: true,
            bundleOtherViews: false,
        },
        options => {
            applyUiOptions(options);
            applyBundlingEnabled(options.bundlingEnabled);
            applyViewOptions(options);
            resolveBundlingEnabledReady();
        });
}
else {
    // No <html> (shouldn't happen in Gmail) — don't leave the gate pending.
    resolveBundlingEnabledReady();
}

/**
 * Toggle injected UI chrome from the showPinnedToggle / showBundleArchive /
 * showBundleSnooze / showBundleDelete options.
 */
function applyUiOptions({
    showPinnedToggle,
    showBundleArchive,
    showBundleSnooze,
    showBundleDelete,
} = {}) {
    const htmlEl = document.querySelector('html');
    if (!htmlEl) {
        return;
    }
    if (showPinnedToggle !== undefined) {
        htmlEl.classList.toggle(InbundlyClasses.HIDE_PINNED_TOGGLE, !showPinnedToggle);
    }
    if (showBundleArchive !== undefined) {
        htmlEl.classList.toggle(InbundlyClasses.HIDE_BUNDLE_ARCHIVE, !showBundleArchive);
    }
    if (showBundleSnooze !== undefined) {
        htmlEl.classList.toggle(InbundlyClasses.HIDE_BUNDLE_SNOOZE, !showBundleSnooze);
    }
    if (showBundleDelete !== undefined) {
        htmlEl.classList.toggle(InbundlyClasses.HIDE_BUNDLE_DELETE, !showBundleDelete);
    }
}

/**
 * Update the master-switch flag and the `bundling-disabled` class that CSS uses
 * to hide inbundly's injected controls when bundling is off.
 */
function applyBundlingEnabled(enabled) {
    bundlingEnabled = enabled === undefined ? true : !!enabled;
    const htmlEl = document.querySelector('html');
    if (htmlEl) {
        htmlEl.classList.toggle(InbundlyClasses.BUNDLING_DISABLED, !bundlingEnabled);
    }
}

const RETRY_TIMEOUT_MS = 50;
// How long to poll for Gmail's role="main" before slowing down (~10s of fast polls).
const MAX_FAST_MAIN_ATTEMPTS = 200;
// Soft retries when the inbox URL is active but the message list isn't painted yet.
const MAX_BUNDLE_RETRIES = 100;

let observersStarted = false;
let isFreshPage = false;
const handleFreshPage = e => isFreshPage = true;

let interactedWithBundle = false;
const handleBundleInteraction = e => interactedWithBundle = true;

/**
 * Call bundler.bundleMessages; if the message list isn't in the DOM yet
 * (common when navigating back to Inbox before Gmail finishes painting),
 * schedule coalesced retries instead of giving up.
 */
function bundleOrRetry(reopenRecentBundle) {
    if (!bundlingEnabled || !supportsBundling(window.location.href)) {
        bundleRetry.reset();
        return { foundMessageList: true, skipped: true };
    }

    const debugInfo = bundler.bundleMessages(reopenRecentBundle);
    if (debugInfo.foundMessageList) {
        bundleRetry.reset();
        return debugInfo;
    }

    // Remember the reopen flag from the latest caller; retries use this.
    pendingReopenRecentBundle = reopenRecentBundle;
    // A new caller gets a fresh retry budget unless a wave is already in flight
    // (in which case we just coalesce onto that pending timer).
    if (!bundleRetry.pending) {
        bundleRetry.reset();
    }
    const scheduled = bundleRetry.schedule(MAX_BUNDLE_RETRIES);
    if (!scheduled) {
        logDebugMessage(
            'Message list still missing after retries; waiting for navigation observers');
    }
    return debugInfo;
}

const rebundle = () => {
    if (!interactedWithBundle || isFreshPage) {
        bundleToggler.closeAllBundles();
    }
    bundleOrRetry(true);

    isFreshPage = false;
    interactedWithBundle = false;
};
const handleGmailRerender = () => {
    if (supportsBundling(window.location.href)) {
        const reopenRecentBundle = !isFreshPage;
        bundleOrRetry(reopenRecentBundle);
        starHandler.scrollIfNecessary();
        
        isFreshPage = false;
    }
};

// Gmail's DOM churn (a repaint, rows streaming in, a hover toolbar) arrives as
// many mutation batches, often from both list observers for the same change.
// Coalesce them into one bundle pass per frame: requestAnimationFrame runs
// before the next paint, so the unbundled list is never drawn, while every
// batch that lands before that frame shares a single pass instead of each
// running its own (a slow first paint used to redraw the list once per chunk).
let rerenderFrame = null;
const scheduleGmailRerender = () => {
    if (rerenderFrame !== null) {
        return;
    }
    rerenderFrame = requestAnimationFrame(() => {
        rerenderFrame = null;
        handleGmailRerender();
    });
};

const messageListWatcher = new MessageListWatcher(scheduleGmailRerender);

const bundledMail = new BundledMail();
const bundleToggler = new BundleToggler(bundledMail);
const customBundles = new CustomBundles();
const selectiveBundling = new SelectiveBundling(customBundles);
const selectionBundleControl = new SelectionBundleControl(customBundles);
const bundler = new Bundler(bundleToggler, bundledMail, messageListWatcher, selectiveBundling);
const starHandler = new StarHandler(bundledMail, selectiveBundling);
// A star flipped in place: rebundle, but only when a star no longer matches
// where its thread is laid out (bundler.hasStaleStarLayout, cheap and side
// effect free), so a hover over the star costs nothing. Held off while
// inbundly's own archive drives the toolbar, e.g. unstarOnArchive clicking
// stars off; Gmail's repaint after the archive rebundles anyway.
let starCheckTimer = null;
const checkStars = () => {
    if (GmailToolbar.isBusy() || !bundlingEnabled ||
        !supportsBundling(window.location.href) || !bundler.hasStaleStarLayout()) {
        return;
    }
    handleGmailRerender();
};
const scheduleStarCheck = (delay = 0) => {
    clearTimeout(starCheckTimer);
    starCheckTimer = setTimeout(() => {
        starCheckTimer = null;
        checkStars();
    }, delay);
};
bundler.setStarToggleHandler(() => scheduleStarCheck());
// Backstop for a star Gmail updates through a path the observer doesn't see
// (or applies after its server round trip): after a click on a row's star,
// re-check a few times. Each check is a no-op once the layout matches.
const STAR_RECHECK_DELAYS_MS = [50, 300, 1000];
document.addEventListener('click', e => {
    if (!StarState.isStarNode(e.target) || !e.target.closest('tr')) {
        return;
    }
    STAR_RECHECK_DELAYS_MS.forEach(delay => setTimeout(checkStars, delay));
}, true);
const dateGrouper = new DateGrouper();
// Keyboard navigation over the bundled list (j/k across bundle rows, shortcuts
// inside an open bundle). Dormant whenever bundling doesn't apply to the page.
const keyboardNavHandler = new KeyboardNavHandler(
    bundledMail,
    bundleToggler,
    () => bundlingEnabled && supportsBundling(window.location.href));

let pendingReopenRecentBundle = false;
const bundleRetry = createCoalescedRetry(() => {
    if (!bundlingEnabled || !supportsBundling(window.location.href)) {
        bundleRetry.reset();
        return;
    }
    const debugInfo = bundler.bundleMessages(pendingReopenRecentBundle);
    if (debugInfo.foundMessageList) {
        logDebugMessage(`Bundled after retry: ${JSON.stringify(debugInfo)}`);
        bundleRetry.reset();
        starHandler.scrollIfNecessary();
    }
    else if (!bundleRetry.schedule(MAX_BUNDLE_RETRIES)) {
        logDebugMessage(
            'Message list still missing after retries; waiting for navigation observers');
    }
}, RETRY_TIMEOUT_MS);

// 
// Observers for handling navigation, rerenders by Gmail, etc.
// 
const tabPanelsObserver = new TabPanelsObserver(mutations => rebundle());
const messageListObserver = new MessageListObserver(scheduleGmailRerender);
const mainParentObserver = new MainParentObserver(mutations => {
    if (supportsBundling(window.location.href)) {
        rebundle();
    }
    else if (isStarredPage(window.location.href)) {
        dateGrouper.refreshDateDividers();
    }
});

//
// Attach event listeners
//
// Call the bundler when the page has loaded.
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', handleContentLoaded);
}
else {
    handleContentLoaded();
}

document.addEventListener('mousedown', starHandler.handleStarring);

// Record when interactions with navigation, refreshes, or bundles occur
document.addEventListener('mousedown', e => {
    if (e.target.matches(Selectors.INBOX_TAB) || 
        e.target.matches(`${Selectors.INBOX_TAB} *`) ||
        e.target.matches(Selectors.PAGECHANGING_BUTTONS) ||
        e.target.matches(`${Selectors.REFRESH} *`)) 
    {
        handleFreshPage(e);
    }
    else if (e.target.matches(`.${InbundlyClasses.VIEW_ALL_LINK}`) ||
        e.target.matches(`.${InbundlyClasses.VIEW_ALL_LINK} *`) || 
        e.target.matches(`.${InbundlyClasses.BUNDLED_MESSAGE}`) ||
        e.target.matches(`.${InbundlyClasses.BUNDLED_MESSAGE} *`)) 
    {
        handleBundleInteraction(e);
    }
});


// Apply option / custom-bundle changes from this browser or another device
// signed into the same Chrome / Firefox account (chrome.storage.sync).
chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') {
        return;
    }

    let needsRefresh = false;

    if (changes[CUSTOM_BUNDLES_KEY]) {
        customBundles.applyStoredValue(changes[CUSTOM_BUNDLES_KEY].newValue);
        selectionBundleControl.update();
        needsRefresh = true;
    }

    if (changesInclude(changes, UI_OPTION_KEYS)) {
        applyUiOptions(optionsFromChanges(changes, UI_OPTION_KEYS));
    }

    // The archive switches are read at click time; no refresh, no class.
    if (changesInclude(changes, ARCHIVE_OPTION_KEYS)) {
        ArchiveAction.applyOptions(optionsFromChanges(changes, ARCHIVE_OPTION_KEYS));
    }

    // Master switch. Enabling and disabling need opposite mechanisms:
    //  - Disable: the list is currently bundled, so refreshInbox() makes Gmail
    //    rebuild it to a plain list (the gate then keeps it plain).
    //  - Enable: the list is already plain, and refreshInbox() no-ops when the
    //    DOM already matches Gmail's native state, so it can't re-bundle. Bundle
    //    the existing DOM directly instead — deferred to a clean task so we don't
    //    mutate mid storage-event (which fought Gmail's rendering and spun the CPU).
    if (changes.bundlingEnabled) {
        applyBundlingEnabled(changes.bundlingEnabled.newValue);
        if (bundlingEnabled) {
            logDebugMessage('bundlingEnabled -> true; scheduling direct bundle');
            setTimeout(() => bundleOrRetry(false), 0);
        }
        else {
            needsRefresh = true;
        }
    }

    // Whether this page bundled before the change: turning bundleOtherViews
    // off while on a search must still refresh, so Gmail repaints the plain
    // list, even though the page no longer supports bundling afterwards.
    const supportedBefore = supportsBundling(window.location.href);

    if (changesInclude(changes, BUNDLING_OPTION_KEYS)) {
        const bundlingOptions = optionsFromChanges(changes, BUNDLING_OPTION_KEYS);
        selectiveBundling.applyOptions(bundlingOptions);
        bundler.applyOptions(bundlingOptions);
        starHandler.applyOptions(bundlingOptions);
        dateGrouper.applyOptions(bundlingOptions);
        applyViewOptions(bundlingOptions);
        // bundlingEnabled is handled above; only real bundling-rule changes need
        // a Gmail refresh here (avoids a redundant refresh on enable/disable).
        if (changesInclude(changes, BUNDLING_RULE_KEYS)) {
            needsRefresh = true;
        }
    }

    if (needsRefresh) {
        if (supportedBefore || supportsBundling(window.location.href)) {
            refreshInbox();
        }
        else if (isStarredPage(window.location.href) &&
            changesInclude(changes, ['groupMessagesByDate'])) {
            dateGrouper.refreshDateDividers();
        }
    }
});


//
// Initial bundling
//

function handleContentLoaded() {
    logDebugMessage('Handle content loaded event');
    logDebugMessage(
        `Url: ${window.location.href}, page supports bundling: ${supportsBundling(window.location.href)}`);
    // Constructors default options synchronously and overlay storage async.
    // Wait so the first bundle pass sees stored values (e.g. keepStarredUnbundled
    // false) instead of racing with chrome.storage.sync.get.
    Promise.all([
        bundlingEnabledReady,
        bundler.optionsReady,
        selectiveBundling.optionsReady,
        starHandler.optionsReady,
        dateGrouper.optionsReady,
        customBundles.ready,
        ArchiveAction.loadOptions(),
    ]).then(() => {
        logDebugMessage('Stored options ready; starting');
        tryStart(0);
    });
}

/**
 * Wait for Gmail's main UI, start navigation observers as soon as it exists,
 * then attempt to bundle. Never throws — a slow Inbox paint must not disable
 * the extension for the rest of the tab's life.
 */
function tryStart(i) {
    if (!ensureObserversStarted()) {
        if (i === MAX_FAST_MAIN_ATTEMPTS) {
            logDebugMessage(
                'Gmail main UI not ready yet; continuing to wait (observers not started)');
        }
        const delay = i < MAX_FAST_MAIN_ATTEMPTS ? RETRY_TIMEOUT_MS : 500;
        setTimeout(() => tryStart(i + 1), delay);
        return;
    }

    if (supportsBundling(window.location.href)) {
        logDebugMessage('Bundle messages');
        const debugInfo = bundleOrRetry(false);
        logDebugMessage(JSON.stringify(debugInfo));
    }
    else if (isStarredPage(window.location.href)) {
        dateGrouper.refreshDateDividers();
    }
}

/**
 * Attach observers once Gmail's role="main" is present. Returns false until then.
 * Starting observers independently of the message list means navigating back to
 * Inbox can still trigger rebundling even if the first bundle attempt was early.
 */
function ensureObserversStarted() {
    if (observersStarted) {
        return true;
    }
    const main = document.querySelector(Selectors.MAIN);
    if (!main) {
        return false;
    }
    logDebugMessage('Start observers');
    addTopBarControls();
    startObservers();
    observersStarted = true;
    return true;
}

function startObservers() {
    const themeChangeHandler = new ThemeChangeHandler();
    themeChangeHandler.observe();
    mainParentObserver.observe();
    tabPanelsObserver.observe();
    messageListObserver.observe();
    selectionBundleControl.attach();
    keyboardNavHandler.attach();
}

/**
 * Trigger Gmail's own inbox refresh, which rebuilds the message list and causes
 * inbundly to re-bundle. Used after custom-bundle membership or bundling-option
 * changes (including those synced from another device).
 */
function refreshInbox() {
    const refresh = document.querySelector(Selectors.REFRESH);
    if (!refresh) {
        return;
    }
    ['mouseover', 'mousedown', 'click', 'mouseup'].forEach(name => {
        refresh.dispatchEvent(
            new MouseEvent(name, { view: window, bubbles: true, cancelable: true }));
    });
}

function addTopBarControls() {
    const searchForm = document.querySelector(Selectors.SEARCH_FORM);
    if (!searchForm || !searchForm.parentNode) {
        logDebugMessage('Search form not ready; skipping top-bar controls for now');
        return;
    }
    // The bundling switch sits next to the pinned-messages toggle (both float
    // right, so the last appended lands leftmost of the pair).
    searchForm.parentNode.appendChild((new PinnedToggle()).create());
    searchForm.parentNode.appendChild((new BundlingToggle()).create());
}
