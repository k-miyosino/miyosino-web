/**
 * 広報委員のページの kintone のアプリの分け方（kohoMenu.ts）
 */

import { describe, expect, it } from 'vitest';
import { KohoKintoneApp } from '@/types/koho';
import { groupKintoneApps } from './kohoMenu';

const app = (key: string): KohoKintoneApp => ({
  key,
  name: key,
  appId: '1',
  where: '',
  note: '',
  listUrl: `https://example.cybozu.com/k/${key}/`,
  addUrl: `https://example.cybozu.com/k/${key}/edit`,
});

// koho Worker が返す順（workers/api/_koho-catalog.ts）
const ALL = [
  'announcements',
  'circulars',
  'events',
  'greenwellness',
  'minutes',
  'applications',
  'history',
  'places',
].map(app);

const keys = (apps: KohoKintoneApp[]) => apps.map((a) => a.key);

describe('groupKintoneApps', () => {
  it('よく足すもの・ホームページの中身・あまり変えない資料に分ける', () => {
    const grouped = groupKintoneApps(ALL);
    expect(grouped.announcements?.key).toBe('announcements');
    expect(keys(grouped.frequent)).toEqual(['circulars', 'minutes']);
    expect(grouped.events?.key).toBe('events');
    expect(keys(grouped.site)).toEqual(['history', 'places']);
    expect(keys(grouped.memberDocs)).toEqual(['greenwellness', 'applications']);
  });

  it('お知らせは、よく足すものに入れない（専用の画面から出すため）', () => {
    const grouped = groupKintoneApps(ALL);
    expect(keys(grouped.frequent)).not.toContain('announcements');
    expect(keys(grouped.memberDocs)).not.toContain('announcements');
  });

  it('知らないアプリは、あまり変えない資料に出す（見えなくしない）', () => {
    const grouped = groupKintoneApps([...ALL, app('new-app')]);
    expect(keys(grouped.memberDocs)).toContain('new-app');
  });

  it('アプリ ID が分からず Worker が返さなかったものは、ないまま分ける', () => {
    const grouped = groupKintoneApps(
      ALL.filter((a) => a.key !== 'history' && a.key !== 'announcements')
    );
    expect(grouped.announcements).toBeNull();
    expect(keys(grouped.site)).toEqual(['places']);
  });
});
