/**
 * 空いた契約駐車場を来客用にする・来客用を終える（OFFICE.md 0-9-1-2）の判定と計算。
 * kintone に頼らないので、テストしやすいように分けている（workers/test/office-parking-usage.test.ts）。読み書きは office.ts が行う。
 *
 * - 来客用にする: 用途を「来客用」にし、有効期間に行を 1 つ足す（期間の名前は SWITCH_LABEL。終了日が空なら終わり未定）
 * - 来客用を終える: いまの期間の行の終了日を、来客用の最後の日にする。用途はすぐには変えない（最後の日までの予約を表に出すため）
 *   有効期間の行がない（いつでも予約できる）来客用は、最後の日までの行を足して終える
 * - 用途を「契約」に戻す: この画面で足した期間がすべて終わったら、毎日の定期実行が戻す（事務員は用途を気にしなくてよい）
 * だれがいつ切り替えたかは、M_駐車場の備考に 1 行足す（kintone の更新者は API トークンの名前になるため）
 */

import { Parsed, isValidDate } from './_office-ledger';
import { MAX_RESERVATION_DAYS, Period, addDays } from './_office-parking';

type Field<T> = { value: T };

/** この画面で足す有効期間の行の名前。定期実行が用途を契約に戻すのは、この名前の期間で終わった駐車場だけ */
export const SWITCH_LABEL = '契約の空き';
export const CONTRACT = '契約';
export const VISITOR = '来客用';
/** 備考の長さの上限（kintone の文字列（複数行）に入れすぎないように。超えたら古い行から落とす） */
export const MAX_NOTE_LENGTH = 4000;

/** 有効期間の行（kintone のテーブルの行。id は既存の行だけ） */
export interface PeriodRow {
  id?: string;
  label: string;
  start: string;
  end: string;
}

/** 切り替えに読む M_駐車場のレコード */
export interface UsageSpaceRecord {
  $id: Field<string>;
  $revision: Field<string>;
  code: Field<string>;
  number: Field<string>;
  section: Field<string>;
  name: Field<string>;
  usage: Field<string>;
  availability: Field<string>;
  note?: Field<string>;
  periods: Field<
    {
      id?: string;
      value: { period_label: Field<string>; period_start: Field<string | null>; period_end: Field<string | null> };
    }[]
  >;
}

export const USAGE_SPACE_FIELDS = ['$id', '$revision', 'code', 'number', 'section', 'name', 'usage', 'availability', 'periods'];

/** 画面に出す、切り替えられる駐車場 */
export interface UsageSpaceView {
  id: string;
  revision: string;
  code: string;
  section: string;
  number: string;
  name: string;
  usage: string;
  availability: string;
  /** 正しい期間の行（開始日の順） */
  periods: Period[];
  /** できること。start: 来客用にする、end: 来客用を終える、none: どちらもできない（reason に理由） */
  mode: 'start' | 'end' | 'none';
  /** 来客用を終えるときに書き換える期間（mode が end のとき。有効期間の行がない来客用は null） */
  current: Period | null;
  reason: string;
}

export function periodRows(record: Pick<UsageSpaceRecord, 'periods'>): PeriodRow[] {
  return (record.periods?.value ?? []).map((row) => ({
    id: row.id,
    label: row.value.period_label?.value ?? '',
    start: row.value.period_start?.value ?? '',
    end: row.value.period_end?.value ?? '',
  }));
}

/** 正しい期間の行か（開始日があり、終了日は空か開始日以後） */
export function isValidRow(row: PeriodRow): boolean {
  return isValidDate(row.start) && (row.end === '' || (isValidDate(row.end) && row.start <= row.end));
}

/** 2 つの期間が 1 日でも重なるか（終了日が空なら終わりなし） */
export function periodsOverlap(a: Pick<PeriodRow, 'start' | 'end'>, b: Pick<PeriodRow, 'start' | 'end'>): boolean {
  return (a.end === '' || b.start <= a.end) && (b.end === '' || a.start <= b.end);
}

/**
 * 来客用を終えるときに書き換える行の番号（rows の中の番号）。今日以後も続く期間（終了日が空か今日以後）のうち、
 * いちばん早く始まるもの。なければ -1
 */
export function currentRowIndex(rows: PeriodRow[], today: string): number {
  let found = -1;
  rows.forEach((row, i) => {
    if (!isValidRow(row) || (row.end !== '' && row.end < today)) return;
    if (found < 0 || row.start < rows[found].start) found = i;
  });
  return found;
}

/** 切り替えの画面に出す駐車場か（契約と来客用で、廃止していないもの） */
export function isSwitchListed(record: Pick<UsageSpaceRecord, 'usage' | 'availability' | 'code'>): boolean {
  const usage = record.usage?.value ?? '';
  return (usage === CONTRACT || usage === VISITOR) && record.availability?.value !== '廃止' && (record.code?.value ?? '') !== '';
}

function toPeriod(row: PeriodRow): Period {
  return { label: row.label, start: row.start, end: row.end };
}

export function toUsageSpaceView(record: UsageSpaceRecord, today: string): UsageSpaceView {
  const rows = periodRows(record);
  const usage = record.usage?.value ?? '';
  const valid = rows.filter(isValidRow).sort((a, b) => a.start.localeCompare(b.start));
  const index = usage === VISITOR ? currentRowIndex(rows, today) : -1;
  let mode: UsageSpaceView['mode'] = 'start';
  let reason = '';
  if (index >= 0) mode = 'end';
  else if (usage === VISITOR && valid.length === 0) {
    mode = 'end';
  } else if (usage !== CONTRACT && usage !== VISITOR) {
    mode = 'none';
    reason = `用途が「${usage || 'なし'}」の駐車場は切り替えられません`;
  }
  return {
    id: record.$id.value,
    revision: record.$revision?.value ?? '',
    code: record.code.value,
    section: record.section?.value ?? '',
    number: record.number?.value ?? '',
    name: record.name?.value || record.code.value,
    usage,
    availability: record.availability?.value ?? '',
    periods: valid.map(toPeriod),
    mode,
    current: index >= 0 ? toPeriod(rows[index]) : null,
    reason,
  };
}

// ---- 入力 ----

export type UsageSwitchInput =
  | { action: 'start'; start: string; end: string; revision: string }
  | { action: 'end'; lastDay: string; revision: string };

const REVISION_PATTERN = /^\d{1,10}$/;

/** 来客用にする・来客用を終えるの入力を確かめる（日付の前後は plan で確かめる） */
export function parseUsageSwitchInput(body: unknown): Parsed<UsageSwitchInput> {
  if (typeof body !== 'object' || body === null) return { ok: false, errors: ['入力が読めませんでした'] };
  const b = body as Record<string, unknown>;
  const revision = typeof b.revision === 'string' || typeof b.revision === 'number' ? String(b.revision) : '';
  const errors: string[] = [];
  if (!REVISION_PATTERN.test(revision)) errors.push('画面を開き直してから、もう一度切り替えてください（版がありません）');
  if (b.action === 'start') return parseStartInput(b, revision, errors);
  if (b.action === 'end') return parseEndInput(b, revision, errors);
  return { ok: false, errors: ['何をするか（来客用にする・来客用を終える）が分かりません'] };
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function parseStartInput(b: Record<string, unknown>, revision: string, errors: string[]): Parsed<UsageSwitchInput> {
  const start = text(b.start);
  const end = text(b.end);
  if (!isValidDate(start)) errors.push('来客用にする最初の日を入れてください');
  if (end !== '' && !isValidDate(end)) errors.push('来客用の最後の日の形が正しくありません');
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: { action: 'start', start, end, revision } };
}

function parseEndInput(b: Record<string, unknown>, revision: string, errors: string[]): Parsed<UsageSwitchInput> {
  const lastDay = text(b.lastDay);
  if (!isValidDate(lastDay)) errors.push('来客用の最後の日を入れてください');
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: { action: 'end', lastDay, revision } };
}

// ---- 書き換えの計画 ----

export interface UsagePlan {
  usage: string;
  rows: PeriodRow[];
  /** 備考に足す 1 行（日付・内容・受付した事務員） */
  noteLine: string;
  /** 予約が残っていないか確かめる期間（日本時間の日付。from の 0 時から to の翌日の 0 時まで。to が空なら終わりなし）。来客用にするときは null */
  reservationCheck: { from: string; to: string } | null;
}

function formatPeriod(start: string, end: string): string {
  return `${start}〜${end || '終わり未定'}`;
}

/** 重なった期間の行の説明（「年末年始（2026-12-29〜2027-01-03）、…」） */
function describeRows(rows: PeriodRow[]): string {
  return rows.map((r) => (r.label || '期間') + '（' + formatPeriod(r.start, r.end) + '）').join('、');
}

/** この画面で足した期間がすべて今日より前に終わっていれば、用途を契約に戻してよい */
export function shouldRevertToContract(rows: PeriodRow[], today: string): boolean {
  const valid = rows.filter(isValidRow).sort((a, b) => a.start.localeCompare(b.start));
  if (valid.length === 0) return false;
  const last = valid.at(-1);
  return valid.every((row) => row.end !== '' && row.end < today) && last?.label === SWITCH_LABEL;
}

/** 来客用にする。用途を来客用にし、期間の行を足す */
export function planStart(
  space: UsageSpaceView,
  rows: PeriodRow[],
  input: { start: string; end: string },
  today: string,
  clerk: string
): Parsed<UsagePlan> {
  if (space.availability === '廃止') return { ok: false, errors: ['廃止した駐車場は切り替えられません'] };
  if (space.mode === 'none') return { ok: false, errors: [space.reason] };
  if (space.mode === 'end') {
    const period = space.current ? formatPeriod(space.current.start, space.current.end) : 'いつでも';
    return { ok: false, errors: [`もう来客用にしています（${period}）。終えるときは「来客用を終える」を使ってください`] };
  }
  const errors: string[] = [];
  if (input.start < today) errors.push('来客用にする最初の日は、今日か今日より後にしてください');
  if (input.end !== '' && input.end < input.start) errors.push('来客用の最後の日は、最初の日より後にしてください');
  const overlapping = rows.filter((row) => isValidRow(row) && periodsOverlap(row, input));
  if (overlapping.length > 0) {
    errors.push(`有効期間のほかの行と重なります: ${describeRows(overlapping)}`);
  }
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      usage: VISITOR,
      rows: [...rows, { label: SWITCH_LABEL, start: input.start, end: input.end }],
      noteLine: `${today} 来客用にする ${formatPeriod(input.start, input.end)}（受付: ${clerk}）`,
      reservationCheck: null,
    },
  };
}

/**
 * 来客用を終える。いまの期間の終了日を最後の日にする（最初の日の前の日なら、その行を消す＝来客用にするのをやめる）。
 * この画面で足した期間がそれで全部終わっていれば（最後の日が昨日以前）、用途もすぐ契約に戻す。
 * 行を消して 1 つも残らないときも戻す（来客用のままだと「いつでも予約できる」になってしまうため）
 */
export function planEnd(
  space: UsageSpaceView,
  rows: PeriodRow[],
  input: { lastDay: string },
  today: string,
  clerk: string
): Parsed<UsagePlan> {
  if (space.usage === VISITOR && !rows.some(isValidRow)) return planEndAlways(rows, input, today, clerk);
  const index = space.usage === VISITOR ? currentRowIndex(rows, today) : -1;
  if (index < 0) return { ok: false, errors: ['いま来客用にしている期間がありません'] };
  const target = rows[index];
  const errors: string[] = [];
  const yesterday = addDays(today, -1);
  const dayBefore = addDays(target.start, -1);
  if (input.lastDay < yesterday) errors.push('来客用の最後の日は、昨日より前にはできません');
  if (input.lastDay < dayBefore) errors.push(`来客用の最後の日は、最初の日（${target.start}）の前の日より前にはできません`);
  const changed: PeriodRow = { ...target, end: input.lastDay };
  const removed = input.lastDay === dayBefore;
  const others = rows.filter((row, i) => i !== index && isValidRow(row) && periodsOverlap(row, changed));
  if (!removed && others.length > 0) {
    errors.push(`有効期間のほかの行と重なります: ${describeRows(others)}`);
  }
  if (errors.length > 0) return { ok: false, errors };
  const next = removed ? rows.filter((_, i) => i !== index) : rows.map((row, i) => (i === index ? changed : row));
  const revert = shouldRevertToContract(next, today) || (target.label === SWITCH_LABEL && !next.some(isValidRow));
  const range = removed ? formatPeriod(target.start, target.end) : formatPeriod(target.start, input.lastDay);
  const what = removed ? `来客用にするのをやめる（${range}）` : `来客用を終える ${range}`;
  return {
    ok: true,
    value: {
      usage: revert ? CONTRACT : space.usage,
      rows: next,
      noteLine: `${today} ${what}${revert ? '・用途を契約に戻す' : ''}（受付: ${clerk}）`,
      // 最後の日の翌日から、もとの期間の終わりまでに予約が残っていれば断る
      reservationCheck: { from: addDays(input.lastDay, 1), to: target.end },
    },
  };
}

/**
 * 有効期間の行がない（いつでも予約できる）来客用を終える。最後の日までの期間の行を足し、あとは期間のある来客用と同じに扱う。
 * 行の始まりは、いま停めている予約がすべて期間に収まるように、予約の長さの上限だけ前にする。
 * 最後の日が昨日なら、行を足さずにすぐ契約に戻す
 */
function planEndAlways(rows: PeriodRow[], input: { lastDay: string }, today: string, clerk: string): Parsed<UsagePlan> {
  const yesterday = addDays(today, -1);
  if (input.lastDay < yesterday) return { ok: false, errors: ['来客用の最後の日は、昨日より前にはできません'] };
  const revert = input.lastDay === yesterday;
  const row: PeriodRow = { label: SWITCH_LABEL, start: addDays(today, -MAX_RESERVATION_DAYS), end: input.lastDay };
  return {
    ok: true,
    value: {
      usage: revert ? CONTRACT : VISITOR,
      rows: revert ? rows : [...rows, row],
      noteLine: `${today} いつでも予約できる来客用を終える 〜${input.lastDay}${revert ? '・用途を契約に戻す' : ''}（受付: ${clerk}）`,
      reservationCheck: { from: addDays(input.lastDay, 1), to: '' },
    },
  };
}

/** 備考に 1 行足す（長すぎれば古い行から落とす） */
export function appendNote(note: string, line: string): string {
  let text = note.trim() ? `${note.trimEnd()}\n${line}` : line;
  while (text.length > MAX_NOTE_LENGTH && text.includes('\n')) text = text.slice(text.indexOf('\n') + 1);
  return text.slice(-MAX_NOTE_LENGTH);
}

/** kintone に書く有効期間のテーブル（既存の行は id を付けて、そのまま残す） */
export function toPeriodsValue(rows: PeriodRow[]): { id?: string; value: Record<string, { value: string | null }> }[] {
  return rows.map((row) => ({
    ...(row.id ? { id: row.id } : {}),
    value: {
      period_label: { value: row.label },
      period_start: { value: row.start || null },
      period_end: { value: row.end || null },
    },
  }));
}

/** 定期実行で用途を契約に戻す駐車場（来客用で、この画面で足した期間がすべて終わったもの） */
export function revertTargets(
  records: Pick<UsageSpaceRecord, '$id' | 'usage' | 'periods' | 'note'>[],
  today: string
): { id: string; record: Record<string, { value: string }> }[] {
  return records
    .filter((r) => r.usage?.value === VISITOR && shouldRevertToContract(periodRows(r), today))
    .map((r) => ({
      id: r.$id.value,
      record: {
        usage: { value: CONTRACT },
        note: { value: appendNote(r.note?.value ?? '', `${today} 来客用の期間が終わったので用途を契約に戻す（定期実行）`) },
      },
    }));
}
