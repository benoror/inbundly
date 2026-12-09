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

import { Selectors } from '../util/Constants';

/**
 * Observe tabpanels to detect when the current inbox tab changes.
 */
class TabPanelsObserver {
    constructor(callback) {        
        this.observer = new MutationObserver(mutations => {
            // Every inline style change under main lands here; check the role
            // before the full selector match.
            const filteredMutations = mutations.filter(m =>
                m.target.getAttribute &&
                m.target.getAttribute('role') === 'tabpanel' &&
                m.target.matches(Selectors.TABPANELS));

            if (filteredMutations.length) {
                callback(filteredMutations);
            }
        });
    }

    observe(selector) {
        const main = document.querySelector(Selectors.MAIN);
        this.mainParent = main.parentNode;
        this.observer.observe(this.mainParent, { 
            attributes: true, 
            childList: false, 
            subtree: true,
            attributeFilter: ['style'],
        });
    }

    disconnect() {
        this.observer.disconnect();
    }
}

export default TabPanelsObserver;