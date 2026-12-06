/**
 * 事務員が台帳の所有状況・駐車場の契約を直接登録・更新するときの、入力の確認と書き込みの組み立て（OFFICE.md 0-7）。
 * 名義変更・氏名の変更（_office-ledger.ts）と同じく、1 回の bulkRequest で台帳と台帳の更新記録を書き、その日のうちなら取り消せる。
 * kintone に頼らない関数だけを置き、テストしやすくする。
 *
 * 決まり:
 * - 今月 1 日（日本時間）より前の期間は変えない（請求を締めた月を変えないため。どの月まで締めたかは、まだ Worker では分からない）
 * - 駐車場の契約は月単位（請求は、期間が請求月に 1 日でも重なれば 1 か月分のため）。開始はその月の 1 日、終了はその月の末日
 * - 所有状況で変えるのは期間だけ。管理費・修繕積立費は M_物件からルックアップで写るので変えない
 */

import {
  BulkRequest,
  LedgerApps,
  LedgerOwnership,
  LogRecord,
  Parsed,
  formatJapaneseDate,
  formatJapaneseMonth,
  isValidDate,
  jstDate,
  ownedOn,
  post,
  previousDay,
  put,
  value,
} from './_office-ledger';

export const RECORD_TYPES = ['駐車場の登録', '駐車場の終了', '駐車場の変更', '所有期間の変更'] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

export function isRecordType(type: string): type is RecordType {
  return (RECORD_TYPES as readonly string[]).includes(type);
}

interface Field<T> {
  value: T;
}

/** M_組合員駐車場契約（書き換えに使うフィールド） */
export interface RecordParking {
  $id: Field<string>;
  $revision: Field<string>;
  member: Field<string>;
  user: Field<{ code: string; name: string }[]>;
  start_date: Field<string | null>;
  end_date: Field<string | null>;
  parking_fee: Field<string | null>;
  status: Field<string>;
}

export interface ParkingAddInput {
  type: '駐車場の登録';
  submitKey: string;
  propertyName: string;
  /** 'YYYY-MM'。その月の 1 日から */
  startMonth: string;
  fee: number;
}

export interface ParkingEndInput {
  type: '駐車場の終了';
  submitKey: string;
  propertyName: string;
  parkingId: string;
  /** 'YYYY-MM'。その月の末日まで */
  endMonth: string;
}

export interface ParkingChangeInput {
  type: '駐車場の変更';
  submitKey: string;
  propertyName: string;
  parkingId: string;
  startMonth: string;
  /** '' なら終了日なし（続く） */
  endMonth: string;
  fee: number;
}

export interface OwnershipPeriodInput {
  type: '所有期間の変更';
  submitKey: string;
  propertyName: string;
  ownershipId: string;
  startDate: string;
  /** '' なら終了日なし（続く） */
  endDate: string;
}

export type RecordInput = ParkingAddInput | ParkingEndInput | ParkingChangeInput | OwnershipPeriodInput;

/** 今の台帳の状態（Worker が kintone から読んで渡す） */
export interface RecordContext {
  today: string;
  /** その物件の所有状況（すべて） */
  propertyOwnerships: LedgerOwnership[];
  /** 書き換える駐車場の契約（駐車場の終了・変更のとき。見つからなければ null） */
  parking?: RecordParking | null;
}

export interface RecordPlan {
  /** 台帳への書き込み（台帳の更新記録の追加は含まない） */
  requests: BulkRequest[];
  logRecord: Record<string, { value: string }>;
  summary: string[];
  warnings: string[];
  notices: string[];
}

const SUBMIT_KEY_PATTERN = /^[A-Za-z0-9-]{8,64}$/;
const PROPERTY_PATTERN = /^\d{2}-\d{3,4}$/;
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const ID_PATTERN = /^\d{1,10}$/;
const MAX_FEE = 100000;
/** 開始・終了に選べるのは、今月から何か月先までか（打ちまちがいを防ぐ） */
const MAX_MONTHS_AHEAD = 36;

const ACCOUNTANT_THIS_MONTH = '今月分の請求をすでに作っていたら、今月分は手で直してください';

function text(body: Record<string, unknown>, key: string): string {
  const v = body[key];
  return typeof v === 'string' ? v.trim() : '';
}

function parseFee(raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= MAX_FEE ? n : null;
}

/** 'YYYY-MM' の 1 日 */
export function firstDayOf(month: string): string {
  return `${month}-01`;
}

/** 'YYYY-MM' の末日 */
export function lastDayOf(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/** 'YYYY-MM-DD' の翌日 */
function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** 今月 1 日（これより前の期間は変えない） */
export function earliestEditable(today: string): string {
  return `${today.slice(0, 7)}-01`;
}

/** 今月から n か月先の 'YYYY-MM' */
function monthAhead(today: string, n: number): string {
  const [y, m] = today.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

function tooEarlyMessage(today: string): string {
  return `${formatJapaneseMonth(earliestEditable(today))}より前の期間は、ここでは変えられません（請求を締めた月を変えないため）。管理者に頼んでください`;
}

function checkMonthRange(month: string, today: string, label: string): string[] {
  if (!MONTH_PATTERN.test(month)) return [`${label}を選んでください`];
  if (month < today.slice(0, 7)) return [tooEarlyMessage(today)];
  if (month > monthAhead(today, MAX_MONTHS_AHEAD)) return [`${label}が先すぎます。選びまちがいがないか確かめてください`];
  return [];
}

/** 画面から届いた入力を確かめる。エラーは画面にそのまま出せる日本語で返す */
export function parseRecordInput(body: unknown, today: string): Parsed<RecordInput> {
  if (typeof body !== 'object' || body === null) return { ok: false, errors: ['入力の形が正しくありません'] };
  const data = body as Record<string, unknown>;
  const type = text(data, 'type');
  if (!isRecordType(type)) return { ok: false, errors: ['手続きを選んでください'] };
  const errors: string[] = [];
  const submitKey = text(data, 'submitKey');
  if (!SUBMIT_KEY_PATTERN.test(submitKey)) {
    errors.push('画面を開き直して、もう一度入力してください（送信キーが正しくありません）');
  }
  const propertyName = text(data, 'propertyName');
  if (!PROPERTY_PATTERN.test(propertyName)) errors.push('お部屋を選び直してください');

  if (type === '所有期間の変更') {
    const ownershipId = text(data, 'ownershipId');
    if (!ID_PATTERN.test(ownershipId)) errors.push('直す所有の記録を選び直してください');
    const startDate = text(data, 'startDate');
    if (!isValidDate(startDate)) errors.push('開始日を入れてください');
    const endDate = text(data, 'endDate');
    if (endDate && !isValidDate(endDate)) errors.push('終了日の形が正しくありません');
    if (isValidDate(startDate) && endDate && isValidDate(endDate) && endDate < startDate) {
      errors.push('終了日は、開始日と同じ日か、それより後にしてください');
    }
    return errors.length > 0
      ? { ok: false, errors }
      : { ok: true, value: { type, submitKey, propertyName, ownershipId, startDate, endDate } };
  }

  if (type === '駐車場の登録') {
    const startMonth = text(data, 'startMonth');
    errors.push(...checkMonthRange(startMonth, today, '開始の月'));
    const fee = parseFee(data.fee);
    if (fee === null) errors.push(`月額は 0 から ${MAX_FEE} までの整数（円）で入れてください`);
    return errors.length > 0 || fee === null
      ? { ok: false, errors }
      : { ok: true, value: { type, submitKey, propertyName, startMonth, fee } };
  }

  const parkingId = text(data, 'parkingId');
  if (!ID_PATTERN.test(parkingId)) errors.push('駐車場の契約を選び直してください');
  if (type === '駐車場の終了') {
    const endMonth = text(data, 'endMonth');
    errors.push(...checkMonthRange(endMonth, today, '終了の月'));
    return errors.length > 0
      ? { ok: false, errors }
      : { ok: true, value: { type, submitKey, propertyName, parkingId, endMonth } };
  }

  const startMonth = text(data, 'startMonth');
  if (!MONTH_PATTERN.test(startMonth)) errors.push('開始の月を選んでください');
  const endMonth = text(data, 'endMonth');
  if (endMonth) errors.push(...checkMonthRange(endMonth, today, '終了の月'));
  if (MONTH_PATTERN.test(startMonth) && endMonth && endMonth < startMonth) {
    errors.push('終了の月は、開始の月と同じか、それより後にしてください');
  }
  const fee = parseFee(data.fee);
  if (fee === null) errors.push(`月額は 0 から ${MAX_FEE} までの整数（円）で入れてください`);
  return errors.length > 0 || fee === null
    ? { ok: false, errors }
    : { ok: true, value: { type, submitKey, propertyName, parkingId, startMonth, endMonth, fee } };
}

/** 取り消して期間を空にした記録か（終了日が開始日より前） */
function isEmptyPeriod(start: string | null, end: string | null): boolean {
  return Boolean(start && end && end < start);
}

/** その住戸の、今日所有中の組合員（ただ 1 件でなければエラーの文） */
function currentOwner(ctx: RecordContext): LedgerOwnership | string {
  const owned = ctx.propertyOwnerships.filter((o) => ownedOn(o, ctx.today));
  if (owned.length === 0) {
    return 'このお部屋には、いま所有している組合員が登録されていません。駐車場の契約者がいないので登録できません';
  }
  if (owned.length > 1) return 'このお部屋は所有の記録が重なっています。管理者に台帳の確認を頼んでください';
  return owned[0];
}

/** 駐車場の契約が、その住戸のものか（契約者の表示の先頭が物件名か、その住戸を持っていた組合員のログイン名か） */
function parkingBelongs(parking: RecordParking, ctx: RecordContext, propertyName: string): boolean {
  const display = parking.member.value;
  if (display.startsWith(propertyName) && !/^\d/.test(display.slice(propertyName.length))) return true;
  const code = parking.user.value[0]?.code;
  return Boolean(code && ctx.propertyOwnerships.some((o) => o.user.value[0]?.code === code));
}

function yen(n: number): string {
  return `${n.toLocaleString('ja-JP')} 円`;
}

function period(start: string | null, end: string | null): string {
  const s = start ? formatJapaneseDate(start) : '（開始日なし）';
  return end ? `${s} 〜 ${formatJapaneseDate(end)}` : `${s} 〜（続く）`;
}

function logRecord(
  input: RecordInput,
  member: string,
  enteredBy: string,
  enteredAt: string,
  keyDate: string,
  before: unknown,
  after: unknown
): Record<string, { value: string }> {
  return {
    type: value(input.type),
    status: value('反映済み'),
    property: value(input.propertyName),
    old_member: value(member),
    new_name: value(''),
    switch_date: value(keyDate),
    before: value(JSON.stringify(before)),
    after: value(JSON.stringify(after)),
    entered_by: value(enteredBy),
    entered_at: value(enteredAt),
    submit_key: value(input.submitKey),
  };
}

function done(
  requests: BulkRequest[],
  record: Record<string, { value: string }>,
  summary: string[],
  warnings: string[],
  notices: string[]
): Parsed<RecordPlan> {
  return { ok: true, value: { requests, logRecord: record, summary, warnings, notices } };
}

/** 書き込みを組み立てる（入力の種類ごと） */
export function planRecord(
  input: RecordInput,
  ctx: RecordContext,
  apps: LedgerApps,
  enteredBy: string,
  enteredAt: string
): Parsed<RecordPlan> {
  if (input.type === '所有期間の変更') return planOwnershipPeriod(input, ctx, apps, enteredBy, enteredAt);
  if (!apps.parking) {
    return { ok: false, errors: ['駐車場契約のアプリが設定されていないので、駐車場の契約を変えられません。管理者に頼んでください'] };
  }
  if (input.type === '駐車場の登録') return planParkingAdd(input, ctx, apps.parking, enteredBy, enteredAt);
  const parking = ctx.parking;
  if (!parking || !parkingBelongs(parking, ctx, input.propertyName)) {
    return { ok: false, errors: ['この住戸の駐車場の契約が見つかりません。画面を開き直してください'] };
  }
  if (parking.status.value === '無効') {
    return { ok: false, errors: ['この契約は「無効」になっています。管理者に台帳の確認を頼んでください'] };
  }
  return input.type === '駐車場の終了'
    ? planParkingEnd(input, ctx, parking, apps.parking, enteredBy, enteredAt)
    : planParkingChange(input, ctx, parking, apps.parking, enteredBy, enteredAt);
}

function planParkingAdd(
  input: ParkingAddInput,
  ctx: RecordContext,
  app: string,
  enteredBy: string,
  enteredAt: string
): Parsed<RecordPlan> {
  const owner = currentOwner(ctx);
  if (typeof owner === 'string') return { ok: false, errors: [owner] };
  const member = owner.member.value;
  const start = firstDayOf(input.startMonth);
  const requests = [
    post(app, {
      member: value(member),
      start_date: value(start),
      parking_fee: value(String(input.fee)),
      status: value('有効'),
    }),
  ];
  const summary = [
    `${member} 様の駐車場の契約を、${formatJapaneseDate(start)} から（終了日なし）、月額 ${yen(input.fee)} で登録します`,
  ];
  const notices = [
    `会計担当へ: ${member} 様の駐車場代（月額 ${yen(input.fee)}）が ${formatJapaneseMonth(start)}分から請求に入ります${
      input.startMonth === ctx.today.slice(0, 7) ? `。${ACCOUNTANT_THIS_MONTH}` : ''
    }`,
  ];
  const after = { summary, start_date: start };
  return done(requests, logRecord(input, member, enteredBy, enteredAt, start, {}, after), summary, [], notices);
}

function parkingBefore(p: RecordParking) {
  return {
    parking: {
      id: p.$id.value,
      start_date: p.start_date.value ?? '',
      end_date: p.end_date.value ?? '',
      parking_fee: p.parking_fee.value ?? '',
    },
  };
}

function planParkingEnd(
  input: ParkingEndInput,
  ctx: RecordContext,
  parking: RecordParking,
  app: string,
  enteredBy: string,
  enteredAt: string
): Parsed<RecordPlan> {
  const errors: string[] = [];
  const start = parking.start_date.value;
  const oldEnd = parking.end_date.value;
  const end = lastDayOf(input.endMonth);
  if (oldEnd && oldEnd < earliestEditable(ctx.today)) errors.push(tooEarlyMessage(ctx.today));
  if (start && end < start) errors.push(`終了の月は、契約の開始（${formatJapaneseDate(start)}）より後にしてください`);
  if (oldEnd === end) errors.push('この契約は、もうその月で終わることになっています');
  if (errors.length > 0) return { ok: false, errors };
  const member = parking.member.value;
  const requests = [put(app, parking.$id.value, parking.$revision.value, { end_date: value(end) })];
  const summary = [
    `${member} 様の駐車場の契約（${period(start, oldEnd)}）を、${formatJapaneseDate(end)} で終えます`,
  ];
  const notices = [`会計担当へ: ${member} 様の駐車場代は ${formatJapaneseMonth(end)}分までで、請求から外れます`];
  const after = { summary };
  return done(
    requests,
    logRecord(input, member, enteredBy, enteredAt, end, parkingBefore(parking), after),
    summary,
    [],
    notices
  );
}

function planParkingChange(
  input: ParkingChangeInput,
  ctx: RecordContext,
  parking: RecordParking,
  app: string,
  enteredBy: string,
  enteredAt: string
): Parsed<RecordPlan> {
  const earliest = earliestEditable(ctx.today);
  const oldStart = parking.start_date.value;
  const oldEnd = parking.end_date.value;
  const oldFee = parking.parking_fee.value === null || parking.parking_fee.value === '' ? null : Number(parking.parking_fee.value);
  // 月が変わらなければ、今の日付のまま（移行した契約などで、月の途中の日付が入っていることがある）
  const start = oldStart?.slice(0, 7) === input.startMonth ? oldStart : firstDayOf(input.startMonth);
  const end = input.endMonth ? (oldEnd?.slice(0, 7) === input.endMonth ? oldEnd : lastDayOf(input.endMonth)) : null;

  const changes: Record<string, { value: string }> = {};
  const lines: string[] = [];
  const errors: string[] = [];
  if (start !== oldStart) {
    if (!oldStart || oldStart < earliest || start < earliest) errors.push(tooEarlyMessage(ctx.today));
    changes.start_date = value(start);
    lines.push(`開始日を ${oldStart ? formatJapaneseDate(oldStart) : '（なし）'} から ${formatJapaneseDate(start)} に`);
  }
  if (end !== oldEnd) {
    if ((oldEnd && oldEnd < earliest) || (end && end < earliest)) errors.push(tooEarlyMessage(ctx.today));
    changes.end_date = value(end ?? '');
    lines.push(
      end
        ? `終了日を ${oldEnd ? formatJapaneseDate(oldEnd) : '（なし）'} から ${formatJapaneseDate(end)} に`
        : `終了日 ${formatJapaneseDate(oldEnd as string)} を消して、続く契約に`
    );
  }
  if (input.fee !== oldFee) {
    if (oldEnd && oldEnd < earliest) errors.push(tooEarlyMessage(ctx.today));
    changes.parking_fee = value(String(input.fee));
    lines.push(`月額を ${oldFee === null ? '（なし）' : yen(oldFee)} から ${yen(input.fee)} に`);
  }
  if (end && end < start) errors.push('終了の月は、開始の月と同じか、それより後にしてください');
  if (lines.length === 0) errors.push('変えるところがありません。開始・終了の月や月額を変えてから「確かめる」を押してください');
  if (errors.length > 0) return { ok: false, errors: [...new Set(errors)] };

  const member = parking.member.value;
  const requests = [put(app, parking.$id.value, parking.$revision.value, changes)];
  const summary = [`${member} 様の駐車場の契約（${period(oldStart, oldEnd)}）の、${lines.join('、')}変えます`];
  const notices = [`会計担当へ: ${member} 様の駐車場代の請求が変わります（${lines.join('、')}）。${ACCOUNTANT_THIS_MONTH}`];
  return done(
    requests,
    logRecord(input, member, enteredBy, enteredAt, '', parkingBefore(parking), { summary }),
    summary,
    [],
    notices
  );
}

/** 所有の状況を、期間と今日から決める */
function ownershipStatus(start: string, end: string | null, today: string): string {
  if (end && end < today) return '譲渡済';
  return start > today ? '所有前' : '所有中';
}

function planOwnershipPeriod(
  input: OwnershipPeriodInput,
  ctx: RecordContext,
  apps: LedgerApps,
  enteredBy: string,
  enteredAt: string
): Parsed<RecordPlan> {
  const target = ctx.propertyOwnerships.find((o) => o.$id.value === input.ownershipId);
  if (!target) return { ok: false, errors: ['この住戸の所有の記録が見つかりません。画面を開き直してください'] };
  const earliest = earliestEditable(ctx.today);
  const oldStart = target.start_date.value;
  const oldEnd = target.end_date.value;
  const start = input.startDate;
  const end = input.endDate || null;
  const errors: string[] = [];
  if (isEmptyPeriod(oldStart, oldEnd)) {
    errors.push('この記録は取り消されたものです。直せません');
  }
  if (start === oldStart && end === oldEnd) {
    errors.push('期間が変わっていません。開始日か終了日を変えてから「確かめる」を押してください');
  }
  if (start !== oldStart && (!oldStart || oldStart < earliest || start < earliest)) errors.push(tooEarlyMessage(ctx.today));
  if (end !== oldEnd && ((oldEnd && oldEnd < earliest) || (end && end < earliest))) errors.push(tooEarlyMessage(ctx.today));

  // ほかの所有の記録（取り消したものは除く）と期間が重ならないこと
  const others = ctx.propertyOwnerships.filter(
    (o) => o.$id.value !== target.$id.value && !isEmptyPeriod(o.start_date.value, o.end_date.value)
  );
  for (const o of others) {
    const s2 = o.start_date.value;
    const e2 = o.end_date.value;
    if ((!e2 || start <= e2) && (!end || !s2 || s2 <= end)) {
      errors.push(`${o.member.value} 様の所有（${period(s2, e2)}）と期間が重なります`);
    }
  }
  if (errors.length > 0) return { ok: false, errors: [...new Set(errors)] };

  const status = ownershipStatus(start, end, ctx.today);
  const member = target.member.value;
  const record: Record<string, { value: string }> = {
    start_date: value(start),
    end_date: value(end ?? ''),
  };
  if (status !== target.status.value) record.status = value(status);
  const requests = [put(apps.ownership, target.$id.value, target.$revision.value, record)];
  const summary = [
    `${member} 様の所有の期間を、${period(oldStart, oldEnd)} から ${period(start, end)} に変えます${
      status !== target.status.value ? `（状況も「${target.status.value}」から「${status}」に）` : ''
    }`,
  ];

  // 前後の所有とのあいだに、だれも所有していない期間ができないか（請求のない期間になる）
  const warnings: string[] = [];
  const periods = [...others.map((o) => ({ s: o.start_date.value ?? '', e: o.end_date.value })), { s: start, e: end }].sort(
    (a, b) => a.s.localeCompare(b.s)
  );
  for (let i = 1; i < periods.length; i++) {
    const prevEnd = periods[i - 1].e;
    if (prevEnd && periods[i].s > nextDay(prevEnd)) {
      warnings.push(
        `${formatJapaneseDate(nextDay(prevEnd))} から ${formatJapaneseDate(previousDay(periods[i].s))} まで、だれも所有していない期間ができます（管理費・修繕積立費の請求がない期間になります）`
      );
    }
  }
  const notices = [
    `会計担当へ: ${member} 様の管理費・修繕積立費の請求の期間が変わります（${period(start, end)}）。${ACCOUNTANT_THIS_MONTH}`,
  ];
  const before = {
    ownership: { id: target.$id.value, start_date: oldStart ?? '', end_date: oldEnd ?? '', status: target.status.value },
  };
  return done(
    requests,
    logRecord(input, member, enteredBy, enteredAt, '', before, { summary }),
    summary,
    warnings,
    notices
  );
}

function str(record: LogRecord, code: string): string {
  const v = record[code]?.value;
  return typeof v === 'string' ? v : '';
}

/** 取り消しの書き込み（所有状況・駐車場の契約の登録・更新）。その日（日本時間）の「反映済み」の記録だけ */
export function planRecordCancel(
  log: LogRecord,
  apps: LedgerApps,
  today: string,
  canceledBy: string,
  canceledAt: string
): Parsed<BulkRequest[]> {
  if (str(log, 'status') !== '反映済み') return { ok: false, errors: ['この記録は、すでに取り消されています'] };
  if (jstDate(str(log, 'entered_at')) !== today) {
    return { ok: false, errors: ['取り消せるのは、その日の更新だけです。前の日の更新は、管理者に直してもらってください'] };
  }
  let before: Record<string, unknown>;
  let after: Record<string, unknown>;
  try {
    before = JSON.parse(str(log, 'before')) as Record<string, unknown>;
    after = JSON.parse(str(log, 'after')) as Record<string, unknown>;
  } catch {
    return { ok: false, errors: ['記録の中身が読めません。管理者に直してもらってください'] };
  }
  const closeLog = put(apps.log, str(log, '$id'), null, {
    status: value('取り消し'),
    canceled_by: value(canceledBy),
    canceled_at: value(canceledAt),
  });
  const missing: Parsed<BulkRequest[]> = {
    ok: false,
    errors: ['取り消しに使う記録が足りません。管理者に直してもらってください'],
  };
  const type = str(log, 'type');

  if (type === '所有期間の変更') {
    const o = before.ownership as { id: string; start_date: string; end_date: string; status: string } | undefined;
    if (!o) return missing;
    return {
      ok: true,
      value: [
        put(apps.ownership, o.id, null, {
          start_date: value(o.start_date),
          end_date: value(o.end_date),
          status: value(o.status),
        }),
        closeLog,
      ],
    };
  }

  if (!apps.parking) {
    return { ok: false, errors: ['駐車場契約のアプリが設定されていないので、取り消せません。管理者に頼んでください'] };
  }
  if (type === '駐車場の登録') {
    // 作った契約は消さずに「無効」にし、期間も空にする（請求アプリが状況を見なくても請求されないように）
    const id = (after.ids as { parking?: string } | undefined)?.parking;
    const start = typeof after.start_date === 'string' ? after.start_date : '';
    if (!id || !isValidDate(start)) return missing;
    return {
      ok: true,
      value: [put(apps.parking, id, null, { status: value('無効'), end_date: value(previousDay(start)) }), closeLog],
    };
  }
  const p = before.parking as { id: string; start_date: string; end_date: string; parking_fee: string } | undefined;
  if (!p) return missing;
  return {
    ok: true,
    value: [
      put(apps.parking, p.id, null, {
        start_date: value(p.start_date),
        end_date: value(p.end_date),
        parking_fee: value(p.parking_fee),
      }),
      closeLog,
    ],
  };
}
