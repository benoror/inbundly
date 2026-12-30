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
 * Regression guard for the PR #80 bug class: Gmail-derived strings (label
 * names, custom bundle names, sender names, URLs) must never be interpolated
 * into HTML strings parsed by the browser.
 *
 * Scans every file under src/ for HTML-parsing sinks (DomUtils.htmlToElement,
 * innerHTML, outerHTML, insertAdjacentHTML, srcdoc, createContextualFragment,
 * DOMParser.parseFromString, document.write/writeln) and fails if any value
 * flowing into a sink is anything other than:
 *   - static literals,
 *   - extension constants imported from src/util/Constants.js,
 *   - local variables derived exclusively from the above, or
 *   - an explicit, commented entry in ALLOWLIST below.
 *
 * Prefer DOM APIs (textContent, createTextNode, setAttribute) over HTML
 * string interpolation whenever rendering dynamic values.
 */

const fs = require('fs');
const path = require('path');
const { parseSync, traverse } = require('@babel/core');

const REPO_ROOT = path.join(__dirname, '..');
const SRC_DIR = path.join(REPO_ROOT, 'src');
const CONSTANTS_MODULE = 'src/util/Constants.js';

const HTML_PROPERTY_SINKS = new Set(['innerHTML', 'outerHTML', 'srcdoc']);

const ALLOWLIST = [
    {
        file: 'src/util/DomUtils.js',
        sink: '.innerHTML',
        expr: 'html',
        // DomUtils.htmlToElement is the single centralized HTML-parsing helper;
        // every call site of htmlToElement(...) is scanned instead.
        reason: 'Centralized HTML parser wrapper; callers are checked at htmlToElement call sites.',
    },
    {
        file: 'src/components/BundleRow.js',
        expr: 'messages.length',
        // displayedMessageCount interpolates either "25+" or messages.length
        // (a non-negative integer count of DOM rows), never Gmail text.
        reason: 'Non-negative integer count of message rows in the bundle.',
    },
    {
        file: 'src/components/DateDivider.js',
        expr: 'divider.text',
        // divider comes from DateDivider's internal DividerDate enum
        // ("Today", "Yesterday", "This month", "Last month", "Earlier").
        reason: 'Internal DividerDate enum text, never Gmail-derived content.',
    },
];

function collectJsFiles(dir) {
    const results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            results.push(...collectJsFiles(full));
        }
        else if (entry.isFile() && entry.name.endsWith('.js')) {
            results.push(full);
        }
    }
    return results.sort();
}

function toRepoRelative(absPath) {
    return path.relative(REPO_ROOT, absPath).split(path.sep).join('/');
}

function getMemberPropertyName(memberNode) {
    if (!memberNode.computed && memberNode.property.type === 'Identifier') {
        return memberNode.property.name;
    }
    if (memberNode.computed && memberNode.property.type === 'StringLiteral') {
        return memberNode.property.value;
    }
    return null;
}

function isConstantsImport(binding, fileRelPath) {
    if (!binding || binding.kind !== 'module') {
        return false;
    }
    const importDecl = binding.path.findParent(p => p.isImportDeclaration());
    if (!importDecl) {
        return false;
    }
    const specifier = importDecl.node.source.value;
    if (!specifier.startsWith('.')) {
        return false;
    }
    const resolved = path.posix.normalize(
        path.posix.join(path.posix.dirname(fileRelPath), specifier));
    const withExt = resolved.endsWith('.js') ? resolved : `${resolved}.js`;
    return withExt === CONSTANTS_MODULE;
}

function isConstantsMemberExpression(node, scope, fileRelPath) {
    let curr = node;
    while (curr.type === 'MemberExpression') {
        if (curr.computed && curr.property.type !== 'StringLiteral' &&
            curr.property.type !== 'NumericLiteral') {
            return false;
        }
        curr = curr.object;
    }
    if (curr.type !== 'Identifier') {
        return false;
    }
    return isConstantsImport(scope.getBinding(curr.name), fileRelPath);
}

function isDocumentObject(node) {
    if (node.type === 'Identifier' && node.name === 'document') {
        return true;
    }
    if (node.type === 'MemberExpression') {
        return getMemberPropertyName(node) === 'document';
    }
    return false;
}

/**
 * Scan a single JS source string for unsafe values flowing into HTML sinks.
 * Returns { violations, matchedAllowlist }.
 */
function scanSource(source, fileRelPath, allowlist = ALLOWLIST) {
    const ast = parseSync(source, {
        sourceType: 'module',
        filename: fileRelPath,
        configFile: false,
        babelrc: false,
    });

    const violations = [];
    const matchedAllowlist = new Set();

    function snippet(node) {
        if (typeof node.start === 'number' && typeof node.end === 'number') {
            return source.slice(node.start, node.end).trim();
        }
        return node.type;
    }

    function matchAllowlist(exprText, sink) {
        for (let i = 0; i < allowlist.length; i++) {
            const entry = allowlist[i];
            if (entry.file !== fileRelPath) {
                continue;
            }
            if (entry.sink && entry.sink !== sink) {
                continue;
            }
            if (entry.expr === exprText) {
                matchedAllowlist.add(i);
                return true;
            }
        }
        return false;
    }

    function recordViolation(node, sink, sinkLine, detail) {
        violations.push({
            file: fileRelPath,
            sink,
            sinkLine,
            line: node.loc ? node.loc.start.line : sinkLine,
            expr: snippet(node),
            detail,
        });
    }

    function checkExpr(node, scope, sink, sinkLine, visited) {
        if (!node) {
            return;
        }
        const exprText = snippet(node);
        if (matchAllowlist(exprText, sink)) {
            return;
        }

        switch (node.type) {
            case 'StringLiteral':
            case 'NumericLiteral':
            case 'BooleanLiteral':
            case 'NullLiteral':
                return;

            case 'UnaryExpression':
                if (node.operator === '+' || node.operator === '-' || node.operator === '!') {
                    checkExpr(node.argument, scope, sink, sinkLine, visited);
                    return;
                }
                recordViolation(node, sink, sinkLine, 'unsupported unary expression');
                return;

            case 'TemplateLiteral':
                for (const expr of node.expressions) {
                    checkExpr(expr, scope, sink, sinkLine, visited);
                }
                return;

            case 'BinaryExpression':
                if (node.operator === '+') {
                    checkExpr(node.left, scope, sink, sinkLine, visited);
                    checkExpr(node.right, scope, sink, sinkLine, visited);
                    return;
                }
                recordViolation(node, sink, sinkLine, `unsupported binary operator "${node.operator}"`);
                return;

            case 'ConditionalExpression':
                checkExpr(node.consequent, scope, sink, sinkLine, visited);
                checkExpr(node.alternate, scope, sink, sinkLine, visited);
                return;

            case 'LogicalExpression':
                checkExpr(node.left, scope, sink, sinkLine, visited);
                checkExpr(node.right, scope, sink, sinkLine, visited);
                return;

            case 'SequenceExpression':
                checkExpr(
                    node.expressions[node.expressions.length - 1],
                    scope,
                    sink,
                    sinkLine,
                    visited);
                return;

            case 'MemberExpression':
                if (isConstantsMemberExpression(node, scope, fileRelPath)) {
                    return;
                }
                recordViolation(node, sink, sinkLine, 'non-constant member expression');
                return;

            case 'Identifier': {
                const binding = scope.getBinding(node.name);
                if (!binding) {
                    recordViolation(node, sink, sinkLine, 'unresolved identifier');
                    return;
                }
                if (binding.kind === 'module') {
                    if (isConstantsImport(binding, fileRelPath)) {
                        return;
                    }
                    recordViolation(node, sink, sinkLine, 'import not from util/Constants');
                    return;
                }
                if (binding.kind === 'const' || binding.kind === 'let' || binding.kind === 'var') {
                    if (visited.has(binding)) {
                        return;
                    }
                    const nextVisited = new Set(visited);
                    nextVisited.add(binding);

                    const declNode = binding.path.node;
                    if (declNode.type !== 'VariableDeclarator' || declNode.id.type !== 'Identifier') {
                        recordViolation(node, sink, sinkLine, 'destructured or non-simple binding');
                        return;
                    }
                    if (!declNode.init && binding.constantViolations.length === 0) {
                        recordViolation(node, sink, sinkLine, 'uninitialized variable');
                        return;
                    }
                    if (declNode.init) {
                        checkExpr(declNode.init, binding.path.scope, sink, sinkLine, nextVisited);
                    }
                    for (const violationPath of binding.constantViolations) {
                        const vNode = violationPath.node;
                        if (vNode.type === 'AssignmentExpression' &&
                            (vNode.operator === '=' || vNode.operator === '+=') &&
                            vNode.left.type === 'Identifier' &&
                            vNode.left.name === node.name) {
                            checkExpr(vNode.right, violationPath.scope, sink, sinkLine, nextVisited);
                        }
                        else {
                            recordViolation(vNode, sink, sinkLine, 'unsupported variable mutation');
                        }
                    }
                    return;
                }
                recordViolation(node, sink, sinkLine, `dynamic ${binding.kind} binding`);
                return;
            }

            default:
                recordViolation(node, sink, sinkLine, `dynamic ${node.type}`);
        }
    }

    function checkSinkArg(argNode, scope, sink, sinkLine) {
        if (!argNode) {
            return;
        }
        if (argNode.type === 'SpreadElement') {
            recordViolation(argNode, sink, sinkLine, 'spread argument into HTML sink');
            return;
        }
        checkExpr(argNode, scope, sink, sinkLine, new Set());
    }

    traverse(ast, {
        AssignmentExpression(p) {
            const { left, right } = p.node;
            if (left.type !== 'MemberExpression') {
                return;
            }
            const prop = getMemberPropertyName(left);
            if (prop && HTML_PROPERTY_SINKS.has(prop)) {
                const sinkLine = p.node.loc ? p.node.loc.start.line : 0;
                checkSinkArg(right, p.scope, `.${prop}`, sinkLine);
            }
        },

        CallExpression(p) {
            const { callee, arguments: args } = p.node;
            const sinkLine = p.node.loc ? p.node.loc.start.line : 0;

            if (callee.type === 'Identifier' && callee.name === 'htmlToElement') {
                checkSinkArg(args[0], p.scope, 'htmlToElement', sinkLine);
                return;
            }

            if (callee.type !== 'MemberExpression') {
                return;
            }
            const prop = getMemberPropertyName(callee);
            if (!prop) {
                return;
            }

            if (prop === 'htmlToElement') {
                checkSinkArg(args[0], p.scope, '.htmlToElement', sinkLine);
            }
            else if (prop === 'insertAdjacentHTML') {
                checkSinkArg(args[1], p.scope, '.insertAdjacentHTML', sinkLine);
            }
            else if (prop === 'createContextualFragment') {
                checkSinkArg(args[0], p.scope, '.createContextualFragment', sinkLine);
            }
            else if (prop === 'parseFromString') {
                checkSinkArg(args[0], p.scope, '.parseFromString', sinkLine);
            }
            else if ((prop === 'write' || prop === 'writeln') && isDocumentObject(callee.object)) {
                for (const arg of args) {
                    checkSinkArg(arg, p.scope, `document.${prop}`, sinkLine);
                }
            }
        },
    });

    return { violations, matchedAllowlist };
}

function formatViolations(violations) {
    return violations
        .map(v => `${v.file}:${v.line} (sink ${v.sink} at line ${v.sinkLine}): ${v.expr} [${v.detail}]`)
        .join('\n');
}

describe('HTML sinks in src/', () => {
    const srcFiles = collectJsFiles(SRC_DIR);
    const allViolations = [];
    const allMatchedAllowlist = new Set();

    for (const absPath of srcFiles) {
        const relPath = toRepoRelative(absPath);
        const source = fs.readFileSync(absPath, 'utf8');
        const { violations, matchedAllowlist } = scanSource(source, relPath);
        allViolations.push(...violations);
        for (const idx of matchedAllowlist) {
            allMatchedAllowlist.add(idx);
        }
    }

    test('scans a non-empty set of src/ files', () => {
        expect(srcFiles.length).toBeGreaterThan(0);
    });

    test('no HTML sink interpolates unescaped dynamic values', () => {
        if (allViolations.length > 0) {
            throw new Error(
                'Unsafe value(s) flowing into HTML-parsing sinks:\n' +
                formatViolations(allViolations) +
                '\n\nUse DOM APIs (textContent, createTextNode, setAttribute) instead of HTML string interpolation.'
            );
        }
        expect(allViolations).toEqual([]);
    });

    test('every ALLOWLIST entry is still needed (no stale entries)', () => {
        const stale = ALLOWLIST
            .map((entry, idx) => ({ entry, idx }))
            .filter(({ idx }) => !allMatchedAllowlist.has(idx))
            .map(({ entry }) => `${entry.file}: ${entry.expr}`);
        expect(stale).toEqual([]);
    });
});

describe('HTML sink scanner self-tests', () => {
    const FAKE_FILE = 'src/components/Example.js';

    test('allows static literals and Constants imports', () => {
        const code = `
            import DomUtils from '../util/DomUtils';
            import { GmailClasses, InbundlyClasses } from '../util/Constants';
            function create(hasUnread) {
                const cls = hasUnread ? GmailClasses.UNREAD : GmailClasses.READ;
                let extra = '';
                if (hasUnread) {
                    extra = InbundlyClasses.BUNDLE_ROW;
                }
                const html = \`<tr class="\${GmailClasses.ROW} \${cls} \${extra}"></tr>\`;
                return DomUtils.htmlToElement(html);
            }
        `;
        expect(scanSource(code, FAKE_FILE, []).violations).toEqual([]);
    });

    test('allows clearing an element with an empty string literal', () => {
        const code = `function clear(el) { el.innerHTML = ''; }`;
        expect(scanSource(code, FAKE_FILE, []).violations).toEqual([]);
    });

    test('rejects PR #80 regression: interpolating label, sender, or href into htmlToElement', () => {
        const code = `
            import DomUtils from '../util/DomUtils';
            function create(displayLabel, sendersText, url) {
                const html = \`<tr><span>\${displayLabel}</span><span>\${sendersText}</span><a href="\${url}">View all</a></tr>\`;
                return DomUtils.htmlToElement(html);
            }
        `;
        const { violations } = scanSource(code, FAKE_FILE, []);
        expect(violations.map(v => v.expr)).toEqual(['displayLabel', 'sendersText', 'url']);
    });

    test('rejects innerHTML, outerHTML, srcdoc, insertAdjacentHTML, createContextualFragment, parseFromString, document.write', () => {
        const code = `
            function bad(el, iframe, range, parser, name) {
                el.innerHTML = \`<span>\${name}</span>\`;
                el.outerHTML = '<div>' + name + '</div>';
                iframe.srcdoc = name;
                el.insertAdjacentHTML('beforeend', \`<p>\${name}</p>\`);
                range.createContextualFragment(name);
                parser.parseFromString(name, 'text/html');
                document.write(name);
            }
        `;
        const { violations } = scanSource(code, FAKE_FILE, []);
        expect(violations.map(v => v.sink)).toEqual([
            '.innerHTML',
            '.outerHTML',
            '.srcdoc',
            '.insertAdjacentHTML',
            '.createContextualFragment',
            '.parseFromString',
            'document.write',
        ]);
    });

    test('rejects let variable reassigned with untrusted data via +=', () => {
        const code = `
            import DomUtils from '../util/DomUtils';
            function bad(sender) {
                let html = '<div>';
                html += sender;
                html += '</div>';
                return DomUtils.htmlToElement(html);
            }
        `;
        const { violations } = scanSource(code, FAKE_FILE, []);
        expect(violations.map(v => v.expr)).toEqual(['sender']);
    });

    test('rejects helper function call interpolated into HTML', () => {
        const code = `
            import DomUtils from '../util/DomUtils';
            function bad(messages) {
                const sendersText = _generateSendersText(messages).join(', ');
                return DomUtils.htmlToElement(\`<span>\${sendersText}</span>\`);
            }
        `;
        const { violations } = scanSource(code, FAKE_FILE, []);
        expect(violations.length).toBe(1);
        expect(violations[0].expr).toContain('_generateSendersText');
    });

    test('rejects shadowed Constants identifier', () => {
        const code = `
            import DomUtils from '../util/DomUtils';
            import { GmailClasses } from '../util/Constants';
            function bad(GmailClasses) {
                return DomUtils.htmlToElement(\`<div class="\${GmailClasses.ROW}"></div>\`);
            }
        `;
        const { violations } = scanSource(code, FAKE_FILE, []);
        expect(violations.map(v => v.expr)).toEqual(['GmailClasses.ROW']);
    });
});
