/**
 * 来客用駐車場・臨時駐車場の予約（OFFICE.md 0-9）の判定と計算。kintone に頼らないので、テストしやすいように分けている
 * （workers/test/office-parking.test.ts）。読み書きは office.ts が行う。
 *
 * 時刻の扱い:
 * - 画面との受け渡しは日本時間の「YYYY-MM-DDTHH:mm」（分はいつも 00。1 時間単位）
 * - kintone の日時フィールドは UTC（「YYYY-MM-DDTHH:mm:ssZ」）。変換は jstToKintone・kintoneToJst で行う
 * - 計算では、日本時間の文字列を「UTC として読んだミリ秒」で比べる（日本に夏時間はないので、9 時間ずらすだけでよい）
 */

import { Parsed, isValidDate } from './_office-ledger';

// ---- kintone のレコード ----

type Field<T> = { value: T };

/** M_駐車区画のレコード */
export interface ParkingSectionRecord {
  section: Field<string>;
  sort_order: Field<string>;
  map_x: Field<string>;
  map_y: Field<string>;
  map_w: Field<string>;
  map_h: Field<string>;
  note: Field<string>;
}

/** M_駐車場のレコード */
export interface ParkingSpaceRecord {
  $id: Field<string>;
  code: Field<string>;
  number: Field<string>;
  section: Field<string>;
  name: Field<string>;
  usage: Field<string>;
  availability: Field<string>;
  periods: Field<{ value: { period_label: Field<string>; period_start: Field<string | null>; period_end: Field<string | null> } }[]>;
}

/** 駐車場予約のレコード */
export interface ReservationRecord {
  $id: Field<string>;
  $revision: Field<string>;
  parking: Field<string>;
  parking_section: Field<string>;
  parking_name: Field<string>;
  parking_usage: Field<string>;
  start_at: Field<string>;
  end_at: Field<string>;
  property: Field<string>;
  /** 予約者（組合員の kintone ユーザー。外部の人の予約では事務局長） */
  reserver: Field<{ code: string; name: string }[]>;
  proxy: Field<string[]>;
  guest_name: Field<string>;
  car_number: Field<string>;
  amount: Field<string>;
  payment: Field<string>;
  paid_on: Field<string | null>;
  status: Field<string>;
  clerk: Field<string>;
  note: Field<string>;
}

export const SECTION_FIELDS = ['section', 'sort_order', 'map_x', 'map_y', 'map_w', 'map_h', 'note'];
export const SPACE_FIELDS = ['$id', 'code', 'number', 'section', 'name', 'usage', 'availability', 'periods'];
export const RESERVATION_FIELDS = [
  '$id',
  '$revision',
  'parking',
  'parking_section',
  'parking_name',
  'parking_usage',
  'start_at',
  'end_at',
  'property',
  'reserver',
  'proxy',
  'guest_name',
  'car_number',
  'amount',
  'payment',
  'paid_on',
  'status',
  'clerk',
  'note',
];

/** 予約できる用途（契約駐車場は予約しない） */
export const RESERVABLE_USAGES = ['来客用', '臨時', '事務所用'];

/**
 * 用途ごとの 1 晩の料金（円。OFFICE.md 0-9-2-1）。料金は駐車場ごとではなく用途で決まるので、M_駐車場には持たない。
 * 変えるときは、ここを直して PR → main へのマージでデプロイする（理事会・総会で決めたとき）。
 * 予約には受けたときの料金（amount）が残るので、変えても過去の予約の金額は変わらない
 */
export const NIGHTLY_FEE_BY_USAGE: Readonly<Record<string, number>> = {
  来客用: 300,
  事務所用: 300,
  臨時: 0, // 広場の臨時駐車場は無料
};

/** 用途の 1 晩の料金。表にない用途（契約など）は 0 */
export function nightlyFee(usage: string): number {
  return Object.hasOwn(NIGHTLY_FEE_BY_USAGE, usage) ? NIGHTLY_FEE_BY_USAGE[usage] : 0;
}
export const PAYMENTS = ['未収', '受領済み'] as const;
export const ACTIVE = '予約中';
export const CANCELLED = '取り消し';

// ---- 時刻 ----

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** 晩の始まりと終わり（午後 6 時〜翌日の午前 9 時。OFFICE.md 0-9-2-1） */
export const NIGHT_START_HOUR = 18;
export const NIGHT_END_HOUR = 9;
/** 何日先まで予約を受けるか（OFFICE.md 0-9-3） */
export const MAX_DAYS_AHEAD = 365;
/** 1 件の予約の長さの上限（打ち間違いで何か月もの予約にならないように。年末年始・お盆でも収まる長さ） */
export const MAX_RESERVATION_DAYS = 31;

const LOCAL_PATTERN = /^(\d{4}-\d{2}-\d{2})T(\d{2}):00$/;
const KINTONE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?Z$/;

/** 日本時間の「YYYY-MM-DDTHH:00」か（正時だけ。日付として正しいか） */
export function isLocalHour(value: string): boolean {
  const match = LOCAL_PATTERN.exec(value);
  return Boolean(match && isValidDate(match[1]) && Number(match[2]) <= 23);
}

/** 日本時間の文字列（日付だけでもよい）を、UTC として読んだミリ秒にする（比べる・数えるため） */
function localMs(value: string): number {
  return Date.parse(value.length === 10 ? `${value}T00:00:00Z` : `${value}:00Z`);
}

function msToLocal(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16);
}

/** 日本時間の「YYYY-MM-DDTHH:mm」を、kintone の日時（UTC）にする */
export function jstToKintone(local: string): string {
  return `${new Date(localMs(local) - 9 * HOUR).toISOString().slice(0, 19)}Z`;
}

/** kintone の日時（UTC）を、日本時間の「YYYY-MM-DDTHH:mm」にする。形が違えば空 */
export function kintoneToJst(value: string | null | undefined): string {
  if (!value || !KINTONE_PATTERN.test(value)) return '';
  return msToLocal(Date.parse(value) + 9 * HOUR);
}

/** 日本時間の日付（YYYY-MM-DD）に日数を足す */
export function addDays(date: string, days: number): string {
  return new Date(localMs(date) + days * DAY).toISOString().slice(0, 10);
}

// ---- 料金（OFFICE.md 0-9-2-1） ----

/**
 * 予約がかかる晩の数。晩は「その日の午後 6 時〜翌日の午前 9 時」。1 時間でもかかれば 1 晩と数える。
 * 例: 13〜17 時 → 0、17〜19 時 → 1、8〜10 時 → 1（前の晩）、20 時〜翌 20 時 → 2
 */
export function countNights(start: string, end: string): number {
  const startMs = localMs(start);
  const endMs = localMs(end);
  if (!(startMs < endMs)) return 0;
  let nights = 0;
  // 開始の前の日の晩（朝 9 時までにかかる）から、終了の日の晩まで
  for (let day = localMs(start.slice(0, 10)) - DAY; day <= localMs(end.slice(0, 10)); day += DAY) {
    const nightStart = day + NIGHT_START_HOUR * HOUR;
    const nightEnd = day + DAY + NIGHT_END_HOUR * HOUR;
    if (startMs < nightEnd && endMs > nightStart) nights += 1;
  }
  return nights;
}

/** 料金 = 晩の数 × 1 晩の料金（M_駐車場の料金。空や数字でなければ 0） */
export function calculateFee(start: string, end: string, pricePerNight: string): number {
  const price = Number(pricePerNight);
  return countNights(start, end) * (Number.isFinite(price) && price > 0 ? price : 0);
}

// ---- 駐車場（予約できるか。OFFICE.md 0-9-1-1） ----

export interface Period {
  label: string;
  start: string;
  /** 空なら終わりは未定（開始日からずっと） */
  end: string;
}

export interface ParkingSpaceView {
  id: string;
  code: string;
  section: string;
  number: string;
  name: string;
  usage: string;
  availability: string;
  pricePerNight: number;
  /** 予約できる期間（日付。両端を含む）。来客用で空なら、いつでも予約できる */
  periods: Period[];
}

export interface ParkingSectionView {
  section: string;
  order: number;
  map: { x: number; y: number; width: number; height: number } | null;
  note: string;
}

function toNumber(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function toSectionView(record: ParkingSectionRecord): ParkingSectionView {
  const [x, y, width, height] = [record.map_x, record.map_y, record.map_w, record.map_h].map((f) => toNumber(f?.value));
  return {
    section: record.section.value,
    order: toNumber(record.sort_order?.value) ?? Number.MAX_SAFE_INTEGER,
    map: x !== null && y !== null && width !== null && height !== null ? { x, y, width, height } : null,
    note: record.note?.value ?? '',
  };
}

/** 区画を並び順で並べる（並び順が同じなら区画の名前の順） */
export function sortSections(sections: ParkingSectionView[]): ParkingSectionView[] {
  return [...sections].sort((a, b) => a.order - b.order || a.section.localeCompare(b.section, 'ja'));
}

export function toSpaceView(record: ParkingSpaceRecord): ParkingSpaceView {
  const periods = (record.periods?.value ?? [])
    .map((row) => ({
      label: row.value.period_label?.value ?? '',
      start: row.value.period_start?.value ?? '',
      end: row.value.period_end?.value ?? '',
    }))
    .filter((p) => isValidDate(p.start) && (p.end === '' || (isValidDate(p.end) && p.start <= p.end)))
    .sort((a, b) => a.start.localeCompare(b.start));
  return {
    id: record.$id.value,
    code: record.code.value,
    section: record.section?.value ?? '',
    number: record.number?.value ?? '',
    name: record.name?.value || record.code.value,
    usage: record.usage?.value ?? '',
    availability: record.availability?.value ?? '',
    pricePerNight: nightlyFee(record.usage?.value ?? ''),
    periods,
  };
}

/** 予約の一覧に出す駐車場（予約できる用途で、廃止していないもの。使用停止は出すが予約はできない） */
export function isListedSpace(space: ParkingSpaceView): boolean {
  return RESERVABLE_USAGES.includes(space.usage) && space.availability !== '廃止' && space.code !== '';
}

/** 駐車場を区画・番号の順に並べる（番号は数として比べ、A・B のような文字は後ろ） */
export function sortSpaces(spaces: ParkingSpaceView[], sections: ParkingSectionView[]): ParkingSpaceView[] {
  const order = new Map(sections.map((s) => [s.section, s.order]));
  const numberKey = (n: string) => (/^\d+$/.test(n) ? Number(n) : Number.MAX_SAFE_INTEGER);
  return [...spaces].sort(
    (a, b) =>
      (order.get(a.section) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.section) ?? Number.MAX_SAFE_INTEGER) ||
      a.section.localeCompare(b.section, 'ja') ||
      numberKey(a.number) - numberKey(b.number) ||
      a.number.localeCompare(b.number, 'ja')
  );
}

/**
 * その駐車場を、その時間に予約できるか。できなければ理由（画面に出すことば）を返す。
 * - 利用が「使用可」でなければできない
 * - 来客用: 有効期間の行がなければいつでも。行があれば、どれかの期間の中に収まるときだけ
 * - 臨時・事務所用: 有効期間のどれかの中に収まるときだけ（行がなければできない）
 * - 契約などほかの用途: できない
 * 期間は日付で、開始日の 0 時から終了日の翌日の 0 時まで。終了日が空なら、開始日からずっと（終わり未定）
 */
export function reservableError(space: ParkingSpaceView, start: string, end: string): string | null {
  if (!RESERVABLE_USAGES.includes(space.usage)) return `${space.name} は予約できる駐車場ではありません（用途: ${space.usage || 'なし'}）`;
  if (space.availability !== '使用可') return `${space.name} は今は使えません（${space.availability || '利用の設定なし'}）`;
  if (space.usage === '来客用' && space.periods.length === 0) return null;
  const inside = space.periods.some(
    (p) => localMs(start) >= localMs(p.start) && (p.end === '' || localMs(end) <= localMs(addDays(p.end, 1)))
  );
  if (inside) return null;
  if (space.periods.length === 0) return `${space.name} は予約できる期間が決まっていません（M_駐車場の有効期間に行を足してください）`;
  const list = space.periods.map((p) => `${p.label || '期間'}（${p.start}〜${p.end || '終わり未定'}）`).join('、');
  return `${space.name} は、予約できる期間の中だけ予約できます: ${list}`;
}

// ---- 予約 ----

export interface ReservationView {
  id: string;
  revision: string;
  parking: string;
  section: string;
  parkingName: string;
  usage: string;
  start: string;
  end: string;
  property: string;
  /** 予約者の kintone のログイン名 */
  reserver: string;
  /** 予約者の表示名 */
  reserverName: string;
  proxy: boolean;
  guestName: string;
  carNumber: string;
  amount: number;
  payment: string;
  paidOn: string;
  status: string;
  clerk: string;
  note: string;
}

export function toReservationView(record: ReservationRecord): ReservationView {
  return {
    id: record.$id.value,
    revision: record.$revision?.value ?? '',
    parking: record.parking.value,
    section: record.parking_section?.value ?? '',
    parkingName: record.parking_name?.value || record.parking.value,
    usage: record.parking_usage?.value ?? '',
    start: kintoneToJst(record.start_at.value),
    end: kintoneToJst(record.end_at.value),
    property: record.property?.value ?? '',
    reserver: record.reserver?.value?.[0]?.code ?? '',
    reserverName: record.reserver?.value?.[0]?.name ?? '',
    proxy: (record.proxy?.value ?? []).includes('代理'),
    guestName: record.guest_name?.value ?? '',
    carNumber: record.car_number?.value ?? '',
    amount: toNumber(record.amount?.value) ?? 0,
    payment: record.payment?.value ?? '',
    paidOn: record.paid_on?.value ?? '',
    status: record.status?.value ?? '',
    clerk: record.clerk?.value ?? '',
    note: record.note?.value ?? '',
  };
}

/** 2 つの時間が重なるか（端が触れるだけなら重ならない: 10〜12 時と 12〜14 時は重ならない） */
export function overlapsTime(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return localMs(aStart) < localMs(bEnd) && localMs(aEnd) > localMs(bStart);
}

/** 同じ駐車場の「予約中」の予約のうち、時間が重なるもの（変える予約そのものは除く） */
export function findConflicts(
  reservations: ReservationView[],
  parking: string,
  start: string,
  end: string,
  excludeId?: string
): ReservationView[] {
  return reservations.filter(
    (r) =>
      r.parking === parking && r.status === ACTIVE && r.id !== excludeId && overlapsTime(r.start, r.end, start, end)
  );
}

export interface ReservationInput {
  parking: string;
  start: string;
  end: string;
  property: string;
  /** 予約者の kintone のログイン名 */
  reserver: string;
  proxy: boolean;
  guestName: string;
  carNumber: string;
  /** 料金。送られなければ null（ルールで出す） */
  amount: number | null;
  payment: (typeof PAYMENTS)[number];
  paidOn: string;
  note: string;
  /** 変更のときの kintone のレコードの版（ほかの人の変更とぶつかったら断るため）。登録では空 */
  revision: string;
}

// 駐車場コードはクエリに入れるので、引用符・バックスラッシュ・制御文字を受け付けない（A-1、広場-3 のような形）
const PARKING_CODE_PATTERN = /^[^"\\\s\u0000-\u001f\u007f]{1,30}$/;
const PROPERTY_PATTERN = /^\d{2}-\d{3,4}$/;
const REVISION_PATTERN = /^\d{1,10}$/;
// kintone のログイン名（office.ts の台帳と同じ形。メールアドレスの形も受ける）
const LOGIN_PATTERN = /^[A-Za-z0-9._@-]{1,64}$/;
const MAX_AMOUNT = 1_000_000;

/** 文字列にし、改行以外の制御文字を消して前後の空白を取る（長さを超えたら null） */
function cleanText(value: unknown, max: number, multiline = false): string | null {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  const pattern = multiline ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g;
  const text = value.replace(pattern, '').trim();
  return text.length > max ? null : text;
}

/**
 * 予約の登録・変更の入力を確かめる。nowLocal は今の日本時間（「YYYY-MM-DDTHH:mm」）
 * - 開始・終了は正時。終了は開始より後。長さは MAX_RESERVATION_DAYS 日まで
 * - 開始は今日の 0 時より後（過ぎた時間の予約は受けない。今日の分は窓口で後から入れられるように受ける）で、1 年先まで。
 *   変更で開始が元のまま（existingStart と同じ）なら、過ぎていてもよい（駐車のあとに受領済みにする・終了を延ばすため）
 * - 予約者は組合員の kintone のログイン名（外部の人はユーザーがないので、その代わりに事務局長）
 * - 代理（外部の人の予約）なら、来客の氏名が要る
 * - 受領済みなら受領日（なければ今日）
 * - 変更（requireRevision）では、kintone のレコードの版が要る
 */
export function parseReservationInput(
  body: unknown,
  nowLocal: string,
  options: { requireRevision?: boolean; existingStart?: string } = {}
): Parsed<ReservationInput> {
  if (typeof body !== 'object' || body === null) return { ok: false, errors: ['入力が読めませんでした'] };
  const b = body as Record<string, unknown>;
  const errors: string[] = [];
  const today = nowLocal.slice(0, 10);

  const parking = typeof b.parking === 'string' ? b.parking.trim() : '';
  if (!PARKING_CODE_PATTERN.test(parking)) errors.push('駐車場を選んでください');

  const start = typeof b.start === 'string' ? b.start : '';
  const end = typeof b.end === 'string' ? b.end : '';
  errors.push(...checkTimes(start, end, today, options.existingStart));

  const property = typeof b.property === 'string' ? b.property.trim() : '';
  if (property && !PROPERTY_PATTERN.test(property)) errors.push('物件は「01-101」の形で入れてください');

  const reserver = typeof b.reserver === 'string' ? b.reserver.trim() : '';
  if (!LOGIN_PATTERN.test(reserver)) errors.push('予約者（組合員の kintone ユーザー）を選んでください。外部の人の予約では事務局長です');
  const proxy = b.proxy === true;
  const texts = parseTexts(b, proxy, errors);
  const amount = parseAmount(b.amount, errors);
  const { payment, paidOn } = parsePayment(b, today, errors);

  const revision = typeof b.revision === 'string' || typeof b.revision === 'number' ? String(b.revision) : '';
  if (options.requireRevision && !REVISION_PATTERN.test(revision)) errors.push('画面を開き直してから、もう一度変えてください（版がありません）');

  if (errors.length > 0 || !texts) return { ok: false, errors };
  return {
    ok: true,
    value: { parking, start, end, property, reserver, proxy, ...texts, amount, payment, paidOn, revision },
  };
}

/** 開始・終了の日時を確かめる（正時・順番・過ぎた日・1 年先まで・長さ） */
function checkTimes(start: string, end: string, today: string, existingStart?: string): string[] {
  if (!isLocalHour(start) || !isLocalHour(end)) return ['開始と終了の日時を、1 時間単位（正時）で入れてください'];
  if (localMs(end) <= localMs(start)) return ['終了は開始より後にしてください'];
  const errors: string[] = [];
  if (localMs(start) < localMs(today) && start !== existingStart) errors.push('過ぎた日の予約は入れられません');
  if (localMs(start) >= localMs(addDays(today, MAX_DAYS_AHEAD + 1))) errors.push(`予約は ${MAX_DAYS_AHEAD} 日先までです`);
  if (localMs(end) - localMs(start) > MAX_RESERVATION_DAYS * DAY) errors.push(`1 件の予約は ${MAX_RESERVATION_DAYS} 日までです`);
  return errors;
}

/** 来客の氏名・車のナンバー・備考。どれかが読めなければ null（理由は errors に足す） */
function parseTexts(
  b: Record<string, unknown>,
  proxy: boolean,
  errors: string[]
): { guestName: string; carNumber: string; note: string } | null {
  const guestName = cleanText(b.guestName, 50);
  if (guestName === null) errors.push('来客の氏名は 50 文字までです');
  else if (proxy && !guestName) errors.push('代理の予約では、来客の氏名（外部の人の氏名）を入れてください');
  const carNumber = cleanText(b.carNumber, 30);
  if (carNumber === null) errors.push('車のナンバーは 30 文字までです');
  const note = cleanText(b.note, 500, true);
  if (note === null) errors.push('備考は 500 文字までです');
  if (guestName === null || carNumber === null || note === null) return null;
  return { guestName, carNumber, note };
}

/** 料金。送られなければ null（ルールで出す）。0 以上の整数（円）だけを受ける */
function parseAmount(value: unknown, errors: string[]): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > MAX_AMOUNT) {
    errors.push('料金は 0 以上の整数（円）で入れてください');
    return null;
  }
  return value;
}

/** 受け取りと受領日。受領済みで受領日がなければ今日、未収なら受領日を空にする */
function parsePayment(
  b: Record<string, unknown>,
  today: string,
  errors: string[]
): { payment: (typeof PAYMENTS)[number]; paidOn: string } {
  const payment = b.payment === undefined ? '未収' : b.payment;
  if (payment !== '未収' && payment !== '受領済み') {
    errors.push('受け取りは「未収」か「受領済み」です');
    return { payment: '未収', paidOn: '' };
  }
  const paidOn = typeof b.paidOn === 'string' ? b.paidOn : '';
  if (paidOn && !isValidDate(paidOn)) errors.push('受領日の形が正しくありません');
  if (payment === '未収') return { payment, paidOn: '' };
  return { payment, paidOn: paidOn || today };
}

/** kintone に書く予約のレコード（登録と変更で同じ。状態は登録のときだけ「予約中」にする） */
export function toReservationRecord(input: ReservationInput, amount: number, clerk: string): Record<string, { value: unknown }> {
  return {
    parking: { value: input.parking },
    start_at: { value: jstToKintone(input.start) },
    end_at: { value: jstToKintone(input.end) },
    property: { value: input.property },
    reserver: { value: [{ code: input.reserver }] },
    proxy: { value: input.proxy ? ['代理'] : [] },
    guest_name: { value: input.guestName },
    car_number: { value: input.carNumber },
    amount: { value: String(amount) },
    payment: { value: input.payment },
    paid_on: { value: input.paidOn || null },
    clerk: { value: clerk },
    note: { value: input.note },
  };
}

// ---- 組合員が見る自分の予約（OFFICE.md 0-9-4-1） ----

/** 組合員に見せる予約。来客の氏名・車のナンバー・受付した事務員・備考は出さない（9 章。事務員と管理者だけが見る） */
export interface MemberReservationView {
  id: string;
  parkingName: string;
  section: string;
  usage: string;
  start: string;
  end: string;
  property: string;
  reserverName: string;
  amount: number;
  payment: string;
  paidOn: string;
  status: string;
}

/** 組合員の画面に読むフィールド（来客の氏名・ナンバーなどは kintone からも読まない） */
export const MEMBER_RESERVATION_FIELDS = [
  '$id',
  'parking',
  'parking_section',
  'parking_name',
  'parking_usage',
  'start_at',
  'end_at',
  'property',
  'reserver',
  'amount',
  'payment',
  'paid_on',
  'status',
];

/** 来客の氏名・車のナンバーを残す日数（駐車の終了から 1 年。過ぎたら定期実行で空にする。OFFICE.md 0-9-3-1） */
export const GUEST_RETENTION_DAYS = 365;

/** 組合員が見る自分の予約は、駐車の終了から何日前までか（来客の氏名などを残す期間と同じ 1 年） */
export const MEMBER_HISTORY_DAYS = GUEST_RETENTION_DAYS;

/** 1 回の定期実行で空にする予約の数の上限（残りは次の日に回す。kintone への通信を使いすぎない） */
export const GUEST_CLEAR_LIMIT = 500;
/** kintone の一括更新（PUT records.json）で一度に送れる数 */
export const GUEST_CLEAR_BATCH = 100;

/**
 * 来客の氏名・ナンバーを空にする予約の検索条件。駐車の終了が、今日の 0 時（日本時間）の 1 年前より前で、
 * 氏名かナンバーが残っているもの（取り消した予約も含む）。空にしたものは次から当たらない
 */
export function expiredGuestQuery(today: string): string {
  const cutoff = jstToKintone(`${addDays(today, -GUEST_RETENTION_DAYS)}T00:00`);
  return `end_at < "${cutoff}" and (guest_name != "" or car_number != "")`;
}

type GuestClear = { id: string; record: Record<string, { value: string }> };

/** 予約のレコード番号を、氏名とナンバーだけを空にする一括更新の records に分ける（ほかの欄は送らない） */
export function guestClearBatches(ids: string[]): GuestClear[][] {
  const batches: GuestClear[][] = [];
  for (let i = 0; i < ids.length; i += GUEST_CLEAR_BATCH) {
    batches.push(ids.slice(i, i + GUEST_CLEAR_BATCH).map((id) => ({ id, record: { guest_name: { value: '' }, car_number: { value: '' } } })));
  }
  return batches;
}

export function toMemberReservationView(record: Pick<ReservationRecord, '$id' | 'parking' | 'parking_section' | 'parking_name' | 'parking_usage' | 'start_at' | 'end_at' | 'property' | 'reserver' | 'amount' | 'payment' | 'paid_on' | 'status'>): MemberReservationView {
  return {
    id: record.$id.value,
    parkingName: record.parking_name?.value || record.parking.value,
    section: record.parking_section?.value ?? '',
    usage: record.parking_usage?.value ?? '',
    start: kintoneToJst(record.start_at.value),
    end: kintoneToJst(record.end_at.value),
    property: record.property?.value ?? '',
    reserverName: record.reserver?.value?.[0]?.name ?? '',
    amount: toNumber(record.amount?.value) ?? 0,
    payment: record.payment?.value ?? '',
    paidOn: record.paid_on?.value ?? '',
    status: record.status?.value ?? '',
  };
}

/** 新しい予約（開始が遅いもの）から並べる */
export function sortMemberReservations(list: MemberReservationView[]): MemberReservationView[] {
  return [...list].sort((a, b) => b.start.localeCompare(a.start) || Number(b.id) - Number(a.id));
}

/** 予約の一覧の期間（from・to は日付。to を含む）。おかしければ null */
export function parseRange(from: string | null, to: string | null, today: string): { from: string; to: string } | null {
  const f = from ?? today;
  const t = to ?? f;
  if (!isValidDate(f) || !isValidDate(t) || t < f) return null;
  // 一度に読むのは 62 日（2 か月）まで（kintone から読みすぎないように）
  if (localMs(t) - localMs(f) > 62 * DAY) return null;
  return { from: f, to: t };
}

/** 今の日本時間（「YYYY-MM-DDTHH:mm」） */
export function nowJst(now: number = Date.now()): string {
  return msToLocal(now + 9 * HOUR);
}
