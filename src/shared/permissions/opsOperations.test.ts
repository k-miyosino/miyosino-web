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
  it('事務員は、組合員への発信・台帳・引落の状況（ホームページの中身・言葉で頼むは使えない）', () => {
    expect(allowedOperations({ clerk: true })).toEqual([
      ...MEMBER_OPERATIONS,
      'ledger',
      'dues',
      'publishStatus',
      'importLog',
    ]);
  });

  it('広報委員は、組合員への発信・ホームページの中身・言葉で頼む（台帳・引落の状況は使えない）', () => {
    expect(allowedOperations({ koho: true })).toEqual([
      ...MEMBER_OPERATIONS,
      'siteContent',
      'siteRequests',
      'publishStatus',
    ]);
  });

  it('システム管理だけなら、お知らせも台帳も引落の状況も使えない。役割なしでは、どれも使えない', () => {
    expect(allowedOperations({ admin: true })).toEqual([
      'system',
      'publishStatus',
      'importLog',
      'analytics',
    ]);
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
