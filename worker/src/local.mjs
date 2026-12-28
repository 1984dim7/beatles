import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const fields = ({ id, q, at, name, body, created_at }) => ({ id, q, at, name, body, created_at });
const byTime = (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);

function tallyRows(votes, questions, voterHash) {
  const wanted = new Set(questions);
  const counts = new Map();
  for (const { q, option_id, voter_hash } of votes) {
    if (!wanted.has(q)) continue;
    const key = `${q}\n${option_id}`;
    if (!counts.has(key)) counts.set(key, { q, option_id, count: 0, mine: false });
    const row = counts.get(key);
    row.count++;
    row.mine ||= voterHash === voter_hash;
  }
  return [...counts.values()];
}

function pruneRates(data, day) {
  data.rates = data.rates.filter((row) => row.day >= day);
  data.newBallots = (data.newBallots ?? []).filter((row) => row.day >= day);
}

export function localStore(file) {
  let pending = Promise.resolve();
  const load = () => readFile(file, 'utf8').then(JSON.parse).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return { votes: [], notes: [], rates: [] };
  });
  const read = async (operation) => {
    await pending;
    return operation(await load());
  };
  function write(operation) {
    const next = pending.then(async () => {
      const data = await load();
      const result = operation(data);
      await mkdir(dirname(file), { recursive: true });
      const temp = `${file}.${process.pid}.${randomBytes(8).toString('hex')}.tmp`;
      try {
        await writeFile(temp, JSON.stringify(data), { mode: 0o600, flag: 'wx' });
        await rename(temp, file);
      } finally {
        await unlink(temp).catch(() => {});
      }
      return result;
    });
    pending = next.catch(() => {});
    return next;
  }

  return {
    salt: () => read((data) => data.salt).then((salt) => salt ?? write((data) => (data.salt ??= randomBytes(32).toString('hex')))),
    tally: (questions, voterHash) => read(({ votes }) => tallyRows(votes, questions, voterHash)),
    castVote: ({ q, option, voterHash, day, ipHash, overallLimit, newLimit }) => write((data) => {
      const { votes } = data;
      const vote = votes.find((row) => row.q === q && row.voter_hash === voterHash);
      if (vote?.option_id === option) return tallyRows(votes, [q], voterHash);

      pruneRates(data, day);
      const overall = data.rates.find((row) => row.day === day && row.ip_hash === ipHash && row.action === 'votes');
      const perQuestion = data.newBallots.find((row) => row.day === day && row.ip_hash === ipHash && row.q === q);
      if ((overall?.count ?? 0) >= overallLimit || (!vote && (perQuestion?.count ?? 0) >= newLimit)) return null;

      if (overall) overall.count++;
      else data.rates.push({ day, ip_hash: ipHash, action: 'votes', count: 1 });
      if (vote) vote.option_id = option;
      else {
        if (perQuestion) perQuestion.count++;
        else data.newBallots.push({ day, ip_hash: ipHash, q, count: 1 });
        votes.push({ q, option_id: option, voter_hash: voterHash });
      }
      return tallyRows(votes, [q], voterHash);
    }),
    takeRate: (day, ip_hash, action, limit) => write((data) => {
      pruneRates(data, day);
      const rate = data.rates.find((row) => row.day === day && row.ip_hash === ip_hash && row.action === action);
      if (!rate) data.rates.push({ day, ip_hash, action, count: 1 });
      else if (rate.count >= limit) return false;
      else rate.count++;
      return true;
    }),
    notes: (songs, questions) => read(({ notes }) => songs.flatMap((song) => {
      const allowed = new Set(questions.get(song));
      return notes.filter((note) => note.status === 'approved' && note.song === song && allowed.has(note.q))
        .sort((a, b) => byTime(b, a)).slice(0, 100).map(fields);
    })),
    addNote: (note) => write(({ notes }) => notes.push({ ...note, status: 'pending' })),
    adminNotes: (status, [created_at, id]) => read(({ notes }) => notes
      .filter((note) => note.status === status && byTime(note, { created_at, id }) > 0)
      .sort(byTime).slice(0, 101).map((note) => ({ ...fields(note), status: note.status }))),
    moderate: (id, status) => write(({ notes }) => {
      const note = notes.find((entry) => entry.id === id);
      if (!note) return false;
      note.status = status;
      return true;
    }),
  };
}
