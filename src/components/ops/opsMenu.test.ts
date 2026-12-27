/**
 * 組合運用ページの左のメニュー（opsMenu.ts）: 使える操作からメニューを決める・パスからメニューを探す
 */

import { describe, expect, it } from 'vitest';
import { allowedOperations } from '@/shared/permissions/opsOperations';
import {
  OPS_MENU,
  findMenuForPath,
  menuForOperations,
  roleLabels,
} from './opsMenu';

const labels = (flags: Parameters<typeof allowedOperations>[0]) =>
  menuForOperations(allowedOperations(flags)).map((item) => item.label);

describe('menuForOperations', () => {
  it('使える仕事だけを、決まった順に並べる', () => {
    expect(labels({ clerk: true })).toEqual([
      '組合員への発信',
      '台帳の管理',
      '引落の状況',
    ]);
    expect(labels({ koho: true })).toEqual([
      '組合員への発信',
      'ホームページの編集',
    ]);
    expect(labels({ admin: true })).toEqual(['システム管理']);
    expect(labels({ clerk: true, koho: true, admin: true })).toEqual(
      OPS_MENU.map((item) => item.label)
    );
    expect(labels({})).toEqual([]);
  });
});

describe('findMenuForPath', () => {
  it('メニューのページと、その下のパスを見分ける（末尾の「/」は無視する）', () => {
    expect(findMenuForPath('/ops/office/')?.label).toBe('台帳の管理');
    expect(findMenuForPath('/ops/publish')?.label).toBe('組合員への発信');
    expect(findMenuForPath('/ops/notice/')?.label).toBe('組合員への発信');
    expect(findMenuForPath('/ops/it/detail/')?.label).toBe('システム管理');
  });

  it('ダッシュボードや、名前の前の方だけが同じパスはメニューのページではない', () => {
    expect(findMenuForPath('/ops/')).toBeUndefined();
    expect(findMenuForPath('/ops')).toBeUndefined();
    expect(findMenuForPath('/ops/officers')).toBeUndefined();
    expect(findMenuForPath('/ops/notices')).toBeUndefined();
  });

  it('どのページも /ops/ の下にある', () => {
    for (const item of OPS_MENU) {
      expect(item.href.startsWith('/ops/')).toBe(true);
    }
  });
});

describe('roleLabels', () => {
  it('持っている役割の名前を並べる', () => {
    expect(roleLabels({ clerk: true, admin: true })).toEqual([
      '事務員',
      'システム管理',
    ]);
    expect(roleLabels({})).toEqual([]);
  });
});
