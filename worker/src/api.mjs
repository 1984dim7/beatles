export const SITE_ORIGIN = 'https://dim7.jp';
const LIMITS = { votes: 60, newBallots: 8, notes: 5 };
const BODY_LIMIT = 12 * 1024;
const VOTER = /^[A-Za-z0-9_-]{20,80}$/;
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const DATE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const STATES = new Set(['pending', 'approved', 'hidden']);
const LINK = /(?:[a-z][a-z0-9+.-]*:\/\/|\b(?:mailto|tel|data|javascript):|\bwww\.|(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+(?:[\p{L}]{2,}|xn--[\w-]+)\b|\b(?:\d{1,3}\.){3}\d{1,3}\b|\blocalhost[:/])/iu;
const encoder = new TextEncoder();

class ApiError extends Error {
  constructor(status, message, headers = {}) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

async function readPayload(request) {
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new ApiError(415, 'Send application/json.');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, 'Invalid JSON body.');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let length = 0;
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > BODY_LIMIT) throw new ApiError(413, 'Request body is too large.');
      text += decoder.decode(value, { stream: true });
    }
    const payload = JSON.parse(text + decoder.decode());
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error();
    return payload;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'Invalid JSON body.');
  } finally {
    reader.releaseLock();
  }
}

function hex(buffer) {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function hashVoter(voter) {
  if (!voter) return null;
  if (typeof voter !== 'string' || !VOTER.test(voter)) throw new ApiError(422, 'Invalid voter ID.');
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(voter)));
}

function validateNote({ at, name = '', body }) {
  if (typeof at !== 'number' || !Number.isFinite(at) || at < 0 ||
      typeof name !== 'string' || [...name].length > 40 || typeof body !== 'string' ||
      [...body].length > 500 || !body.trim() || /\0/.test(name + body) ||
      LINK.test(body.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\u3002\uff61]/gu, '.'))) {
    throw new ApiError(422, 'Check the time, name and note. Links are not allowed.');
  }
  return { at, name: name.trim(), body: body.trim() };
}

function ids(params, key, known) {
  if (!params.has(key)) return [];
  const values = [...new Set(params.get(key).split(','))];
  if (values.some((id) => !known.has(id))) throw new ApiError(404, `Unknown ${key === 'q' ? 'question' : 'song'}.`);
  return values;
}

function tally(questions, qids, rows) {
  const votes = Object.fromEntries(qids.map((id) => [id, {
    total: 0,
    counts: Object.fromEntries(questions.get(id).options.map((option) => [option, 0])),
    mine: null,
  }]));
  for (const { q, option_id, count, mine } of rows) {
    const vote = votes[q];
    if (!Object.hasOwn(vote.counts, option_id)) continue;
    vote.counts[option_id] = count;
    vote.total += count;
    if (mine) vote.mine = option_id;
  }
  return { votes };
}

async function verifyTurnstile(token, secret) {
  if (!secret) return;
  if (typeof token !== 'string' || !token || token.length > 2048) {
    throw new ApiError(403, 'Complete the verification and try again.');
  }
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret, response: token }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new ApiError(503, 'Verification is temporarily unavailable.');
  const result = await response.json();
  if (!result.success || result.hostname !== new URL(SITE_ORIGIN).hostname) {
    throw new ApiError(403, 'Complete the verification and try again.');
  }
}

function adminAllowed(request, secret) {
  const auth = request.headers.get('Authorization') ?? '';
  if (!secret || !auth.startsWith('Bearer ') || auth.length !== secret.length + 7) return false;
  let difference = 0;
  for (let index = 0; index < secret.length; index++) difference |= secret.charCodeAt(index) ^ auth.charCodeAt(index + 7);
  return difference === 0;
}

export function createApi(catalog) {
  const questions = new Map(catalog.map((question) => [question.id, question]));
  const songs = new Map();
  for (const { id, song } of catalog) {
    if (!songs.has(song)) songs.set(song, []);
    songs.get(song).push(id);
  }

  return async function handle(request, store, env, {
    allowedOrigin = SITE_ORIGIN,
    ip = request.headers.get('CF-Connecting-IP'),
    now = new Date(),
  } = {}) {
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
    const origin = request.headers.get('Origin');
    if (origin && origin === allowedOrigin) Object.assign(headers, {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Voter-ID',
      'Access-Control-Max-Age': '600',
    });
    const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {
      status,
      headers: { ...headers, ...extra, 'Content-Type': 'application/json; charset=utf-8' },
    });
    const { pathname: path, searchParams: params } = new URL(request.url);
    const { method } = request;
    const action = path === '/api/votes' ? 'votes' : path === '/api/notes' ? 'notes' : null;
    const admin = /^\/api\/admin\/notes(?:\/([a-f0-9-]+))?$/.exec(path);

    try {
      if (origin && origin !== allowedOrigin) throw new ApiError(403, 'Origin is not allowed.');
      if (!action && !admin) throw new ApiError(404, 'Not found.');
      if (method === 'OPTIONS') return new Response(null, { status: 204, headers });

      if (admin) {
        if (!adminAllowed(request, env.ADMIN_TOKEN)) throw new ApiError(401, 'Unauthorized.', { 'WWW-Authenticate': 'Bearer' });
        if (method === 'GET' && !admin[1]) {
          const status = params.get('status') ?? 'pending';
          const cursor = params.has('after') ? params.get('after').split(',') : ['', ''];
          if (!STATES.has(status) || (params.has('after') && (cursor.length !== 2 || !DATE.test(cursor[0]) || !UUID.test(cursor[1])))) {
            throw new ApiError(422, 'Invalid moderation filter.');
          }
          const notes = await store.adminNotes(status, cursor);
          const page = notes.slice(0, 100);
          const last = page.at(-1);
          return json({ notes: page, next: notes.length > 100 ? `${last.created_at},${last.id}` : null });
        }
        if (method === 'PATCH' && UUID.test(admin[1] ?? '')) {
          const { status } = await readPayload(request);
          if (status !== 'approved' && status !== 'hidden') throw new ApiError(422, 'Choose approved or hidden.');
          if (!(await store.moderate(admin[1], status))) throw new ApiError(404, 'Note not found.');
          return json({ id: admin[1], status });
        }
        throw new ApiError(405, 'Method not allowed.', { Allow: admin[1] ? 'PATCH, OPTIONS' : 'GET, OPTIONS' });
      }

      if (method === 'GET') {
        const songIds = ids(params, 'song', songs);
        if (action === 'notes') {
          if (!songIds.length) throw new ApiError(422, 'Provide a song ID.');
          return json({ notes: await store.notes(songIds, songs) });
        }
        const qids = ids(params, 'q', questions);
        if (!qids.length && !songIds.length) throw new ApiError(422, 'Provide a question or song ID.');
        const voterHash = await hashVoter(request.headers.get('X-Voter-ID'));
        const result = tally(questions, qids, await store.tally(qids, voterHash));
        if (songIds.length) result.notes = await store.notes(songIds, songs);
        return json(result);
      }
      if (method !== 'POST') throw new ApiError(405, 'Method not allowed.', { Allow: 'GET, POST, OPTIONS' });

      const payload = await readPayload(request);
      const question = questions.get(payload.q);
      if (!question) throw new ApiError(404, 'Unknown question.');
      if (typeof payload.voter !== 'string' || !VOTER.test(payload.voter)) throw new ApiError(422, 'Invalid voter ID.');
      if (action === 'votes' && !question.options.includes(payload.option)) throw new ApiError(422, 'Unknown option.');
      const note = action === 'notes' ? validateNote(payload) : null;
      await verifyTurnstile(payload.turnstile, env.TURNSTILE_SECRET);

      if (!env.IP_SALT || !ip) throw new ApiError(503, 'Submissions are temporarily unavailable.');
      const timestamp = now.toISOString();
      const day = timestamp.slice(0, 10);
      const key = await crypto.subtle.importKey('raw', encoder.encode(env.IP_SALT), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const ipHash = hex(await crypto.subtle.sign('HMAC', key, encoder.encode(`${day}\n${ip}`)));
      const rateError = () => {
        const retry = Math.ceil((Date.parse(day) + 86_400_000 - now.getTime()) / 1000);
        return new ApiError(429, 'Daily submission limit reached.', { 'Retry-After': String(retry) });
      };

      if (note) {
        if (!(await store.takeRate(day, ipHash, action, LIMITS.notes))) throw rateError();
        await store.addNote({ ...note, id: crypto.randomUUID(), q: question.id, song: question.song, created_at: timestamp });
        return json({ status: 'pending' }, 201);
      }
      const voterHash = await hashVoter(payload.voter);
      const rows = await store.castVote({
        q: question.id, option: payload.option, voterHash, day, ipHash,
        overallLimit: LIMITS.votes, newLimit: LIMITS.newBallots,
      });
      if (rows === null) throw rateError();
      return json(tally(questions, [question.id], rows));
    } catch (error) {
      if (error instanceof ApiError) return json({ error: error.message }, error.status, error.headers);
      return json({ error: 'Internal server error.' }, 500);
    }
  };
}
