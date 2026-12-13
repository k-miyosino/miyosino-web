/**
 * 事務員専用ページの Worker（office.ts）: 事務員だけに答えること、住戸と所有者の一覧
 */

import { describe, expect, it } from 'vitest';
import office from '../api/office';
import {
  OwnershipRecord,
  ParkingRecord,
  PropertyRecord,
  buildParkings,
  buildUnitDetail,
  buildUnits,
  indexMembers,
  propertyOfDisplay,
  todayJst,
} from '../api/_office';
import { TEST_SECRET, json, makeToken, silenceConsole, stubFetch } from './helpers';

silenceConsole();

const WORKER = 'https://miyosino-office.example.workers.dev';
const KINTONE_DOMAIN = 'example.cybozu.com';

const env = {
  JWT_SECRET: TEST_SECRET,
  KINTONE_DOMAIN,
  KINTONE_API_TOKEN_OFFICE: 'token-property,token-ownership',
  KINTONE_APP_ID_PROPERTY: '133',
  KINTONE_APP_ID_OWNERSHIP: '132',
};

function property(id: string, name: string, building: string, room: string): PropertyRecord {
  return {
    $id: { value: id },
    property_name: { value: name },
    building: { value: building },
    room_number: { value: room },
  };
}

function ownership(
  id: string,
  propertyName: string,
  member: string,
  start: string | null,
  end: string | null,
  userCode = `${propertyName.replace('-', '')}user`
): OwnershipRecord {
  return {
    $id: { value: id },
    property: { value: propertyName },
    member: { value: member },
    start_date: { value: start },
    end_date: { value: end },
    user: { value: [{ code: userCode, name: member }] },
  };
}

function request(path: string, token?: string, init: RequestInit = {}): Request {
  return new Request(`${WORKER}${path}`, {
    ...init,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

/** kintone の応答を差し替える。アプリ ID ごとにレコードを返す */
function stubKintone(records: Record<string, unknown[]>) {
  return stubFetch((url) => {
    if (url.host !== KINTONE_DOMAIN || url.pathname !== '/k/v1/records.json') {
      return undefined;
    }
    const app = url.searchParams.get('app') ?? '';
    return json({ records: records[app] ?? [] });
  });
}

describe('事務員の確認', () => {
  it('トークンが無ければ 401', async () => {
    const response = await office.fetch(request('/office/me'), env);
    expect(response.status).toBe(401);
  });

  it('別の鍵で署名したトークンは 401', async () => {
    const token = await makeToken({ clerk: true }, 'another-secret');
    const response = await office.fetch(request('/office/me', token), env);
    expect(response.status).toBe(401);
  });

  it('事務員でない（clerk がない）なら 403。管理者でも 403', async () => {
    const member = await makeToken();
    expect((await office.fetch(request('/office/me', member), env)).status).toBe(403);
    const admin = await makeToken({ admin: true });
    expect((await office.fetch(request('/office/me', admin), env)).status).toBe(403);
  });

  it('利用者を識別できなかったトークンは、clerk があっても 403', async () => {
    const token = await makeToken({ sub: 'kintone-user', clerk: true });
    const response = await office.fetch(request('/office/me', token), env);
    expect(response.status).toBe(403);
  });

  it('事務員なら、本人の名前を返す（キャッシュさせない）', async () => {
    const token = await makeToken({ clerk: true, name: '事務 佐藤', sub: 'clerk-sato' });
    const response = await office.fetch(request('/office/me', token), env);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ code: 'clerk-sato', name: '事務 佐藤' });
  });

  it('設定が足りなければ 500（kintone には問い合わせない）', async () => {
    const calls = stubKintone({});
    const token = await makeToken({ clerk: true });
    const response = await office.fetch(request('/office/units', token), {
      ...env,
      KINTONE_APP_ID_OWNERSHIP: '',
    });
    expect(response.status).toBe(500);
    expect(calls).toHaveLength(0);
  });

  it('知らないパスは 404', async () => {
    const token = await makeToken({ clerk: true });
    const response = await office.fetch(request('/office/unknown', token), env);
    expect(response.status).toBe(404);
  });
});

describe('住戸の一覧（GET /office/units）', () => {
  it('M_物件と所有状況を API トークンで読み、今日所有中の組合員を付けて返す', async () => {
    const today = todayJst();
    const calls = stubKintone({
      '133': [
        property('2', '01-102', '1', '102'),
        property('1', '01-101', '1', '101'),
      ],
      '132': [
        ownership('10', '01-101', '01-101 山田', '2020-04-01', null),
        // 終わった所有は付けない
        ownership('11', '01-102', '01-102 前の人', '2010-01-01', '2020-03-31'),
      ],
    });
    const token = await makeToken({ clerk: true });
    const response = await office.fetch(request('/office/units', token), env);
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      date: string;
      units: { name: string; owner: { display: string } | null }[];
    };
    expect(body.date).toBe(today);
    expect(body.units.map((u) => u.name)).toEqual(['01-101', '01-102']);
    expect(body.units[0].owner?.display).toBe('01-101 山田');
    expect(body.units[1].owner).toBeNull();
    // トークンはヘッダーで送り、URL には入れない
    expect(calls.length).toBe(2);
    for (const call of calls) {
      expect(new Headers(call.init?.headers).get('X-Cybozu-API-Token')).toBe(
        'token-property,token-ownership'
      );
      expect(call.url.toString()).not.toContain('token-');
    }
  });

  it('kintone が失敗したら 500 を返し、応答の中身はログに出さない', async () => {
    stubFetch(() => json({ message: '01-101 山田 の個人情報を含むエラー' }, 520));
    const token = await makeToken({ clerk: true });
    const response = await office.fetch(request('/office/units', token), env);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Internal server error' });
  });
});

function parking(
  id: string,
  member: string,
  start: string | null,
  end: string | null,
  status = '有効',
  userCode = `${member.slice(0, 6).replace('-', '')}user`
): ParkingRecord {
  return {
    $id: { value: id },
    member: { value: member },
    user: { value: [{ code: userCode, name: member }] },
    start_date: { value: start },
    end_date: { value: end },
    parking_fee: { value: '3000' },
    status: { value: status },
  };
}

describe('住戸の詳細（GET /office/units/:物件名）', () => {
  const envWithParking = { ...env, KINTONE_APP_ID_PARKING: '136' };

  it('所有の記録（新しい順）と、その住戸の組合員の駐車場の契約を返す', async () => {
    const calls = stubKintone({
      '133': [property('1', '01-101', '1', '101')],
      '132': [
        ownership('10', '01-101', '01-101前の人', '2010-04-01', '2020-03-31', '01101mae'),
        ownership('11', '01-101', '01-101山田 太郎', '2020-04-01', null, '01101yamada'),
      ],
      '136': [
        parking('5', '01-101山田 太郎', '2021-01-01', null, '有効', '01101yamada'),
        // 表示の先頭がよく似た別の住戸（like は部分一致）は除く
        parking('6', '01-1010別の人', '2021-01-01', null, '有効', '011010other'),
      ],
    });
    const token = await makeToken({ clerk: true });
    const response = await office.fetch(request('/office/units/01-101', token), envWithParking);
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      unit: { name: string };
      ownerships: { member: string; current: boolean }[];
      parkings: { id: string; current: boolean }[];
    };
    expect(body.unit.name).toBe('01-101');
    expect(body.ownerships.map((o) => [o.member, o.current])).toEqual([
      ['01-101山田 太郎', true],
      ['01-101前の人', false],
    ]);
    expect(body.parkings.map((p) => p.id)).toEqual(['5']);
    // 駐車場は、物件名とログイン名で絞ってから読む
    const parkingQuery = calls.find((c) => c.url.searchParams.get('app') === '136')?.url.searchParams.get('query');
    expect(parkingQuery).toContain('member like "01-101"');
    expect(parkingQuery).toContain('user in ("01101mae", "01101yamada")');
  });

  it('駐車場契約のアプリが未設定なら、parkings は null（kintone の駐車場は読まない）', async () => {
    const calls = stubKintone({ '133': [property('1', '01-101', '1', '101')], '132': [] });
    const token = await makeToken({ clerk: true });
    const response = await office.fetch(request('/office/units/01-101', token), env);
    expect(response.status).toBe(200);
    expect(((await response.json()) as { parkings: unknown }).parkings).toBeNull();
    expect(calls.length).toBe(2);
  });

  it('物件名の形でなければ 404（kintone に問い合わせない）。ない住戸も 404', async () => {
    const calls = stubKintone({ '133': [], '132': [] });
    const token = await makeToken({ clerk: true });
    const bad = await office.fetch(request('/office/units/01-101%22%20or', token), env);
    expect(bad.status).toBe(404);
    expect(calls.length).toBe(0);
    const missing = await office.fetch(request('/office/units/09-999', token), env);
    expect(missing.status).toBe(404);
  });

  it('事務員でなければ 403', async () => {
    const token = await makeToken({ admin: true });
    const response = await office.fetch(request('/office/units/01-101', token), env);
    expect(response.status).toBe(403);
  });
});

describe('駐車場の契約の一覧（GET /office/parking）', () => {
  it('すべての契約を住戸の順に返し、今日続いている有効な契約に current を立てる', async () => {
    const today = todayJst();
    stubKintone({
      '136': [
        parking('1', '02-101渡辺', '2020-01-01', null),
        parking('2', '01-101山田', '2020-01-01', '2020-12-31'),
        parking('3', '01-102鈴木', '2020-01-01', null, '無効'),
      ],
    });
    const token = await makeToken({ clerk: true });
    const response = await office.fetch(request('/office/parking', token), { ...env, KINTONE_APP_ID_PARKING: '136' });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      date: string;
      available: boolean;
      parkings: { id: string; propertyName: string; current: boolean; fee: number }[];
    };
    expect(body.date).toBe(today);
    expect(body.available).toBe(true);
    expect(body.parkings.map((p) => [p.propertyName, p.current])).toEqual([
      ['01-101', false],
      ['01-102', false],
      ['02-101', true],
    ]);
    expect(body.parkings[0].fee).toBe(3000);
  });

  it('駐車場契約のアプリが未設定なら available: false', async () => {
    const calls = stubKintone({});
    const token = await makeToken({ clerk: true });
    const response = await office.fetch(request('/office/parking', token), env);
    expect(await response.json()).toMatchObject({ available: false, parkings: [] });
    expect(calls.length).toBe(0);
  });
});

describe('propertyOfDisplay・buildUnitDetail・buildParkings', () => {
  it('表示の先頭の物件名を取る（空白があってもなくても。続く数字は物件名に含めない）', () => {
    expect(propertyOfDisplay('01-101田中 太郎')).toBe('01-101');
    expect(propertyOfDisplay('01-101 田中')).toBe('01-101');
    expect(propertyOfDisplay('01-1010田中')).toBe('01-1010');
    expect(propertyOfDisplay('田中')).toBe('');
  });

  it('月額が空や数でなければ null。所有の記録の状況も返す', () => {
    const detail = buildUnitDetail(
      { ...property('1', '01-101', '1', '101'), management_fee: { value: '12000' }, repair_reserve_fee: { value: '' } },
      [{ ...ownership('10', '01-101', '01-101山田', '2020-04-01', null), status: { value: '所有中' } }],
      [],
      '2026-12-06'
    );
    expect(detail.unit.managementFee).toBe(12000);
    expect(detail.unit.repairReserveFee).toBeNull();
    expect(detail.ownerships[0].status).toBe('所有中');
    expect(detail.parkings).toEqual([]);
  });

  it('終了日を過ぎた・開始前の契約は current にしない', () => {
    const list = buildParkings(
      [parking('1', '01-101山田', '2027-01-01', null), parking('2', '01-101山田', '2020-01-01', '2026-12-06')],
      '2026-12-06'
    );
    expect(list.map((p) => [p.id, p.current])).toEqual([
      ['1', false],
      ['2', true],
    ]);
  });
});

describe('buildUnits（所有中の判定と並べ方）', () => {
  const properties = [
    property('3', '02-101', '2', '101'),
    property('2', '01-110', '1', '110'),
    property('1', '01-102', '1', '102'),
  ];

  it('物件名の順（数字として）に並べる', () => {
    const units = buildUnits(properties, [], '2026-12-01');
    expect(units.map((u) => u.name)).toEqual(['01-102', '01-110', '02-101']);
  });

  it('開始日〜終了日に入っている日だけ所有中とみなす（両端を含む）', () => {
    const owners = [ownership('1', '01-102', '旧', '2020-01-01', '2026-11-30')];
    expect(buildUnits(properties, owners, '2026-11-30')[0].owner?.display).toBe('旧');
    expect(buildUnits(properties, owners, '2026-12-01')[0].owner).toBeNull();
    expect(buildUnits(properties, owners, '2019-12-31')[0].owner).toBeNull();
  });

  it('名義変更の境目では、旧組合員と新組合員が重ならない', () => {
    const owners = [
      ownership('1', '01-102', '旧', '2020-01-01', '2026-11-15', 'old'),
      ownership('2', '01-102', '新', '2026-11-16', null, 'new'),
    ];
    expect(buildUnits(properties, owners, '2026-11-15')[0].owner?.userCode).toBe('old');
    const after = buildUnits(properties, owners, '2026-11-16')[0];
    expect(after.owner?.userCode).toBe('new');
    expect(after.ownerConflict).toBe(false);
  });

  it('同じ日に所有中が 2 件あれば ownerConflict を立てる（台帳の誤りを画面で知らせる）', () => {
    const owners = [
      ownership('1', '01-102', 'A', '2020-01-01', null),
      ownership('2', '01-102', 'B', '2021-01-01', null),
    ];
    expect(buildUnits(properties, owners, '2026-12-01')[0].ownerConflict).toBe(true);
  });
});

describe('todayJst', () => {
  it('日本時間の日付にする（UTC の 15:00 は翌日）', () => {
    expect(todayJst(Date.parse('2026-11-23T14:59:00Z'))).toBe('2026-11-23');
    expect(todayJst(Date.parse('2026-11-23T15:00:00Z'))).toBe('2026-11-24');
  });
});

describe('M_組合員の引き当て（氏名と、組合員が空の所有状況の補い）', () => {
  const members = indexMembers([
    { display: { value: '03-104旧' }, user: { value: [{ code: 'u1', name: '' }] }, status: { value: '無効' } },
    {
      display: { value: '03-104則村' },
      user: { value: [{ code: 'u1', name: '' }] },
      status: { value: '有効' },
      full_name: { value: ' 則村　太郎 ' },
    },
  ]);

  it('有効な M_組合員の表示を先にし、氏名の空白をそろえる', () => {
    expect(members.displayByUser.get('u1')).toBe('03-104則村');
    expect(members.fullNameByDisplay.get('03-104則村')).toBe('則村 太郎');
  });

  it('住戸の一覧と詳細で、空の組合員を補い memberMissing と氏名を付ける', () => {
    const owns = [ownership('1', '03-104', '', '2025-04-01', null, 'u1')];
    const [unit] = buildUnits([property('1', '03-104', '3', '104')], owns, '2026-12-13', members);
    expect(unit.owner).toMatchObject({ display: '03-104則村', fullName: '則村 太郎', memberMissing: true });
    const detail = buildUnitDetail(
      property('1', '03-104', '3', '104'),
      owns,
      [parking('7', '03-104則村', '2025-04-01', null)],
      '2026-12-13',
      members
    );
    expect(detail.ownerships[0]).toMatchObject({ member: '03-104則村', fullName: '則村 太郎', memberMissing: true });
    expect(detail.parkings?.[0].fullName).toBe('則村 太郎');
  });

  it('組合員が入っていれば補わない。M_組合員に無ければ空のまま、氏名も空', () => {
    const [filled] = buildUnits([property('1', '03-104', '3', '104')], [ownership('1', '03-104', '03-104則村', null, null, 'u1')], '2026-12-13');
    expect(filled.owner).toMatchObject({ display: '03-104則村', fullName: '', memberMissing: false });
    const [empty] = buildUnits([property('1', '03-104', '3', '104')], [ownership('1', '03-104', '', null, null, 'u9')], '2026-12-13', members);
    expect(empty.owner).toMatchObject({ display: '', memberMissing: true });
  });

  it('駐車場の一覧にも氏名を付ける', () => {
    const [p] = buildParkings([parking('7', '03-104則村', '2025-04-01', null)], '2026-12-13', members);
    expect(p.fullName).toBe('則村 太郎');
  });
});
