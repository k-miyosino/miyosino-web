/**
 * JWT_SECRET を使う Worker の一覧を、wrangler.*.toml とそのコードから見つける。
 * 一覧を手で持たないので、Worker を足しても直し忘れがない（rotate-jwt-secret.mjs が使う。テストは workers/test/jwt-workers.test.ts）
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * @param {string} workersDir workers/ のフォルダ
 * @returns {{ config: string; name: string }[]} config は wrangler.<名前>.toml、name は miyosino- の後ろ（名前の順）
 */
export function jwtWorkers(workersDir) {
  return readdirSync(workersDir)
    .filter((file) => /^wrangler\..+\.toml$/.test(file))
    .map((config) => {
      const toml = readFileSync(join(workersDir, config), 'utf8');
      const name = /^name\s*=\s*"miyosino-([^"]+)"/m.exec(toml)?.[1];
      const main = /^main\s*=\s*"([^"]+)"/m.exec(toml)?.[1];
      if (!name || !main) return null;
      const code = readFileSync(join(workersDir, main), 'utf8');
      return /\benv\.JWT_SECRET\b/.test(code) ? { config, name } : null;
    })
    .filter((worker) => worker !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * .dev.vars の中身の JWT_SECRET の行を、新しい値に書き換える（行がなければ末尾に足す）。
 * ほかの行はそのまま残す
 */
export function replaceJwtSecretLine(text, secret) {
  const line = `JWT_SECRET=${secret}`;
  // 置き換えは関数で渡す（文字列で渡すと、値の中の $& などが置き換えの記号として扱われる）
  if (/^JWT_SECRET=.*$/m.test(text)) return text.replace(/^JWT_SECRET=.*$/m, () => line);
  return `${text}${text === '' || text.endsWith('\n') ? '' : '\n'}${line}\n`;
}
