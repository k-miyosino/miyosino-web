/**
 * 組合運用ページの役割（opsRoles.ts）: JWT の印から役割を並べる・パスから役割のページを探す
 */

import { describe, expect, it } from 'vitest';
import {
  OPS_ROLES,
  findOperationForPath,
  findRoleForPath,
  rolesFromFlags,
} from './opsRoles';

describe('rolesFromFlags', () => {
  it('持っている役割だけを、決まった順に並べる', () => {
    expect(
      rolesFromFlags({ clerk: true, koho: true, admin: true }).map((r) => r.id)
    ).toEqual(['clerk', 'koho', 'it']);
    expect(
      rolesFromFlags({ clerk: false, koho: true, admin: false }).map(
        (r) => r.id
      )
    ).toEqual(['koho']);
  });

  it('IT委員はシステム管理グループ（admin）で判定する', () => {
    expect(
      rolesFromFlags({ clerk: false, koho: false, admin: true }).map(
        (r) => r.id
      )
    ).toEqual(['it']);
  });

  it('役割がなければ空', () => {
    expect(rolesFromFlags({ clerk: false, koho: false, admin: false })).toEqual(
      []
    );
  });
});

describe('findRoleForPath', () => {
  it('役割のページと、その下のパスを見分ける（末尾の「/」は無視する）', () => {
    expect(findRoleForPath('/ops/office/')?.id).toBe('clerk');
    expect(findRoleForPath('/ops/koho')?.id).toBe('koho');
    expect(findRoleForPath('/ops/it/detail/')?.id).toBe('it');
  });

  it('ダッシュボードや、名前の前の方だけが同じパスは役割のページではない', () => {
    expect(findRoleForPath('/ops/')).toBeUndefined();
    expect(findRoleForPath('/ops')).toBeUndefined();
    expect(findRoleForPath('/ops/officers')).toBeUndefined();
  });

  it('役割のページはどれも /ops/ の下にある', () => {
    for (const role of OPS_ROLES) {
      expect(role.href.startsWith('/ops/')).toBe(true);
    }
  });
});

describe('findOperationForPath', () => {
  it('お知らせを出すページだけを見分ける', () => {
    expect(findOperationForPath('/ops/notice/')?.id).toBe('announcements');
    expect(findOperationForPath('/ops/notices')).toBeUndefined();
    expect(findOperationForPath('/ops/koho')).toBeUndefined();
  });
});
