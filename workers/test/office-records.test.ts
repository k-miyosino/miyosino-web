/**
 * 所有状況・駐車場の契約の登録・更新（office Worker）: 入力の確認、書き込みの組み立て、取り消し、API
 */

import { describe, expect, it } from 'vitest';
import office from '../api/office';
import { LedgerOwnership } from '../api/_office-ledger';
import {
  RecordContext,
  RecordParking,
  earliestEditable,
  lastDayOf,
  parseRecordInput,
  planRecord,
  planRecordCancel,
} from '../api/_office-records';
import { todayJst } from '../api/_office';
import { TEST_SECRET, json, makeToken, silenceConsole, stubFetch } from './helpers';

silenceConsole();

const TODAY = '2026-12-06';
const apps = { member: '96', ownership: '44', parking: '50', log: '200' };
const BY = '事務 佐藤（clerk-sato）';
const AT = '2026-12-06T01:00:00.000Z';
const KEY = 'key-12345678';

function ownership(overrides: Partial<Record<keyof LedgerOwnership, unknown>> = {}): LedgerOwnership {
  return {
    $id: { value: '10' },
    $revision: { value: '3' },
    property: { value: '01-101' },
    member: { value: '01-101山田' },
    start_date: { value: '2010-04-01' },
    end_date: { value: null },
    status: { value: '所有中' },
    user: { value: [{ code: '01101yamada', name: '山田' }] },
    ...(overrides as object),
  } as LedgerOwnership;
}

function parking(overrides: Partial<Record<keyof RecordParking, unknown>> = {}): RecordParking {
  return {
    $id: { value: '7' },
    $revision: { value: '5' },
    member: { value: '01-101山田' },
    user: { value: [{ code: '01101yamada', name: '山田' }] },
    start_date: { value: '2020-04-01' },
    end_date: { value: null },
    parking_fee: { value: '3000' },
    status: { value: '有効' },
    ...(overrides as object),
  } as RecordParking;
}

function ctx(overrides: Partial<RecordContext> = {}): RecordContext {
  return { today: TODAY, propertyOwnerships: [ownership()], parking: parking(), ...overrides };
}

function parse(body: Record<string, unknown>) {
  return parseRecordInput({ submitKey: KEY, propertyName: '01-101', ...body }, TODAY);
}

function plan(body: Record<string, unknown>, context: RecordContext = ctx()) {
  const parsed = parse(body);
  if (!parsed.ok) throw new Error(parsed.errors.join(' / '));
  return planRecord(parsed.value, context, apps, BY, AT);
}

describe('月と日付', () => {
  it('今月 1 日より前は変えない。月の末日は月ごとに正しく', () => {
    expect(earliestEditable(TODAY)).toBe('2026-12-01');
    expect(lastDayOf('2027-02')).toBe('2027-02-28');
    expect(lastDayOf('2028-02')).toBe('2028-02-29');
    expect(lastDayOf('2026-12')).toBe('2026-12-31');
  });
});

describe('parseRecordInput', () => {
  it('知らない手続き・形の合わない入力は受けない', () => {
    expect(parse({ type: '名義変更' }).ok).toBe(false);
    expect(parseRecordInput(null, TODAY).ok).toBe(false);
  });

  it('駐車場の登録: 先月から始める・月額が数でないものは受けない', () => {
    const past = parse({ type: '駐車場の登録', startMonth: '2026-11', fee: 3000 });
    expect(past.ok).toBe(false);
    if (!past.ok) expect(past.errors[0]).toContain('2026年12月より前');
    expect(parse({ type: '駐車場の登録', startMonth: '2026-12', fee: '3,000' }).ok).toBe(false);
    expect(parse({ type: '駐車場の登録', startMonth: '2026-12', fee: -1 }).ok).toBe(false);
    expect(parse({ type: '駐車場の登録', startMonth: '2026-12', fee: '3000' }).ok).toBe(true);
  });

  it('先すぎる月（打ちまちがい）は受けない', () => {
    expect(parse({ type: '駐車場の登録', startMonth: '2036-01', fee: 3000 }).ok).toBe(false);
  });

  it('番号は数字だけ（クエリに入れるため）', () => {
    expect(parse({ type: '駐車場の終了', parkingId: '7 or 1', endMonth: '2026-12' }).ok).toBe(false);
    expect(parse({ type: '所有期間の変更', ownershipId: '"10"', startDate: '2010-04-01', endDate: '' }).ok).toBe(false);
  });

  it('所有期間の変更: 終了日が開始日より前なら受けない', () => {
    const r = parse({ type: '所有期間の変更', ownershipId: '10', startDate: '2027-01-02', endDate: '2027-01-01' });
    expect(r.ok).toBe(false);
  });
});

describe('駐車場の登録', () => {
  it('いまの所有者を契約者にして、その月の 1 日から有効な契約を作る（Kintoneユーザはルックアップで写る）', () => {
    const r = plan({ type: '駐車場の登録', startMonth: '2027-01', fee: 3500 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.requests).toEqual([
      {
        method: 'POST',
        api: '/k/v1/record.json',
        payload: {
          app: '50',
          record: {
            member: { value: '01-101山田' },
            start_date: { value: '2027-01-01' },
            parking_fee: { value: '3500' },
            status: { value: '有効' },
          },
        },
      },
    ]);
    expect(r.value.logRecord.type.value).toBe('駐車場の登録');
    expect(r.value.logRecord.switch_date.value).toBe('2027-01-01');
    expect(JSON.parse(r.value.logRecord.after.value).summary[0]).toContain('3,500 円');
    expect(r.value.notices[0]).toContain('2027年1月分から');
    // 来月からなら、今月の請求の注意は出さない
    expect(r.value.notices[0]).not.toContain('今月分');
  });

  it('今月から始めるなら、会計担当に今月分の請求を確かめるよう知らせる', () => {
    const r = plan({ type: '駐車場の登録', startMonth: '2026-12', fee: 3000 });
    expect(r.ok && r.value.notices[0]).toContain('今月分の請求');
  });

  it('いま所有している組合員がいなければ登録できない', () => {
    const r = plan(
      { type: '駐車場の登録', startMonth: '2027-01', fee: 3000 },
      ctx({ propertyOwnerships: [ownership({ end_date: { value: '2020-03-31' } })] })
    );
    expect(r.ok).toBe(false);
  });

  it('駐車場契約のアプリが設定されていなければ受けない', () => {
    const parsed = parse({ type: '駐車場の登録', startMonth: '2027-01', fee: 3000 });
    if (!parsed.ok) throw new Error();
    const r = planRecord(parsed.value, ctx(), { ...apps, parking: undefined }, BY, AT);
    expect(r.ok).toBe(false);
  });
});

describe('駐車場の終了', () => {
  it('その月の末日を終了日にする（revision を付けて、ほかの人の変更とぶつからないように）', () => {
    const r = plan({ type: '駐車場の終了', parkingId: '7', endMonth: '2027-02' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.requests[0].payload).toEqual({
      app: '50',
      id: '7',
      revision: '5',
      record: { end_date: { value: '2027-02-28' } },
    });
    expect(JSON.parse(r.value.logRecord.before.value)).toEqual({
      parking: { id: '7', start_date: '2020-04-01', end_date: '', parking_fee: '3000' },
    });
    expect(r.value.notices[0]).toContain('2027年2月分まで');
  });

  it('ほかの住戸の契約・無効の契約は変えない', () => {
    const other = ctx({ parking: parking({ member: { value: '01-1010田中' }, user: { value: [{ code: 'x', name: 'x' }] } }) });
    expect(plan({ type: '駐車場の終了', parkingId: '7', endMonth: '2027-02' }, other).ok).toBe(false);
    const invalid = ctx({ parking: parking({ status: { value: '無効' } }) });
    expect(plan({ type: '駐車場の終了', parkingId: '7', endMonth: '2027-02' }, invalid).ok).toBe(false);
  });

  it('前の組合員（同じ住戸を持っていたログイン名）の契約も、その住戸のものとして扱う', () => {
    const c = ctx({
      propertyOwnerships: [ownership(), ownership({ $id: { value: '9' }, user: { value: [{ code: '01101mae', name: '前' }] } })],
      parking: parking({ member: { value: '前の人' }, user: { value: [{ code: '01101mae', name: '前' }] } }),
    });
    expect(plan({ type: '駐車場の終了', parkingId: '7', endMonth: '2026-12' }, c).ok).toBe(true);
  });

  it('先月までに終わっている契約は変えない', () => {
    const c = ctx({ parking: parking({ end_date: { value: '2026-10-31' } }) });
    const r = plan({ type: '駐車場の終了', parkingId: '7', endMonth: '2026-12' }, c);
    expect(r.ok).toBe(false);
  });
});

describe('駐車場の変更', () => {
  it('変えたところだけを書き換える。月が同じなら今の日付のまま', () => {
    const c = ctx({ parking: parking({ start_date: { value: '2027-01-15' } }) });
    const r = plan({ type: '駐車場の変更', parkingId: '7', startMonth: '2027-01', endMonth: '', fee: 4000 }, c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.requests[0].payload.record).toEqual({ parking_fee: { value: '4000' } });
    expect(r.value.summary[0]).toContain('月額を 3,000 円 から 4,000 円 に');
  });

  it('開始が過去の契約の開始日は変えない（請求を締めた月を変えない）', () => {
    const r = plan({ type: '駐車場の変更', parkingId: '7', startMonth: '2027-01', endMonth: '', fee: 3000 });
    expect(r.ok).toBe(false);
  });

  it('終了日を消して、続く契約に戻せる', () => {
    const c = ctx({ parking: parking({ end_date: { value: '2027-03-31' } }) });
    const r = plan({ type: '駐車場の変更', parkingId: '7', startMonth: '2020-04', endMonth: '', fee: 3000 }, c);
    expect(r.ok && r.value.requests[0].payload.record).toEqual({ end_date: { value: '' } });
  });

  it('何も変わらなければ受けない', () => {
    const r = plan({ type: '駐車場の変更', parkingId: '7', startMonth: '2020-04', endMonth: '', fee: 3000 });
    expect(r.ok).toBe(false);
  });
});

describe('所有期間の変更', () => {
  const prev = ownership({
    $id: { value: '9' },
    member: { value: '01-101前の人' },
    start_date: { value: '2000-04-01' },
    end_date: { value: '2010-03-31' },
    status: { value: '譲渡済' },
  });
  const future = ownership({ start_date: { value: '2026-12-10' }, status: { value: '所有前' } });

  it('期間を書き換え、状況も期間に合わせる', () => {
    const c = ctx({ propertyOwnerships: [ownership({ $id: { value: '9' }, end_date: { value: '2026-12-09' } }), future] });
    const r = plan({ type: '所有期間の変更', ownershipId: '10', startDate: '2026-12-01', endDate: '' }, {
      ...c,
      propertyOwnerships: [ownership({ $id: { value: '9' }, member: { value: '01-101前' }, end_date: { value: '2026-11-30' } }), future],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.requests[0].payload).toEqual({
      app: '44',
      id: '10',
      revision: '3',
      record: { start_date: { value: '2026-12-01' }, end_date: { value: '' }, status: { value: '所有中' } },
    });
    expect(JSON.parse(r.value.logRecord.before.value).ownership).toEqual({
      id: '10',
      start_date: '2026-12-10',
      end_date: '',
      status: '所有前',
    });
  });

  it('ほかの所有と期間が重なれば受けない', () => {
    const c = ctx({
      propertyOwnerships: [ownership({ $id: { value: '9' }, member: { value: '01-101前' }, end_date: { value: '2026-12-15' } }), future],
    });
    const r = plan({ type: '所有期間の変更', ownershipId: '10', startDate: '2026-12-10', endDate: '2027-01-31' }, c);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toContain('01-101前 様の所有');
  });

  it('前の所有とのあいだに、だれも所有していない期間ができるなら知らせる', () => {
    const c = ctx({
      propertyOwnerships: [ownership({ $id: { value: '9' }, member: { value: '01-101前' }, end_date: { value: '2026-12-09' } }), future],
    });
    const r = plan({ type: '所有期間の変更', ownershipId: '10', startDate: '2026-12-20', endDate: '' }, c);
    expect(r.ok && r.value.warnings[0]).toContain('2026年12月10日 から 2026年12月19日 まで');
  });

  it('今月より前に始まった所有の開始日は変えない。取り消した記録も直さない', () => {
    expect(plan({ type: '所有期間の変更', ownershipId: '10', startDate: '2010-05-01', endDate: '' }).ok).toBe(false);
    const canceled = ctx({ propertyOwnerships: [prev, ownership({ start_date: { value: '2027-01-01' }, end_date: { value: '2026-12-31' } })] });
    expect(plan({ type: '所有期間の変更', ownershipId: '10', startDate: '2027-01-01', endDate: '' }, canceled).ok).toBe(false);
  });

  it('今の所有に、今月以降の終了日を入れられる', () => {
    const r = plan({ type: '所有期間の変更', ownershipId: '10', startDate: '2010-04-01', endDate: '2026-12-31' });
    expect(r.ok && r.value.requests[0].payload.record).toEqual({
      start_date: { value: '2010-04-01' },
      end_date: { value: '2026-12-31' },
    });
  });
});

describe('planRecordCancel', () => {
  function log(type: string, before: unknown, after: unknown, enteredAt = AT, status = '反映済み') {
    return {
      $id: { value: '55' },
      type: { value: type },
      status: { value: status },
      before: { value: JSON.stringify(before) },
      after: { value: JSON.stringify(after) },
      entered_at: { value: enteredAt },
    };
  }

  it('駐車場の登録の取り消しは、作った契約を無効にし、期間も空にする', () => {
    const r = planRecordCancel(log('駐車場の登録', {}, { start_date: '2027-01-01', ids: { parking: '88' } }), apps, TODAY, BY, AT);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value[0].payload).toEqual({
      app: '50',
      id: '88',
      record: { status: { value: '無効' }, end_date: { value: '2026-12-31' } },
    });
    expect(r.value[1].payload).toMatchObject({ app: '200', id: '55', record: { status: { value: '取り消し' } } });
  });

  it('駐車場の終了・変更の取り消しは、変更前の期間と月額に戻す', () => {
    const before = { parking: { id: '7', start_date: '2020-04-01', end_date: '', parking_fee: '3000' } };
    const r = planRecordCancel(log('駐車場の終了', before, {}), apps, TODAY, BY, AT);
    expect(r.ok && r.value[0].payload.record).toEqual({
      start_date: { value: '2020-04-01' },
      end_date: { value: '' },
      parking_fee: { value: '3000' },
    });
  });

  it('所有期間の変更の取り消しは、変更前の期間と状況に戻す', () => {
    const before = { ownership: { id: '10', start_date: '2026-12-10', end_date: '', status: '所有前' } };
    const r = planRecordCancel(log('所有期間の変更', before, {}), apps, TODAY, BY, AT);
    expect(r.ok && r.value[0].payload).toEqual({
      app: '44',
      id: '10',
      record: { start_date: { value: '2026-12-10' }, end_date: { value: '' }, status: { value: '所有前' } },
    });
  });

  it('前の日の記録・取り消し済みの記録・作った番号のない記録は取り消せない', () => {
    expect(planRecordCancel(log('駐車場の終了', { parking: {} }, {}, '2026-12-04T01:00:00Z'), apps, TODAY, BY, AT).ok).toBe(false);
    expect(planRecordCancel(log('駐車場の終了', {}, {}, AT, '取り消し'), apps, TODAY, BY, AT).ok).toBe(false);
    expect(planRecordCancel(log('駐車場の登録', {}, { start_date: '2027-01-01' }), apps, TODAY, BY, AT).ok).toBe(false);
  });
});

// ---- API ----

const WORKER = 'https://miyosino-office.example.workers.dev';
const KINTONE_DOMAIN = 'example.cybozu.com';
const env = {
  JWT_SECRET: TEST_SECRET,
  KINTONE_DOMAIN,
  KINTONE_API_TOKEN_OFFICE: 'token',
  KINTONE_APP_ID_PROPERTY: '40',
  KINTONE_APP_ID_OWNERSHIP: '44',
  KINTONE_APP_ID_MEMBER: '96',
  KINTONE_APP_ID_LEDGER_LOG: '200',
  KINTONE_APP_ID_PARKING: '50',
};

function stubKintone(options: { existing?: unknown[]; bulkStatus?: number; bulkErrorIndex?: number; field?: string; log?: unknown } = {}) {
  return stubFetch((url, init) => {
    if (url.host !== KINTONE_DOMAIN) return undefined;
    const app = url.searchParams.get('app');
    const query = url.searchParams.get('query') ?? '';
    if (url.pathname === '/k/v1/records.json') {
      if (app === '200') return json({ records: query.startsWith('submit_key') ? (options.existing ?? []) : [] });
      if (app === '44') return json({ records: [ownership()] });
      if (app === '50') return json({ records: [parking()] });
    }
    if (url.pathname === '/k/v1/bulkRequest.json') {
      const body = JSON.parse(String(init?.body)) as { requests: unknown[] };
      if (options.bulkStatus) {
        const results = body.requests.map(() => ({}));
        results[options.bulkErrorIndex ?? 0] = {
          code: 'CB_VA01',
          errors: { [options.field ?? 'record.member.value']: { messages: ['01-101山田'] } },
        } as never;
        return json({ results }, options.bulkStatus);
      }
      return json({ results: body.requests.map((_, i) => ({ id: String(100 + i), revision: '1' })) });
    }
    if (url.pathname === '/k/v1/record.json' && init?.method === 'PUT') return json({ revision: '2' });
    if (url.pathname === '/k/v1/record.json') return options.log ? json({ record: options.log }) : json({ message: 'nf' }, 404);
    return undefined;
  });
}

async function clerkRequest(path: string, body?: unknown, clerk = true) {
  const token = await makeToken({ ...(clerk ? { clerk: true as const } : {}), name: '事務 佐藤', sub: 'clerk-sato' });
  return new Request(`${WORKER}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** 来月（テストを動かす日に合わせる） */
function nextMonth(): string {
  const [y, m] = todayJst().split('-').map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
}

describe('API: POST /office/records/preview・/office/records', () => {
  const add = () => ({ type: '駐車場の登録', submitKey: KEY, propertyName: '01-101', startMonth: nextMonth(), fee: 3000 });

  it('事務員でなければ 403', async () => {
    stubKintone();
    const response = await office.fetch(await clerkRequest('/office/records/preview', add(), false), env);
    expect(response.status).toBe(403);
  });

  it('確認は書き込まずに、変わること・知らせることを返す', async () => {
    const calls = stubKintone();
    const response = await office.fetch(await clerkRequest('/office/records/preview', add()), env);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { summary: string[]; notices: string[] };
    expect(body.summary[0]).toContain('01-101山田 様の駐車場の契約');
    expect(calls.some((c) => c.url.pathname === '/k/v1/bulkRequest.json')).toBe(false);
  });

  it('入力の誤りは 400 と、画面に出すことば', async () => {
    stubKintone();
    const response = await office.fetch(await clerkRequest('/office/records/preview', { ...add(), fee: 'abc' }), env);
    expect(response.status).toBe(400);
    expect(((await response.json()) as { messages: string[] }).messages[0]).toContain('月額');
  });

  it('台帳と更新記録を 1 回の bulkRequest で書き、作った契約の番号を記録に足す', async () => {
    const calls = stubKintone();
    const response = await office.fetch(await clerkRequest('/office/records', add()), env);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ logId: '101', duplicate: false });
    const bulk = calls.find((c) => c.url.pathname === '/k/v1/bulkRequest.json');
    const requests = (JSON.parse(String(bulk?.init?.body)) as { requests: { payload: { app: string } }[] }).requests;
    expect(requests.map((r) => r.payload.app)).toEqual(['50', '200']);
    const putLog = calls.find((c) => c.url.pathname === '/k/v1/record.json' && c.init?.method === 'PUT');
    const after = JSON.parse((JSON.parse(String(putLog?.init?.body)) as { record: { after: { value: string } } }).record.after.value);
    expect(after.ids).toEqual({ parking: '100' });
  });

  it('同じ送信キーの記録があれば、書き込まずにその番号を返す', async () => {
    const calls = stubKintone({ existing: [{ $id: { value: '77' } }] });
    const response = await office.fetch(await clerkRequest('/office/records', add()), env);
    expect(await response.json()).toEqual({ logId: '77', duplicate: true });
    expect(calls.some((c) => c.url.pathname === '/k/v1/bulkRequest.json')).toBe(false);
  });

  it('更新記録の「手続き」に選択肢がなくて断られたら、管理者に足してもらうよう出す（kintone のことばは出さない）', async () => {
    stubKintone({ bulkStatus: 400, bulkErrorIndex: 1, field: 'record.type.value' });
    const response = await office.fetch(await clerkRequest('/office/records', add()), env);
    expect(response.status).toBe(409);
    const body = (await response.json()) as { messages: string[] };
    expect(body.messages[0]).toContain('「手続き」に、この手続きの選択肢');
    expect(JSON.stringify(body)).not.toContain('山田');
  });

  it('取り消し: 所有状況・駐車場の記録は、その手続きの取り消しで戻す', async () => {
    const calls = stubKintone({
      log: {
        $id: { value: '55' },
        type: { value: '駐車場の終了' },
        status: { value: '反映済み' },
        before: { value: JSON.stringify({ parking: { id: '7', start_date: '2020-04-01', end_date: '', parking_fee: '3000' } }) },
        after: { value: '{}' },
        entered_at: { value: new Date().toISOString() },
      },
    });
    const response = await office.fetch(await clerkRequest('/office/ledger/logs/55/cancel', {}), env);
    expect(response.status).toBe(200);
    const bulk = calls.find((c) => c.url.pathname === '/k/v1/bulkRequest.json');
    const requests = (JSON.parse(String(bulk?.init?.body)) as { requests: { payload: { app: string } }[] }).requests;
    expect(requests.map((r) => r.payload.app)).toEqual(['50', '200']);
  });
});
