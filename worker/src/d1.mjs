const noteFields = 'id, q, at, name, body, created_at';
const BIND_LIMIT = 90;

function chunks(values) {
  const groups = [];
  for (let offset = 0; offset < values.length; offset += BIND_LIMIT) {
    groups.push(values.slice(offset, offset + BIND_LIMIT));
  }
  return groups;
}

export function d1Store(db) {
  const prepare = (sql, args) => db.prepare(sql).bind(...args);
  const all = async (sql, args) => (await prepare(sql, args).all()).results;
  const run = (sql, args) => prepare(sql, args).run();
  const tallyQuery = (group, voterHash) => prepare(
    `SELECT totals.q, totals.option_id, totals.count, ballot.option_id = totals.option_id AS mine
     FROM vote_totals AS totals
     LEFT JOIN votes AS ballot ON ballot.q = totals.q AND ballot.voter_hash = ?
     WHERE totals.q IN (${group.map(() => '?').join(', ')})`,
    [voterHash ?? '', ...group],
  );

  return {
    async tally(questions, voterHash) {
      const groups = await Promise.all(chunks(questions).map(async (group) => (await tallyQuery(group, voterHash).all()).results));
      return groups.flat();
    },
    async castVote({ q, option, voterHash, day, ipHash, overallLimit, newLimit }) {
      try {
        const [, tally] = await db.batch([
          prepare('INSERT INTO cast_vote VALUES (?, ?, ?, ?, ?, ?, ?)', [q, option, voterHash, day, ipHash, overallLimit, newLimit]),
          tallyQuery([q], voterHash),
        ]);
        return tally.results;
      } catch (error) {
        if (String(error.message).includes('vote_quota_exceeded')) return null;
        throw error;
      }
    },
    async takeRate(day, ipHash, action, limit) {
      const row = await db.prepare(`INSERT INTO rate_limits (day, ip_hash, action, count) VALUES (?, ?, ?, 1)
        ON CONFLICT(day, ip_hash, action) DO UPDATE SET count = count + 1 WHERE count < ? RETURNING count`)
        .bind(day, ipHash, action, limit).first();
      return row !== null;
    },
    pruneRates(day) {
      return db.batch([
        prepare('DELETE FROM rate_limits WHERE day < ?', [day]),
        prepare('DELETE FROM new_ballot_limits WHERE day < ?', [day]),
      ]);
    },
    async notes(songs, questions) {
      const bySong = await Promise.all(songs.map(async (song) => {
        const groups = await Promise.all(chunks(questions.get(song)).map((group) => all(
          `SELECT ${noteFields} FROM notes WHERE song = ? AND status = 'approved'
           AND q IN (${group.map(() => '?').join(', ')}) ORDER BY created_at DESC, id DESC LIMIT 100`,
          [song, ...group],
        )));
        return groups.flat().sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id)).slice(0, 100);
      }));
      return bySong.flat();
    },
    addNote({ id, q, song, at, name, body, created_at }) {
      return run(`INSERT INTO notes (id, q, song, at, name, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, q, song, at, name, body, created_at]);
    },
    adminNotes(status, cursor) {
      return all(`SELECT ${noteFields}, status FROM notes WHERE status = ?
                  AND (created_at, id) > (?, ?) ORDER BY created_at, id LIMIT 101`, [status, ...cursor]);
    },
    async moderate(id, status) {
      return (await run('UPDATE notes SET status = ? WHERE id = ?', [status, id])).meta.changes > 0;
    },
  };
}
