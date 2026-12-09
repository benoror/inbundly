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
 * One release, one version: package.json, package-lock.json and the shipped
 * dist/manifest.json must agree, or a release goes out with mismatched numbers.
 */

const fs = require('fs');
const path = require('path');

function readJson(file) {
    return JSON.parse(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'));
}

const pkg = readJson('package.json');
const lock = readJson('package-lock.json');
const manifest = readJson(path.join('dist', 'manifest.json'));

test('package-lock.json matches package.json', () => {
    expect(lock.version).toBe(pkg.version);
    expect(lock.packages[''].version).toBe(pkg.version);
});

test('dist/manifest.json ships the package.json version', () => {
    expect(manifest.version).toBe(pkg.version);
});
