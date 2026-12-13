-- LINE に載せる画像（段階 2。LINE.md 7 章）。画像そのものは R2 miyosino-line-images に置き、ここには名前だけ残す
-- 適用: npx wrangler d1 migrations apply miyosino-koho --remote --config wrangler.koho.toml
--
-- 「LINE だけ送り直す」ときにも、登録のときに選んだ画像を同じように載せるため。

ALTER TABLE line_notices ADD COLUMN image_ids TEXT NOT NULL DEFAULT '[]';  -- 画像の名前（JSON の配列。R2 の {id}.jpg・{id}-preview.jpg）
