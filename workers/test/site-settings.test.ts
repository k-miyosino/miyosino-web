/**
 * サイト設定（_site-settings.ts。SITE-SETTINGS.md）: 値の読み方と、読めないときに安全な側に倒すこと。
 * kintone のアプリの定義（kintone/site-settings.json）が、コードの設定キー・値と合っていること
 */

import { describe, expect, it } from 'vitest';
import { SITE_SETTINGS, readSiteSettings, toSiteSettings } from '../api/_site-settings';
import definition from '../kintone/site-settings.json';
import { json, silenceConsole, stubFetch } from './helpers';

silenceConsole();

const source = { kintoneDomain: 'example.cybozu.com', kintoneToken: 'settings-token', appId: '160' };
const record = (key: string, value: string) => ({ key: { value: key }, value: { value } });

describe('サイト設定の値', () => {
  it('kintone の値を使う。知らない設定キーは無視する', () => {
    expect(toSiteSettings([record('other', 'ON'), record('line_notice', 'ON')])).toEqual({ lineNotice: 'ON' });
  });

  it('レコードがない・空・決めた値でないときは OFF', () => {
    for (const records of [[], [record('line_notice', '')], [record('line_notice', 'on')]]) {
      expect(toSiteSettings(records)).toEqual({ lineNotice: 'OFF' });
    }
  });
});

describe('kintone から読む', () => {
  it('設定したアプリを、閲覧用のトークンで読む', async () => {
    const calls = stubFetch(() => json({ records: [record('line_notice', 'ON')] }));
    expect(await readSiteSettings(source)).toEqual({ lineNotice: 'ON' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url.pathname).toBe('/k/v1/records.json');
    expect(calls[0].url.searchParams.get('app')).toBe('160');
    expect(new Headers(calls[0].init?.headers).get('X-Cybozu-API-Token')).toBe('settings-token');
  });

  it('アプリが未設定なら、通信せずに OFF', async () => {
    const calls = stubFetch();
    expect(await readSiteSettings(null)).toEqual({ lineNotice: 'OFF' });
    expect(calls).toHaveLength(0);
  });

  it('kintone に断られても、つながらなくても OFF', async () => {
    stubFetch(() => json({ code: 'GAIA_IL23' }, 520));
    expect(await readSiteSettings(source)).toEqual({ lineNotice: 'OFF' });
    stubFetch(() => {
      throw new Error('network');
    });
    expect(await readSiteSettings(source)).toEqual({ lineNotice: 'OFF' });
  });
});

describe('kintone のアプリの定義', () => {
  const options = Object.keys(definition.properties.value.options);

  it('コードの設定が、どれも最初のレコードにあり、値は選択肢にある。最初の値は読めないときの値と同じ', () => {
    for (const { key, values, fallback } of Object.values(SITE_SETTINGS)) {
      const initial = definition.initialRecords.find((r) => r.key.value === key);
      expect(initial?.value.value).toBe(fallback);
      for (const value of values) expect(options).toContain(value);
    }
  });

  it('設定キーは必須・重複禁止。事務員には見せず、削除はだれにもさせない', () => {
    expect(definition.properties.key).toMatchObject({ required: true, unique: true });
    expect(Object.values(definition.rights.clerkGroup)).not.toContain(true);
    expect(definition.rights.adminGroup.recordDeletable).toBe(false);
  });
});
