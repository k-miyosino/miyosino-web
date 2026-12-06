/**
 * JWT_SECRET を入れるスクリプト（scripts/rotate-jwt-secret.mjs）が使う計算:
 * 入れる Worker の見つけ方と、.dev.vars の書き換え。値を入れる本体（wrangler を呼ぶところ）は動かさない
 */

import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { JWT_WORKERS } from '../api/_ops-catalog';
import { jwtWorkers, replaceJwtSecretLine } from '../scripts/_jwt-workers.mjs';

describe('jwtWorkers', () => {
  it('コードが JWT_SECRET を読む Worker をすべて見つけ、運用ダッシュボードの一覧（JWT_WORKERS）と同じになる', () => {
    const found = jwtWorkers(join(__dirname, '..'));
    expect(found.map((w) => w.name)).toEqual([...JWT_WORKERS].sort((a, b) => a.localeCompare(b)));
    for (const w of found) expect(w.config).toMatch(/^wrangler\.[a-z0-9-]+\.toml$/);
  });

  it('JWT_SECRET を読まない Worker（あゆみ・周辺施設など）は入れない', () => {
    const names = jwtWorkers(join(__dirname, '..')).map((w) => w.name);
    expect(names).not.toContain('history-api');
    expect(names).not.toContain('places-api');
    expect(names).not.toContain('contact-api');
  });
});

describe('replaceJwtSecretLine', () => {
  it('JWT_SECRET の行だけを書き換え、ほかの行（コメントも）は残す', () => {
    const before = '# メモ\nKINTONE_DOMAIN=example.cybozu.com\nJWT_SECRET=old\n# JWT_SECRET=commented\nX=1\n';
    expect(replaceJwtSecretLine(before, 'new')).toBe(
      '# メモ\nKINTONE_DOMAIN=example.cybozu.com\nJWT_SECRET=new\n# JWT_SECRET=commented\nX=1\n'
    );
  });

  it('行がなければ末尾に足す（最後に改行がなくても）', () => {
    expect(replaceJwtSecretLine('X=1', 'new')).toBe('X=1\nJWT_SECRET=new\n');
    expect(replaceJwtSecretLine('', 'new')).toBe('JWT_SECRET=new\n');
  });

  it('値に $ や / が入っていても、そのまま入れる', () => {
    expect(replaceJwtSecretLine('JWT_SECRET=old\n', 'a$&b/c+=')).toBe('JWT_SECRET=a$&b/c+=\n');
  });
});
