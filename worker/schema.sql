CREATE TABLE IF NOT EXISTS votes (
  q          TEXT NOT NULL,
  voter_hash TEXT NOT NULL,
  option_id  TEXT NOT NULL,
  PRIMARY KEY (q, voter_hash)
);

CREATE TABLE IF NOT EXISTS notes (
  id         TEXT PRIMARY KEY,
  q          TEXT NOT NULL,
  song       TEXT NOT NULL,
  at         REAL NOT NULL CHECK (at >= 0),
  name       TEXT NOT NULL CHECK (length(name) <= 40),
  body       TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 500),
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'hidden')),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS notes_song ON notes(song, status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS notes_moderation ON notes(status, created_at, id);

CREATE TABLE IF NOT EXISTS rate_limits (
  day       TEXT NOT NULL,
  ip_hash   TEXT NOT NULL,
  action    TEXT NOT NULL CHECK (action IN ('votes', 'notes')),
  count     INTEGER NOT NULL,
  PRIMARY KEY (day, ip_hash, action)
);

CREATE TABLE IF NOT EXISTS vote_totals (
  q         TEXT NOT NULL,
  option_id TEXT NOT NULL,
  count     INTEGER NOT NULL CHECK (count >= 0),
  PRIMARY KEY (q, option_id)
);

INSERT INTO vote_totals (q, option_id, count)
SELECT q, option_id, COUNT(*) FROM votes GROUP BY q, option_id
ON CONFLICT(q, option_id) DO UPDATE SET count = excluded.count;
DROP INDEX IF EXISTS votes_counts;

CREATE TRIGGER IF NOT EXISTS votes_tally_insert AFTER INSERT ON votes
BEGIN
  INSERT INTO vote_totals VALUES (NEW.q, NEW.option_id, 1)
    ON CONFLICT(q, option_id) DO UPDATE SET count = count + 1;
END;

CREATE TRIGGER IF NOT EXISTS votes_tally_update AFTER UPDATE OF option_id ON votes
WHEN NEW.option_id <> OLD.option_id
BEGIN
  UPDATE vote_totals SET count = count - 1 WHERE q = OLD.q AND option_id = OLD.option_id;
  INSERT INTO vote_totals VALUES (NEW.q, NEW.option_id, 1)
    ON CONFLICT(q, option_id) DO UPDATE SET count = count + 1;
END;

CREATE TRIGGER IF NOT EXISTS votes_tally_delete AFTER DELETE ON votes
BEGIN
  UPDATE vote_totals SET count = count - 1 WHERE q = OLD.q AND option_id = OLD.option_id;
END;

CREATE TABLE IF NOT EXISTS new_ballot_limits (
  day     TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  q       TEXT NOT NULL,
  count   INTEGER NOT NULL,
  PRIMARY KEY (day, ip_hash, q)
);

-- The view provides a write entry point. Only the short-lived rate tables retain the IP hash.
CREATE VIEW IF NOT EXISTS cast_vote (q, option_id, voter_hash, day, ip_hash, overall_limit, new_limit)
AS SELECT NULL, NULL, NULL, NULL, NULL, NULL, NULL WHERE 0;

CREATE TRIGGER IF NOT EXISTS cast_vote_write INSTEAD OF INSERT ON cast_vote
WHEN NOT EXISTS (
  SELECT 1 FROM votes WHERE q = NEW.q AND voter_hash = NEW.voter_hash AND option_id = NEW.option_id
)
BEGIN
  SELECT RAISE(ABORT, 'vote_quota_exceeded') WHERE
    (SELECT count FROM rate_limits WHERE day = NEW.day AND ip_hash = NEW.ip_hash AND action = 'votes') >= NEW.overall_limit;

  SELECT RAISE(ABORT, 'vote_quota_exceeded') WHERE
    NOT EXISTS (SELECT 1 FROM votes WHERE q = NEW.q AND voter_hash = NEW.voter_hash)
    AND (SELECT count FROM new_ballot_limits WHERE day = NEW.day AND ip_hash = NEW.ip_hash AND q = NEW.q) >= NEW.new_limit;

  INSERT INTO new_ballot_limits (day, ip_hash, q, count)
  SELECT NEW.day, NEW.ip_hash, NEW.q, 1
    WHERE NOT EXISTS (SELECT 1 FROM votes WHERE q = NEW.q AND voter_hash = NEW.voter_hash)
  ON CONFLICT(day, ip_hash, q) DO UPDATE SET count = count + 1;

  INSERT INTO rate_limits (day, ip_hash, action, count) VALUES (NEW.day, NEW.ip_hash, 'votes', 1)
  ON CONFLICT(day, ip_hash, action) DO UPDATE SET count = count + 1;

  INSERT INTO votes (q, option_id, voter_hash) VALUES (NEW.q, NEW.option_id, NEW.voter_hash)
  ON CONFLICT(q, voter_hash) DO UPDATE SET option_id = excluded.option_id;
END;
