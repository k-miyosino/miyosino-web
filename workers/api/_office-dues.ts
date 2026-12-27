/**
 * 引落の状況（組合運用ページの /ops/dues/。OPS-PORTAL.md 2-2）の、kintone に頼らない計算。
 *
 * 読むのは請求アプリ（union-dues-manager）の T_請求。1 レコード = 組合員 1 人・1 か月分の請求。
 * フィールドコードと入金ステータスの値は union-dues-manager の kintone/definitions/billing と PaymentStatus.cs に合わせる。
 *
 * 気を付けること:
 * - 引落の結果を取り込む前の月は、全員が「未入金」のまま。滞納に数えない（isSettled）
 * - 「振替エラー」のレコードにも入金金額（引き落とせなかった額）が入る。入金額は「入金済み」だけを足す
 */

import { MemberIndex, emptyMemberIndex, propertyOfDisplay } from './_office';

interface KintoneField<T> {
  value: T;
}

/** T_請求のレコード（使うフィールドだけ） */
export interface BillingRecord {
  $id: KintoneField<string>;
  member: KintoneField<string>; // 組合員の表示（物件名＋名前）
  user: KintoneField<{ code: string; name: string }[]>;
  billing_year: KintoneField<string>;
  billing_month: KintoneField<string>;
  monthly_amount: KintoneField<string>;
  closed_date: KintoneField<string | null>; // 請求データを作った日時（UTC）
  payment_status: KintoneField<string>;
  payment_date: KintoneField<string | null>;
  payment_amount: KintoneField<string>;
  transfer_result_code: KintoneField<string>;
  transfer_result_message: KintoneField<string>;
  pay_at_the_counter: KintoneField<string[]>;
}

export const BILLING_FIELDS: (keyof BillingRecord)[] = [
  '$id',
  'member',
  'user',
  'billing_year',
  'billing_month',
  'monthly_amount',
  'closed_date',
  'payment_status',
  'payment_date',
  'payment_amount',
  'transfer_result_code',
  'transfer_result_message',
  'pay_at_the_counter',
];

const PAID = '入金済み';
const TRANSFER_ERROR = '振替エラー';

/** 推移に出す月の数（今月を含む） */
export const DUES_MONTHS = 13;
/** 1 回の問い合わせでまとめて読む月の数 */
const MONTHS_PER_QUERY = 3;

export interface DuesMonth {
  /** 請求の月（'2027-06'） */
  month: string;
  /** 請求の件数。0 なら、まだ請求データがない */
  count: number;
  billed: number;
  /** 請求データを作った日（日本時間。作り直したら新しい方） */
  createdOn: string | null;
  /** 引落の結果が入っているか */
  hasResult: boolean;
  /** 口座振替の日（結果が入っていなければ null） */
  transferDate: string | null;
  paid: number;
  transferCount: number;
  counterCount: number;
  unpaidCount: number;
  unpaid: number;
}

export interface UnpaidUnit {
  key: string;
  propertyName: string;
  member: string;
  fullName: string;
  /** 未入金の請求の月（古い順） */
  months: string[];
  amount: number;
  /** いちばん新しい未入金の、振替の結果（資金不足など。記録がなければ空） */
  result: string;
}

export interface UnpaidTrend {
  month: string;
  /** 未入金が 1 か月分・2 か月分・3 か月分以上の住戸の数 */
  one: number;
  two: number;
  threeOrMore: number;
}

export interface DuesView {
  /** 今日の月 */
  currentMonth: string;
  /** 月ごとの請求と入金（古い順。今月は請求がなくても入れる） */
  months: DuesMonth[];
  /** 未入金の住戸（月数の多い順） */
  unpaid: UnpaidUnit[];
  /** 引落が終わった時点の、未入金の住戸の数（古い順） */
  trend: UnpaidTrend[];
}

/** 月（'YYYY-MM'）を n か月動かす */
export function addMonths(month: string, n: number): string {
  const total = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

function lastDayOf(month: string): string {
  const day = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  return `${month}-${day}`;
}

function yearAndMonth(month: string): { year: number; m: number } {
  return { year: Number(month.slice(0, 4)), m: Number(month.slice(5, 7)) };
}

/**
 * T_請求を読む条件。全部を順に読むと遅いので、分けて同時に読む。
 * 推移に出す月と先の月は全部、それより前は、未入金のものと、推移の期間に入ってから入金されたものだけ
 */
export function billingQueries(currentMonth: string): string[] {
  const start = addMonths(currentMonth, 1 - DUES_MONTHS);
  const queries: string[] = [];
  for (let i = 0; i < DUES_MONTHS; i += MONTHS_PER_QUERY) {
    const parts: string[] = [];
    for (let j = i; j < Math.min(i + MONTHS_PER_QUERY, DUES_MONTHS); j++) {
      const { year, m } = yearAndMonth(addMonths(start, j));
      parts.push(`(billing_year = ${year} and billing_month = ${m})`);
    }
    queries.push(parts.join(' or '));
  }
  const now = yearAndMonth(currentMonth);
  queries.push(`billing_year > ${now.year} or (billing_year = ${now.year} and billing_month > ${now.m})`);
  const first = yearAndMonth(start);
  queries.push(
    `(billing_year < ${first.year} or (billing_year = ${first.year} and billing_month < ${first.m}))` +
      ` and (payment_status != "${PAID}" or payment_date >= "${start}-01")`
  );
  return queries;
}

interface Billing {
  id: string;
  key: string;
  month: string;
  member: string;
  amount: number;
  paid: boolean;
  paidAmount: number;
  paidOn: string | null;
  counter: boolean;
  hasResult: boolean;
  result: string;
  createdOn: string | null;
}

function amountOf(field: KintoneField<string> | undefined): number | null {
  if (!field?.value) return null;
  const n = Number(field.value);
  return Number.isFinite(n) ? n : null;
}

function jstDate(dateTime: string | null | undefined): string | null {
  const time = dateTime ? Date.parse(dateTime) : NaN;
  return Number.isNaN(time) ? null : new Date(time + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function toBilling(r: BillingRecord): Billing {
  const status = r.payment_status?.value ?? '';
  const amount = amountOf(r.monthly_amount) ?? 0;
  const member = r.member?.value?.trim() ?? '';
  const paid = status === PAID;
  return {
    id: r.$id.value,
    key: r.user?.value?.[0]?.code || member || `record-${r.$id.value}`,
    month: `${r.billing_year.value}-${r.billing_month.value.padStart(2, '0')}`,
    member,
    amount,
    paid,
    paidAmount: paid ? (amountOf(r.payment_amount) ?? amount) : 0,
    paidOn: r.payment_date?.value || null,
    counter: (r.pay_at_the_counter?.value ?? []).length > 0,
    hasResult: !!r.transfer_result_code?.value || status === TRANSFER_ERROR,
    result: r.transfer_result_message?.value ?? '',
    createdOn: jstDate(r.closed_date?.value),
  };
}

function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const list = map.get(keyOf(item));
    if (list) list.push(item);
    else map.set(keyOf(item), [item]);
  }
  return map;
}

const sum = <T>(items: T[], valueOf: (item: T) => number): number => items.reduce((total, item) => total + valueOf(item), 0);

/** いちばん多い値（口座振替の日。あとの月の再振替で入金された分が混ざるので、多い方をとる） */
function mostCommon(values: string[]): string | null {
  const groups = [...groupBy(values, (v) => v).entries()];
  groups.sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  return groups[0]?.[0] ?? null;
}

function toMonth(month: string, billings: Billing[]): DuesMonth {
  const paid = billings.filter((b) => b.paid);
  const unpaid = billings.filter((b) => !b.paid);
  const counterCount = paid.filter((b) => b.counter).length;
  const hasResult = billings.some((b) => b.hasResult);
  const created = billings.map((b) => b.createdOn).filter((d): d is string => d !== null);
  return {
    month,
    count: billings.length,
    billed: sum(billings, (b) => b.amount),
    createdOn: created.sort().at(-1) ?? null,
    hasResult,
    transferDate: hasResult
      ? mostCommon(paid.filter((b) => !b.counter && b.paidOn).map((b) => b.paidOn as string))
      : null,
    paid: sum(paid, (b) => b.paidAmount),
    transferCount: paid.length - counterCount,
    counterCount,
    unpaidCount: unpaid.length,
    unpaid: sum(unpaid, (b) => b.amount),
  };
}

/**
 * 引落が終わったとみなす月か（終わっていない月の「未入金」は、結果待ちなので滞納に数えない）。
 * その月か、あとの月に引落の結果が入っていれば終わっている。結果がまだ 1 つも入っていないとき（使い始め）は、
 * 旧運用から引き継いだ未入金を落とさないよう、2 か月以上前の月を終わったとみなす
 */
function isSettled(month: string, latestResult: string | null, currentMonth: string): boolean {
  return (latestResult !== null && month <= latestResult) || month <= addMonths(currentMonth, -2);
}

/** 未入金の月数を住戸ごとに数える */
function unpaidMonths(billings: Billing[]): number[] {
  return [...groupBy(billings, (b) => b.key).values()].map((list) => new Set(list.map((b) => b.month)).size);
}

/** その月の引落が終わった時点で、未入金だった住戸の数。あとから入金されたものは、入金日で見分ける */
function trendAt(month: DuesMonth, billings: Billing[]): UnpaidTrend {
  const monthEnd = lastDayOf(month.month);
  // 月末が休みだと、振替は次の月の初めになる
  const closing = month.transferDate && month.transferDate > monthEnd ? month.transferDate : monthEnd;
  const counts = unpaidMonths(
    billings.filter((b) => b.month <= month.month && (!b.paid || (b.paidOn !== null && b.paidOn > closing)))
  );
  return {
    month: month.month,
    one: counts.filter((n) => n === 1).length,
    two: counts.filter((n) => n === 2).length,
    threeOrMore: counts.filter((n) => n >= 3).length,
  };
}

/** 物件名。表示から取れなければ、ログイン名の先頭 5 文字（棟部屋コード）から作る */
function propertyNameOf(billing: Billing): string {
  const code = /^(\d{2})(\d{3})(?!\d)/.exec(billing.key);
  return propertyOfDisplay(billing.member) || (code ? `${code[1]}-${code[2]}` : '');
}

function toUnpaidUnit(key: string, billings: Billing[], members: MemberIndex): UnpaidUnit {
  const ordered = [...billings].sort((a, b) => a.month.localeCompare(b.month));
  const latest = ordered[ordered.length - 1];
  return {
    key,
    propertyName: propertyNameOf(latest),
    member: latest.member,
    fullName: members.fullNameByDisplay.get(latest.member) ?? '',
    months: [...new Set(ordered.map((b) => b.month))],
    amount: sum(ordered, (b) => b.amount),
    result: latest.result,
  };
}

export function buildDues(records: BillingRecord[], today: string, members: MemberIndex = emptyMemberIndex()): DuesView {
  const currentMonth = today.slice(0, 7);
  const start = addMonths(currentMonth, 1 - DUES_MONTHS);
  // 分けて読んでいるあいだに請求の月が直されても、同じレコードを 2 回数えない
  const billings = [...new Map(records.map((r) => [r.$id.value, toBilling(r)])).values()];
  const byMonth = groupBy(billings, (b) => b.month);
  if (!byMonth.has(currentMonth)) byMonth.set(currentMonth, []);

  // 旧運用から引き継いだ未入金だけが入っている月は、請求の全体が分からないので、月ごとの表とグラフには出さない
  const fullCount = Math.max(...[...byMonth.values()].map((list) => list.length)) / 2;
  const months = [...byMonth.entries()]
    .filter(([month, list]) => month >= start && (month >= currentMonth || list.length >= fullCount))
    .map(([month, list]) => toMonth(month, list))
    .sort((a, b) => a.month.localeCompare(b.month));

  const latestResult =
    billings
      .filter((b) => b.hasResult)
      .map((b) => b.month)
      .sort()
      .at(-1) ?? null;
  const settled = billings.filter((b) => isSettled(b.month, latestResult, currentMonth));
  const unpaid = [...groupBy(settled.filter((b) => !b.paid), (b) => b.key).entries()]
    .map(([key, list]) => toUnpaidUnit(key, list, members))
    .sort(
      (a, b) =>
        b.months.length - a.months.length ||
        a.propertyName.localeCompare(b.propertyName, 'ja', { numeric: true }) ||
        a.key.localeCompare(b.key)
    );
  return {
    currentMonth,
    months,
    unpaid,
    trend: months.filter((m) => m.hasResult).map((m) => trendAt(m, settled)),
  };
}
