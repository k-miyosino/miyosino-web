/**
 * office Worker の API トークンの読み方と、通信ごとに送るトークンの選び方（_office-tokens.ts・OFFICE.md 0-6）。
 * kintone は、1 回の通信につないだトークンが 10 個以上だと断る（GAIA_TM13）ので、要るアプリのトークンだけを送る。
 */

import { describe, expect, it } from 'vitest';
import { parseApiTokens, selectApiToken } from '../api/_office-tokens';

describe('KINTONE_API_TOKEN_OFFICE の読み方', () => {
  it('「アプリ ID:トークン」の形なら、アプリごとに分ける（前後の空白・空の項目は無視）', () => {
    const tokens = parseApiTokens(' 40:aaa, 44:bbb,,151:ccc ');
    expect(tokens).toEqual({ kind: 'byApp', tokens: new Map([['40', 'aaa'], ['44', 'bbb'], ['151', 'ccc']]) });
  });

  it('前の形（トークンだけ）なら、全部をつないだまま送る', () => {
    expect(parseApiTokens('aaa, bbb')).toEqual({ kind: 'all', header: 'aaa,bbb' });
  });

  it('形が混ざっている・おかしい・同じアプリが 2 回あるなら投げる。ことばにトークンを入れない', () => {
    for (const raw of ['40:aaa,bbb', '40:aa a', 'x:aaa', '40:aaa,40:bbb']) {
      expect(() => parseApiTokens(raw)).toThrow(/KINTONE_API_TOKEN_OFFICE/);
      try {
        parseApiTokens(raw);
      } catch (error) {
        expect(String(error)).not.toMatch(/aaa|bbb/);
      }
    }
  });
});

describe('送るトークンの選び方', () => {
  const tokens = parseApiTokens('40:t40,44:t44,96:t96,151:t151');

  it('要るアプリのトークンだけを、重ねずにつなぐ', () => {
    expect(selectApiToken(tokens, ['44'])).toBe('t44');
    expect(selectApiToken(tokens, ['151', '40', '151', ''])).toBe('t151,t40');
  });

  it('要るアプリのトークンがなければ、そのアプリ ID を出して投げる', () => {
    expect(() => selectApiToken(tokens, ['44', '118'])).toThrow('app 118 のトークンがありません');
  });

  it('前の形なら、どのアプリでも全部を送る', () => {
    expect(selectApiToken(parseApiTokens('aaa,bbb'), ['999'])).toBe('aaa,bbb');
  });
});
