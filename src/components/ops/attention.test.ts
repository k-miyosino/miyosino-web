/**
 * ダッシュボードの「確かめてほしいこと」（attention.ts）: 済んでいないものだけを拾うこと
 */

import { describe, expect, it } from 'vitest';
import { KohoImportLog } from '@/types/koho';
import { importAttention, publishAttention } from './attention';

const now = new Date('2026-12-27T12:00:00Z');
const log = (overrides = {}): KohoImportLog =>
  ({
    listUrl: 'https://example.cybozu.com/k/152/',
    runs: [
      {
        id: '1',
        runAt: '2026-12-27T03:00:00Z',
        result: '成功',
        registered: 1,
        rejected: 0,
        failed: 0,
        errors: '',
        ...overrides,
      },
    ],
  }) as KohoImportLog;

describe('importAttention', () => {
  it('うまくいっていれば何も出さない。記録がないときも出さない', () => {
    expect(importAttention(log(), now, null)).toEqual([]);
    expect(importAttention({ ...log(), runs: [] }, now, null)).toEqual([]);
  });

  it('登録できなかった件数と、止まっていることを知らせる', () => {
    const items = importAttention(
      log({
        result: 'エラーあり',
        rejected: 1,
        failed: 2,
        runAt: '2026-12-20T03:00:00Z',
        errors: '名前が違う\n2 行目',
      }),
      now,
      '/ops/publish'
    );
    expect(items.map((item) => item.id)).toEqual([
      'import-error',
      'import-stale',
    ]);
    expect(items[0].title).toContain('3 件');
    expect(items[0].detail).toBe('名前が違う');
    expect(items[0]).toMatchObject({ href: '/ops/publish', external: false });
  });

  it('結果のページを開けない役割には、kintone の記録へつなぐ', () => {
    const [item] = importAttention(
      log({ result: 'エラーあり', rejected: 1 }),
      now,
      null
    );
    expect(item).toMatchObject({ href: log().listUrl, external: true });
  });
});

describe('publishAttention', () => {
  const row = (id: string, pending: boolean) => ({
    id,
    date: '2026/12/1',
    title: '防災訓練のご案内',
    note: pending ? 'ファイルがありません' : '資料',
    pending,
  });

  it('済んでいないものだけを出す。直せない役割には行き先を付けない', () => {
    const items = publishAttention(
      '配布資料',
      [row('1', true), row('2', false)],
      null
    );
    expect(items).toEqual([
      {
        id: '配布資料-1',
        title: '配布資料: ファイルがありません',
        detail: '防災訓練のご案内・2026/12/1',
        href: null,
        external: false,
      },
    ]);
  });
});
