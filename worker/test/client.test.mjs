import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { test } from 'node:test';

const voter = 'visitor_0123456789abcdef';
const q = 'song/verse/low';
const other = 'song/chorus/low';

function form(kind, id) {
  const list = { hidden: false, querySelectorAll: () => [], append() {}, replaceChildren() {} };
  const status = { textContent: '' };
  const document = { createElement: () => ({ dataset: {}, toggleAttribute() {}, querySelector: () => null }) };
  const controls = ['john', 'paul'].map((value) => Object.assign(new EventTarget(), {
    name: 'option', value, type: 'button', tagName: 'BUTTON', textContent: value, disabled: false,
    getAttribute: () => null, setAttribute() {}, toggleAttribute() {}, matches() { return this.disabled; },
    click() { if (!this.disabled) this.dispatchEvent(new Event('click')); },
  }));
  return Object.assign(new EventTarget(), {
    list, status, controls, dataset: { [kind]: id }, ownerDocument: document, setAttribute() {},
    querySelector(selector) { return selector === '[data-vote-status]' ? status : list; },
    querySelectorAll() { return controls; },
  });
}

async function setup(t, history, fetch) {
  const votes = [form('vote', q), form('vote', other)];
  const notes = [form('note', q), form('note', other)];
  const data = new Map([['wtb-voter', voter]]);
  if (history) data.set('wtb-voted:' + voter, JSON.stringify(history));
  const restore = [];
  t.after(() => restore.reverse().forEach((fn) => fn()));
  function install(name, value) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    restore.push(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
  }
  let intersect;
  install('localStorage', { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) });
  install('IntersectionObserver', class {
    constructor(callback, options) {
      assert.equal(options.rootMargin, '200px');
      intersect = callback;
    }
    observe() {}
    unobserve() {}
  });
  install('fetch', fetch);
  install('FormData', class { get() { return null; } has() { return false; } });
  const { initVotes } = await import('../../assets/votes.js?' + t.name);
  const started = initVotes({ querySelectorAll: (selector) => selector.includes('[data-vote]') ? votes : notes }, { apiBase: '.' });
  return { started, votes, notes, intersect, data };
}

test('a first-time visitor skips votes GET and notes load only near the viewport', async (t) => {
  const calls = [];
  const { started, notes, intersect } = await setup(t, null, async (url) => {
    calls.push(url);
    return Response.json({ notes: [] });
  });
  assert.equal(started, undefined);
  assert.deepEqual(calls, []);
  intersect([{ target: notes[0].list, isIntersecting: false }]);
  assert.deepEqual(calls, []);
  intersect([{ target: notes[0].list, isIntersecting: true }]);
  intersect([{ target: notes[1].list, isIntersecting: true }]);
  await tick();
  assert.deepEqual(calls, ['/api/notes?song=song']);
});

test('returning visitors ask only for questions in their saved vote history', async (t) => {
  const { started, votes } = await setup(t, [q, 'unrelated/question/id'], async (url, options) => {
    assert.equal(url, '/api/votes?q=' + encodeURIComponent(q));
    assert.equal(options.headers['X-Voter-ID'], voter);
    return Response.json({ votes: { [q]: { counts: { john: 1 }, mine: 'john' } } });
  });
  await started;
  assert.equal(votes[0].list.hidden, false);
  assert.equal(votes[1].list.hidden, true);
});

test('vote controls lock during the request and unlock after an eight-second timeout', async (t) => {
  const abort = new AbortController();
  t.mock.method(AbortSignal, 'timeout', (ms) => {
    assert.equal(ms, 8000);
    return abort.signal.aborted ? new AbortController().signal : abort.signal;
  });
  const sent = [];
  const { data, votes } = await setup(t, null, (_url, options) => {
    sent.push(JSON.parse(options.body).option);
    if (sent.length === 1) {
      return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason)));
    }
    return Promise.resolve(Response.json({ votes: { [q]: { counts: { paul: 1 }, mine: 'paul' } } }));
  });
  const [john, paul] = votes[0].controls;
  john.click();
  assert.equal(john.disabled, true);
  assert.equal(paul.disabled, true);
  paul.click();
  assert.deepEqual(sent, ['john']);
  abort.abort();
  await tick();
  assert.equal(john.disabled, false);
  assert.equal(paul.disabled, false);
  assert.equal(votes[0].status.textContent, 'Request timed out. Try again.');
  paul.click();
  await tick();
  assert.deepEqual(sent, ['john', 'paul']);
  assert.equal(votes[0].status.textContent, 'Vote saved.');
  assert.deepEqual(JSON.parse(data.get('wtb-voted:' + voter)), [q]);
});
