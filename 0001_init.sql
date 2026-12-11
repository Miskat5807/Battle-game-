CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  player1_token TEXT NOT NULL,
  player1_name TEXT NOT NULL,
  player2_token TEXT,
  player2_name TEXT,
  state TEXT NOT NULL CHECK (state IN ('waiting', 'choosing', 'playing', 'finished')),
  secret1 INTEGER,
  secret2 INTEGER,
  turn_player INTEGER,
  winner_player INTEGER,
  history TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rooms_waiting ON rooms(state, created_at);
