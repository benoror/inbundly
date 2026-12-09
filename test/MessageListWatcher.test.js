// Inbundly: Google Inbox-style bundles for Gmail (a fork of inboxy).
// Copyright (C) 2026  Ben Orozco

import MessageListWatcher, { touchesListStructure } from '../src/handlers/MessageListWatcher';

function setUp() {
    window.history.replaceState(null, '', '/mail/u/0/#inbox');
    document.body.innerHTML = `
        <div role="main"><div class="ae4"><div class="Cp"><table class="F"><tbody>
            <tr class="zA yO" id="r1">
                <td class="apU xY"><span class="aXw T-KT" role="button"
                    aria-label="Not starred"><img class="T-KT-JX" alt="Not starred"></span></td>
                <td class="yX xY" id="sender">sender</td>
                <td class="xW xY" id="last"></td>
            </tr>
        </tbody></table></div></div></div>`;
    const callback = jest.fn();
    const watcher = new MessageListWatcher(callback);
    watcher.observe();
    return { callback, watcher };
}

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

test('a row added to the list triggers a pass', async () => {
    const { callback } = setUp();
    document.querySelector('tbody').insertAdjacentHTML('beforeend', '<tr class="zA"><td></td></tr>');
    await flush();
    expect(callback).toHaveBeenCalledTimes(1);
});

test('the table rebuilt by Gmail triggers a pass', async () => {
    const { callback } = setUp();
    document.querySelector('.Cp').innerHTML = '<table class="F"><tbody></tbody></table>';
    await flush();
    expect(callback).toHaveBeenCalledTimes(1);
});

test('hover churn inside a row cell does not trigger a pass', async () => {
    const { callback } = setUp();
    const toolbar = document.createElement('ul');
    document.getElementById('last').appendChild(toolbar);
    await flush();
    toolbar.remove();
    await flush();
    document.getElementById('sender').textContent = 'another sender';
    await flush();
    expect(callback).not.toHaveBeenCalled();
});

test('a star cell re-rendered in place still triggers a pass', async () => {
    const { callback } = setUp();
    document.querySelector('td.apU').innerHTML =
        '<span class="T-KT T-KT-Jp" role="button" aria-label="Starred"></span>';
    await flush();
    expect(callback).toHaveBeenCalledTimes(1);
});

test('touchesListStructure treats non-element targets as structural', () => {
    expect(touchesListStructure({ target: document })).toBe(true);
});
