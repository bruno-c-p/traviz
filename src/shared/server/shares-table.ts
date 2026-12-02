export const createSharesTableSql = `
  CREATE TABLE IF NOT EXISTS shares (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    marks TEXT NOT NULL,
    created_at TEXT NOT NULL
  )
`;

export const createSharesUserIndexSql =
  "CREATE INDEX IF NOT EXISTS shares_user_id ON shares (user_id)";
