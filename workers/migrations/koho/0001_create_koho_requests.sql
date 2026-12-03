-- 広報ページの「言葉で頼む」の依頼の記録（koho Worker。KOHO.md 5 章）
-- 適用: npx wrangler d1 migrations apply miyosino-koho --remote --config wrangler.koho.toml
--
-- 依頼の本文は PR にも載る（リポジトリは公開されている）。依頼した人の名前は PR には書かず、ここにだけ残す。

CREATE TABLE IF NOT EXISTS koho_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  month TEXT NOT NULL,                      -- 依頼した月（日本時間の 'YYYY-MM'）。月の上限を数える
  page TEXT NOT NULL,                       -- 直すページ（_koho-requests.ts の KOHO_PAGES の key）
  body TEXT NOT NULL,                       -- 依頼の本文
  requested_by TEXT NOT NULL,               -- 依頼した人の kintone のログイン名（JWT の sub）
  requested_by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'received',  -- received（受付）／pr_open／merged／closed／failed（GitHub に渡せなかった）
  pr_number INTEGER,
  pr_url TEXT
);
CREATE INDEX IF NOT EXISTS idx_koho_requests_month ON koho_requests (month);
