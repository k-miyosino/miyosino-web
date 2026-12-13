-- 広報ページから出したお知らせと、LINE で送ったかどうかの記録（koho Worker。LINE.md 5-3）
-- 適用: npx wrangler d1 migrations apply miyosino-koho --remote --config wrangler.koho.toml
--
-- LINE の配信は取り消せないので、二重に送らないための記録。kintone のお知らせアプリ（53）には項目を足さない。

CREATE TABLE IF NOT EXISTS line_notices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id TEXT NOT NULL,                 -- kintone のお知らせアプリ（53）のレコード番号
  title TEXT NOT NULL,                     -- LINE に送るタイトル（送り直しにも使う）
  importance TEXT NOT NULL,                -- 必須／推奨／任意
  status TEXT NOT NULL,                    -- skipped（送らない）／pending／sending（送れたか分からない）／sent／failed
  retry_key TEXT NOT NULL,                 -- LINE の X-Line-Retry-Key（同じキーなら LINE は 2 度送らない）
  recipients INTEGER,                      -- 送ったときの、届く友だちのおおよその数
  error TEXT,                              -- 送れなかった理由（画面に出す）
  posted_by TEXT NOT NULL,                 -- 出した人の kintone のログイン名（JWT の sub）
  posted_by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  attempted_at TEXT,                       -- 最後に LINE に送ろうとした日時
  sent_at TEXT,
  sent_by_name TEXT                        -- LINE で送った人（あとから送ったときは、出した人と違うことがある）
);
CREATE INDEX IF NOT EXISTS idx_line_notices_record ON line_notices (record_id);
