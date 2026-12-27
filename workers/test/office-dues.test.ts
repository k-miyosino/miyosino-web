/**
 * 引落の状況（_office-dues.ts と GET /office/dues）: 結果待ちの月を滞納に数えないこと、
 * 振替エラーを入金に足さないこと、月数・推移の数え方、事務員だけに返すこと
 */

import { describe, expect, it } from 'vitest';
import { BILLING_FIELDS, BillingRecord, addMonths, billingQueries, buildDues } from '../api/_office-dues';
import office from '../api/office';
import { indexMembers } from '../api/_office';
import { TEST_SECRET, json, makeToken, silenceConsole, stubFetch } from './helpers';

silenceConsole();

let nextId = 1;
type Options = { status?: string; code?: string; message?: string; paidOn?: string; counter?: boolean; amount?: number };

function billing(unit: string, month: string, o: Options = {}): BillingRecord {
  const amount = String(o.amount ?? 20000);
  const v = <T>(value: T) => ({ value });
  return {
    $id: v(String(nextId++)),
    member: v(`${unit}見本`),
    user: v([{ code: `${unit.replace('-', '')}mihon`, name: '見本' }]),
    billing_year: v(month.slice(0, 4)),
    billing_month: v(String(Number(month.slice(5)))),
    monthly_amount: v(amount),
    closed_date: v(`${month}-04T16:00:00Z`),
    payment_status: v(o.status ?? '未入金'),
    payment_date: v(o.paidOn ?? null),
    // 振替エラーでも、請求アプリは引き落とせなかった額を入れる
    payment_amount: v(o.status ? amount : ''),
    transfer_result_code: v(o.code ?? ''),
    transfer_result_message: v(o.message ?? ''),
    pay_at_the_counter: v(o.counter ? ['YES'] : []),
  };
}
const paid = (unit: string, month: string, paidOn = `${month}-28`) =>
  billing(unit, month, { status: '入金済み', code: '0', message: '振替済', paidOn });
const failed = (unit: string, month: string, message = '資金不足') =>
  billing(unit, month, { status: '振替エラー', code: '1', message });

describe('月ごとの請求と入金', () => {
  it('請求データを作った日（日本時間）と、入金・未入金を数える。振替エラーの額は入金に足さない', () => {
    const view = buildDues(
      [
        paid('01-101', '2027-06', '2027-06-30'),
        paid('01-102', '2027-06', '2027-06-30'),
        billing('01-103', '2027-06', { status: '入金済み', paidOn: '2027-07-02', counter: true }),
        failed('01-104', '2027-06'),
      ],
      '2027-07-10'
    );
    expect(view.months).toEqual([
      {
        month: '2027-06',
        count: 4,
        billed: 80000,
        createdOn: '2027-06-05',
        hasResult: true,
        transferDate: '2027-06-30',
        paid: 60000,
        transferCount: 2,
        counterCount: 1,
        unpaidCount: 1,
        unpaid: 20000,
      },
      expect.objectContaining({ month: '2027-07', count: 0, createdOn: null, hasResult: false }),
    ]);
  });

  it('窓口払いだけでは、引落の結果が入ったことにしない', () => {
    const view = buildDues(
      [billing('01-101', '2027-07', { status: '入金済み', paidOn: '2027-07-08', counter: true }), billing('01-102', '2027-07')],
      '2027-07-10'
    );
    expect(view.months.at(-1)).toMatchObject({ hasResult: false, transferDate: null, counterCount: 1 });
    expect(view.unpaid).toEqual([]);
    expect(view.trend).toEqual([]);
  });

  it('引き継いだ未入金だけの月は、月ごとの表には出さず、未入金には数える', () => {
    const units = ['01-101', '01-102', '01-103', '01-104'];
    const view = buildDues(
      [billing('01-101', '2026-12'), failed('01-101', '2027-01'), ...units.slice(1).map((u) => paid(u, '2027-01'))],
      '2027-02-05'
    );
    expect(view.months.map((m) => m.month)).toEqual(['2027-01', '2027-02']);
    expect(view.unpaid[0].months).toEqual(['2026-12', '2027-01']);
  });
});

describe('未入金の住戸', () => {
  it('結果待ちの月は数えない。月数の多い順、同じなら住戸の順', () => {
    const view = buildDues(
      [
        failed('02-101', '2027-06'),
        failed('01-101', '2027-06', '取引なし'),
        failed('03-101', '2027-05'),
        failed('03-101', '2027-06'),
        billing('03-101', '2027-07'),
        billing('04-101', '2027-07'),
      ],
      '2027-07-10'
    );
    expect(view.unpaid.map((u) => [u.propertyName, u.months.length, u.amount, u.result])).toEqual([
      ['03-101', 2, 40000, '資金不足'],
      ['01-101', 1, 20000, '取引なし'],
      ['02-101', 1, 20000, '資金不足'],
    ]);
  });

  it('次の月になっても、前の月の結果が入るまでは数えない', () => {
    const records = [paid('01-101', '2027-05'), billing('01-101', '2027-06'), billing('01-102', '2027-06')];
    expect(buildDues(records, '2027-07-01').unpaid).toEqual([]);
  });

  it('使い始めで結果が 1 つもないときも、2 か月以上前の未入金は数える', () => {
    const view = buildDues([billing('01-101', '2026-11'), billing('01-101', '2027-01')], '2027-01-15');
    expect(view.unpaid[0].months).toEqual(['2026-11']);
  });

  it('氏名は M_組合員から出し、組合員の表示が空なら、ログイン名から住戸を出す', () => {
    const members = indexMembers([
      { display: { value: '01-101見本' }, user: { value: [] }, full_name: { value: '見本 一郎' } },
    ]);
    const noDisplay = { ...failed('01-102', '2027-06'), member: { value: '' } };
    const view = buildDues([failed('01-101', '2027-06'), noDisplay], '2027-07-10', members);
    expect(view.unpaid.map((u) => [u.propertyName, u.fullName])).toEqual([
      ['01-101', '見本 一郎'],
      ['01-102', ''],
    ]);
  });

  it('同じレコードが 2 回読めても、1 回だけ数える', () => {
    const record = failed('01-101', '2027-06');
    expect(buildDues([record, record], '2027-07-10').unpaid[0].amount).toBe(20000);
  });
});

describe('未入金の住戸の数の動き', () => {
  it('あとから入金されたものも、その月の引落が終わった時点では未入金に数える', () => {
    const view = buildDues(
      [
        paid('01-101', '2027-04', '2027-06-30'),
        paid('01-101', '2027-05', '2027-06-30'),
        paid('01-101', '2027-06', '2027-06-30'),
        paid('01-102', '2027-04', '2027-04-30'),
        // 5 月末が休みで、振替が 6 月 1 日になった
        paid('01-102', '2027-05', '2027-06-01'),
        paid('01-103', '2027-05', '2027-06-01'),
        failed('01-102', '2027-06'),
      ],
      '2027-07-10'
    );
    expect(view.trend).toEqual([
      { month: '2027-04', one: 1, two: 0, threeOrMore: 0 },
      { month: '2027-05', one: 0, two: 1, threeOrMore: 0 },
      { month: '2027-06', one: 1, two: 0, threeOrMore: 0 },
    ]);
  });
});

describe('T_請求を読む条件', () => {
  it('年をまたいで月を動かす', () => {
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-07', -12)).toBe('2026-07');
  });

  it('推移の 13 か月は全部、前の月は未入金とあとからの入金だけを読む', () => {
    const queries = billingQueries('2027-07');
    expect(queries[0]).toBe(
      '(billing_year = 2026 and billing_month = 7) or (billing_year = 2026 and billing_month = 8) or (billing_year = 2026 and billing_month = 9)'
    );
    expect(queries.slice(0, -2).join(' ').match(/billing_month = /g)).toHaveLength(13);
    expect(queries.at(-2)).toBe('billing_year > 2027 or (billing_year = 2027 and billing_month > 7)');
    expect(queries.at(-1)).toBe(
      '(billing_year < 2026 or (billing_year = 2026 and billing_month < 7)) and (payment_status != "入金済み" or payment_date >= "2026-07-01")'
    );
  });
});

describe('GET /office/dues', () => {
  const env = {
    JWT_SECRET: TEST_SECRET,
    KINTONE_DOMAIN: 'example.cybozu.com',
    KINTONE_API_TOKEN_OFFICE: '133:tokenproperty,132:tokenownership',
    KINTONE_APP_ID_PROPERTY: '133',
    KINTONE_APP_ID_OWNERSHIP: '132',
  };
  const configured = { ...env, KINTONE_APP_ID_BILLING: '137', KINTONE_BILLING_READ_TOKEN: 'billingread' };
  const get = (token: string) =>
    new Request('https://miyosino-office.example.workers.dev/office/dues', { headers: { Authorization: `Bearer ${token}` } });

  it('事務員でなければ、管理者でも 403（kintone は読まない）', async () => {
    const fetched = stubFetch(() => json({ records: [] }));
    const response = await office.fetch(get(await makeToken({ admin: true, koho: true })), configured);
    expect(response.status).toBe(403);
    expect(fetched).toEqual([]);
  });

  it('アプリかトークンを設定していなければ available: false', async () => {
    const token = await makeToken({ clerk: true });
    for (const e of [env, { ...configured, KINTONE_BILLING_READ_TOKEN: '' }]) {
      expect(await (await office.fetch(get(token), e)).json()).toEqual({ available: false });
    }
  });

  it('T_請求を、閲覧用のトークンだけで読む（キャッシュさせない）', async () => {
    const seen: (string | null)[] = [];
    stubFetch((url, init) => {
      expect(url.searchParams.get('app')).toBe('137');
      expect([...url.searchParams.keys()].filter((k) => k.startsWith('fields'))).toHaveLength(BILLING_FIELDS.length);
      seen.push(new Headers(init?.headers).get('X-Cybozu-API-Token'));
      return json({ records: [] });
    });
    const response = await office.fetch(get(await makeToken({ clerk: true })), configured);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ available: true, unpaid: [], trend: [] });
    expect(new Set(seen)).toEqual(new Set(['billingread']));
  });
});
