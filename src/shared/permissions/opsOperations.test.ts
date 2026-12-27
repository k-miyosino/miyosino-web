/**
 * 操作と役割の対応表（opsOperations.ts）。だれに何を開けているかが、気づかないうちに変わらないようにする
 */

import { describe, expect, it } from 'vitest';
import { allowedOperations, canOperate } from './opsOperations';

const MEMBER_OPERATIONS = [
  'announcements',
  'events',
  'circulars',
  'minutes',
  'greenwellness',
  'applications',
];

describe('allowedOperations', () => {
  it('事務員は、お知らせと組合員向けの kintone の登録だけ（ホームページの中身・言葉で頼むは使えない）', () => {
    expect(allowedOperations({ clerk: true })).toEqual(MEMBER_OPERATIONS);
  });

  it('広報委員は、事務員と同じ操作に加えて、ホームページの中身と言葉で頼むも使える', () => {
    expect(allowedOperations({ koho: true })).toEqual([
      ...MEMBER_OPERATIONS,
      'siteContent',
      'siteRequests',
    ]);
  });

  it('システム管理だけ・役割なしでは、どれも使えない', () => {
    expect(allowedOperations({ admin: true })).toEqual([]);
    expect(allowedOperations({})).toEqual([]);
  });
});

describe('canOperate', () => {
  it('印が true のときだけ通す（false・文字列は通さない）', () => {
    expect(canOperate({ clerk: false }, 'announcements')).toBe(false);
    expect(
      canOperate(
        { clerk: 'true' } as unknown as { clerk: boolean },
        'announcements'
      )
    ).toBe(false);
  });
});
