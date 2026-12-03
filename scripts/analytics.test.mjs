import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = ts.transpileModule(readFileSync(new URL('../src/analytics.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const key = 'artevital-consent-v1';

function setup(saved, storageBlocked = false) {
  const handlers = {};
  const scripts = [];
  const deletedCookies = [];
  let stored = saved;
  let reloads = 0;
  const banner = { hidden: true, querySelector: selector => ({ addEventListener: (_, callback) => { handlers[selector] = callback; } }) };
  const window = { location: { hostname: 'artevitalrd.com', reload: () => { reloads++; } }, addEventListener: () => {} };
  const document = {
    querySelector: () => banner,
    querySelectorAll: () => [],
    getElementById: id => scripts.find(script => script.id === id),
    createElement: () => ({}),
    head: { append: script => scripts.push(script) },
    get cookie() { return '_ga=one; _ga_8HC8FWW4CB=two; unrelated=keep'; },
    set cookie(value) { deletedCookies.push(value); },
  };
  const localStorage = {
    getItem: () => { if (storageBlocked) throw Error('blocked'); return stored; },
    setItem: (_, value) => { if (storageBlocked) throw Error('blocked'); stored = value; },
  };
  const context = { window, document, localStorage, exports: {} };
  vm.runInNewContext(source, context);
  context.exports.initAnalytics();
  return { window, banner, scripts, deletedCookies, accept: () => handlers['[data-accept-analytics]'](), decline: () => handlers['[data-reject-analytics]'](), choice: () => JSON.parse(stored), reloads: () => reloads };
}

test('undecided, declined, expired and invalid choices never load Google', () => {
  for (const saved of [null, 'broken', JSON.stringify({ analytics: false, expiresAt: Date.now() + 60000 }), JSON.stringify({ analytics: true, expiresAt: Date.now() - 1 })]) {
    const page = setup(saved);
    assert.equal(page.scripts.length, 0);
    assert.equal(page.window['ga-disable-G-8HC8FWW4CB'], true);
    assert.ok(page.deletedCookies.every(cookie => !cookie.startsWith('unrelated=')));
  }
  const page = setup(null);
  assert.equal(page.banner.hidden, false);
  page.decline();
  assert.equal(page.choice().analytics, false);
  assert.equal(page.scripts.length, 0);
  assert.equal(page.banner.hidden, true);
});

test('accepting loads one correct tag, denies advertising and preserves the choice', () => {
  const page = setup(null);
  page.accept();
  page.accept();
  assert.equal(page.scripts.length, 1);
  assert.equal(page.scripts[0].src, 'https://www.googletagmanager.com/gtag/js?id=G-8HC8FWW4CB');
  assert.equal(page.choice().analytics, true);
  const commands = page.window.dataLayer.map(command => Array.from(command));
  assert.equal(commands[0][2].analytics_storage, 'denied');
  assert.equal(commands[0][2].ad_storage, 'denied');
  assert.equal(commands[0][2].ad_user_data, 'denied');
  assert.equal(commands[0][2].ad_personalization, 'denied');
  assert.equal(commands[1][2].analytics_storage, 'granted');
  assert.equal(commands[3][2].allow_google_signals, false);
  assert.equal(commands[3][2].cookie_expires, 2 * 365 * 24 * 60 * 60);
  assert.equal(setup(JSON.stringify(page.choice())).scripts.length, 1);
});

test('withdrawal disables tracking, clears only Analytics cookies and reloads into a blocked state', () => {
  const page = setup(JSON.stringify({ analytics: true, expiresAt: Date.now() + 60000 }));
  page.decline();
  assert.equal(page.window['ga-disable-G-8HC8FWW4CB'], true);
  assert.equal(page.reloads(), 1);
  assert.ok(page.deletedCookies.some(cookie => cookie.startsWith('_ga_8HC8FWW4CB=;')));
  assert.ok(page.deletedCookies.every(cookie => !cookie.startsWith('unrelated=')));
  assert.equal(setup(JSON.stringify(page.choice())).scripts.length, 0);
  const restricted = setup(null, true);
  restricted.accept();
  assert.equal(restricted.scripts.length, 1);
});
