import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createApi, SITE_ORIGIN } from '../src/api.mjs';
import { normalizeCatalog } from '../src/catalog.mjs';
import { d1Store } from '../src/d1.mjs';

const catalog = normalizeCatalog(JSON.parse(await readFile(new URL('../questions.fixture.json', import.meta.url))));
const schema = await readFile(new URL('../schema.sql', import.meta.url), 'utf8');
const [{ id: q, song }] = catalog;
const q2 = `${song}/chorus/low`;
catalog.push({ ...catalog[0], id: q2 });
const query = new URLSearchParams({ q });
const voter = 'voter_0123456789abcdef';
const stranger = 'voter_1123456789abcdef';
const auth = { Authorization: 'Bearer test-admin-token' };
const note = { q, voter, at: 20.5, name: 'Listener', body: 'I hear a softer voice here.' };

function setup(t) {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  t.after(() => db.close());
  const calls = [];
  let failBatchRead = false;
  const store = d1Store({
    async batch(statements) {
      db.exec('BEGIN');
      try {
        const results = statements.map(({ execute }, index) => {
          if (failBatchRead && index === 1) throw new Error('Injected tally failure');
          return execute();
        });
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    prepare(sql) {
      return {
        bind(...values) {
          calls.push({ sql, values });
          const statement = db.prepare(sql);
          return {
            execute: () => statement.columns().length ? { results: statement.all(...values) } : { meta: statement.run(...values) },
            all: async () => ({ results: statement.all(...values) }),
            first: async () => statement.get(...values) ?? null,
            run: async () => ({ meta: statement.run(...values) }),
          };
        },
      };
    },
  });
  const handle = createApi(catalog);
  function request(path, { method = 'GET', payload, origin = SITE_ORIGIN, headers, now, ip = '192.0.2.1', env } = {}) {
    return handle(new Request(`https://api.example.test${path}`, {
      method,
      headers: { ...(origin ? { Origin: origin } : {}), ...(payload ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: payload ? JSON.stringify(payload) : undefined,
    }), store, { IP_SALT: 'test-salt', ADMIN_TOKEN: 'test-admin-token', ...env }, { ip, now });
  }
  return { db, request, store, calls, failNextTally: () => { failBatchRead = true; } };
}

function post(request, path, payload, extra = {}) {
  return request(`/api/${path}`, { method: 'POST', payload, ...extra });
}

test('votes start at zero, re-voting replaces the old option and voter lookup is private', async (t) => {
  const { db, request } = setup(t);
  const get = (id) => request(`/api/votes?${query}`, { headers: id ? { 'X-Voter-ID': id } : {} });
  const vote = (option, id = voter) => post(request, 'votes', { q, option, voter: id });
  assert.deepEqual((await (await get()).json()).votes[q], { total: 0, counts: { john: 0, paul: 0, 'cant-tell': 0 }, mine: null });
  assert.equal((await vote('john')).status, 200);
  assert.equal((await vote('john')).status, 200);
  assert.equal((await vote('paul')).status, 200);
  assert.equal((await vote('cant-tell', stranger)).status, 200);
  assert.deepEqual((await (await get(voter)).json()).votes[q], { total: 2, counts: { john: 0, paul: 1, 'cant-tell': 1 }, mine: 'paul' });
  assert.equal((await (await get()).json()).votes[q].mine, null);
  assert.equal((await (await get(stranger)).json()).votes[q].mine, 'cant-tell');
  const hashes = db.prepare('SELECT voter_hash FROM votes').all().map(({ voter_hash }) => voter_hash);
  assert.equal(hashes.length, 2);
  assert.ok(hashes.every((hash) => /^[a-f0-9]{64}$/.test(hash) && hash !== voter));
});

test('invalid votes and notes are rejected before consuming quota', async (t) => {
  const { db, request } = setup(t);
  assert.equal((await post(request, 'votes', { q, option: 'other', voter })).status, 422);
  assert.equal((await post(request, 'votes', { q, option: 'john', voter: 'x' })).status, 422);
  for (const fields of [
    { body: ' ' }, { body: 'x'.repeat(501) }, { name: 'x'.repeat(41) }, { at: -1 }, { at: '0:25' },
    { body: 'Try https://example.org' }, { body: 'Try www.example.org' }, { body: 'Try example.org/a' },
    { body: 'Try example。org/a' }, { body: 'Try h\u200bttps://example.org' }, { body: 'Try mailto:name@example.org' },
  ]) {
    assert.equal((await post(request, 'notes', { ...note, ...fields })).status, 422, JSON.stringify(fields));
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM rate_limits').get().n, 0);
  assert.equal((await request('/api/notes', { method: 'POST' })).status, 415);
  assert.equal((await request('/api/notes', { method: 'POST', payload: [] })).status, 400);
  assert.equal((await post(request, 'notes', { ...note, body: '📝'.repeat(500), name: 'x'.repeat(40), at: 0 })).status, 201);
});

test('unknown questions and songs cannot be read or written', async (t) => {
  const { request } = setup(t);
  assert.equal((await request('/api/votes?q=missing%2Fverse%2Flow')).status, 404);
  assert.equal((await request('/api/notes?song=missing')).status, 404);
  assert.equal((await post(request, 'votes', { q: "x' OR 1=1", option: 'john', voter })).status, 404);
  assert.equal((await post(request, 'notes', { ...note, q: 'missing/verse/low' })).status, 404);
});

test('the IP quota is atomic, separate by action, and rotates at UTC midnight', async (t) => {
  const { db, request, store } = setup(t);
  const now = new Date('2026-12-28T23:59:58.000Z');
  const attempts = await Promise.all(Array.from({ length: 8 }, () => post(request, 'notes', note, { now })));
  assert.equal(attempts.filter(({ status }) => status === 201).length, 5);
  const blocked = attempts.filter(({ status }) => status === 429);
  assert.equal(blocked.length, 3);
  assert.ok(blocked.every((result) => result.headers.get('Retry-After') === '2'));
  assert.equal((await post(request, 'votes', { q, voter, option: 'john' }, { now })).status, 200);
  assert.equal((await post(request, 'notes', note, { now, ip: '192.0.2.2' })).status, 201);
  assert.equal((await post(request, 'notes', note, { now: new Date('2026-12-29T00:00:00.000Z') })).status, 201);
  const hashes = db.prepare('SELECT day, ip_hash FROM rate_limits WHERE action = ?').all('notes');
  assert.equal(new Set(hashes.map(({ ip_hash }) => ip_hash)).size, 3);
  assert.ok(hashes.every(({ ip_hash }) => /^[a-f0-9]{64}$/.test(ip_hash)));
  await store.pruneRates('2026-12-29');
  assert.equal(db.prepare('SELECT count(*) AS n FROM rate_limits').get().n, 1);
});

test('only approved notes reach public endpoints and a bearer token is required to moderate', async (t) => {
  const { request } = setup(t);
  const notes = `/api/notes?song=${song}`;
  const admin = '/api/admin/notes';
  const created = await post(request, 'notes', note);
  assert.equal(created.status, 201);
  assert.deepEqual(await created.json(), { status: 'pending' });
  assert.deepEqual(await (await request(notes)).json(), { notes: [] });
  assert.equal((await request(admin)).status, 401);
  assert.equal((await request(admin, { headers: { Authorization: 'Bearer bad' } })).status, 401);
  const listed = await (await request(admin, { headers: auth, origin: null })).json();
  const [pending] = listed.notes;
  assert.equal(pending.status, 'pending');
  assert.equal(listed.next, null);
  const patch = (status, headers = auth) => request(`${admin}/${pending.id}`, { method: 'PATCH', payload: { status }, headers });
  assert.equal((await patch('approved', {})).status, 401);
  assert.equal((await patch('pending')).status, 422);
  assert.equal((await patch('approved')).status, 200);
  const { status, ...publicNote } = pending;
  assert.deepEqual(Object.keys(publicNote).sort(), ['at', 'body', 'created_at', 'id', 'name', 'q']);
  assert.deepEqual(await (await request(notes)).json(), { notes: [publicNote] });
  const batch = await (await request(`/api/votes?${query}&song=${song}`)).json();
  assert.deepEqual(batch.notes, [publicNote]);
  assert.equal(batch.votes[q].total, 0);
  assert.equal((await patch('hidden')).status, 200);
  assert.deepEqual(await (await request(notes)).json(), { notes: [] });
  assert.equal((await (await request(`${admin}?status=hidden`, { headers: auth })).json()).notes.length, 1);
});

test('only the production origin receives CORS permission', async (t) => {
  const { request } = setup(t);
  const path = `/api/votes?${query}`;
  const preflight = await request(path, { method: 'OPTIONS' });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), SITE_ORIGIN);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /X-Voter-ID/i);
  for (const origin of ['https://dim7.jp.example.test', 'http://localhost:8000', 'null']) {
    const denied = await request(path, { method: 'OPTIONS', origin });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal((await post(request, 'votes', { q, option: 'john', voter }, { origin })).status, 403);
  }
  const withoutOrigin = await request(path, { origin: null });
  assert.equal(withoutOrigin.status, 200);
  assert.equal(withoutOrigin.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(withoutOrigin.headers.get('Cache-Control'), 'no-store');
});

test('a configured Turnstile secret requires a token and a valid production hostname', async (t) => {
  const { request } = setup(t);
  const env = { TURNSTILE_SECRET: 'test-turnstile-secret' };
  assert.equal((await post(request, 'notes', note, { env })).status, 403);
  const verification = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(url, /^https:\/\/challenges\.cloudflare\.com\//);
    assert.equal(options.body.has('remoteip'), false);
    return Response.json({ success: true, hostname: 'example.test' });
  });
  assert.equal((await post(request, 'notes', { ...note, turnstile: 'token' }, { env })).status, 403);
  assert.equal(verification.mock.callCount(), 1);
  verification.mock.mockImplementation(async () => Response.json({ success: true, hostname: 'dim7.jp' }));
  assert.equal((await post(request, 'notes', { ...note, turnstile: 'token' }, { env })).status, 201);
});

test('the ballot quota caps concurrent first votes per question and permits re-votes', async (t) => {
  const { request, db, store } = setup(t);
  const now = new Date('2026-12-28T23:59:58Z');
  const cast = (id, option = 'john', question = q, extra = {}) => post(request, 'votes',
    { q: question, option, voter: `voter_0123456789abc_${id}` }, { now, ...extra });
  const results = await Promise.all(Array.from({ length: 12 }, (_, id) => cast(id)));
  const accepted = results.findIndex(({ status }) => status === 200);
  const denied = results.findIndex(({ status }) => status === 429);
  assert.equal(results.filter(({ status }) => status === 200).length, 8);
  assert.equal(results.filter(({ status }) => status === 429).length, 4);
  assert.equal((await cast(accepted, 'paul')).status, 200);
  assert.equal(db.prepare('SELECT count FROM new_ballot_limits WHERE q = ?').get(q).count, 8);
  assert.equal((await cast(denied, 'john', q2)).status, 200);
  assert.equal((await cast(denied, 'john', q, { ip: '192.0.2.2' })).status, 200);
  assert.equal((await cast(99, 'john', q, { now: new Date('2026-12-29T00:00Z') })).status, 200);
  await store.pruneRates('2026-12-29');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM new_ballot_limits').get().n, 1);
});

test('identical retries use no quota and succeed even when the overall quota is full', async (t) => {
  const { request, db } = setup(t);
  const cast = (option) => post(request, 'votes', { q, voter, option });
  assert.equal((await cast('john')).status, 200);
  assert.equal((await cast('john')).status, 200);
  assert.equal(db.prepare("SELECT count FROM rate_limits WHERE action = 'votes'").get().count, 1);
  db.exec("UPDATE rate_limits SET count = 60 WHERE action = 'votes'");
  assert.equal((await cast('john')).status, 200);
  assert.equal((await cast('paul')).status, 429);
  assert.equal(db.prepare('SELECT count FROM new_ballot_limits').get().count, 1);
  assert.equal(db.prepare("SELECT count FROM rate_limits WHERE action = 'votes'").get().count, 60);
});

test('a failed tally rolls back the ballot, counters and quota in the same batch', async (t) => {
  const { request, db, failNextTally } = setup(t);
  failNextTally();
  assert.equal((await post(request, 'votes', { q, option: 'john', voter })).status, 500);
  for (const table of ['votes', 'vote_totals', 'rate_limits', 'new_ballot_limits']) {
    assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n, 0);
  }
});

test('tallies use indexed counters and an indexed single-ballot lookup', async (t) => {
  const { request, db, calls } = setup(t);
  assert.equal((await post(request, 'votes', { q, option: 'john', voter })).status, 200);
  assert.equal((await post(request, 'votes', { q, option: 'paul', voter })).status, 200);
  db.exec(schema);
  const response = await request(`/api/votes?${query}`, { headers: { 'X-Voter-ID': voter } });
  assert.deepEqual((await response.json()).votes[q], { total: 1, counts: { john: 0, paul: 1, 'cant-tell': 0 }, mine: 'paul' });
  const { sql, values } = calls.at(-1);
  const plan = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...values).map(({ detail }) => detail);
  assert.ok(plan.some((detail) => /SEARCH totals .*q=\?/.test(detail)), plan.join('\n'));
  assert.ok(plan.some((detail) => /SEARCH ballot .*q=\? AND voter_hash=\?/.test(detail)), plan.join('\n'));
  db.exec('DELETE FROM votes');
  assert.equal(db.prepare('SELECT SUM(count) AS n FROM vote_totals').get().n, 0);
});
