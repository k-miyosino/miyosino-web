import {
  ParkingPeriod,
  ParkingReservation,
  ParkingReservationInput,
  ParkingSpace,
} from '@/types/office';

/**
 * 来客用・臨時駐車場の予約の画面（OFFICE.md 0-9-4）で使う計算。
 * 時刻は日本時間の 'YYYY-MM-DDTHH:00'（Worker と同じ形）。計算では「UTC として読んだミリ秒」で比べる
 * （日本に夏時間はないので、どの端末のタイムゾーンでも同じ結果になる）
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** 晩の始まりと終わり（午後 6 時〜翌日の午前 9 時。workers/api/_office-parking.ts と同じ） */
const NIGHT_START_HOUR = 18;
const NIGHT_END_HOUR = 9;

/** 表の時間（0〜23 時） */
export const HOURS = Array.from({ length: 24 }, (_, i) => i);

export const ACTIVE = '予約中';

function localMs(value: string): number {
  return Date.parse(
    value.length === 10 ? `${value}T00:00:00Z` : `${value}:00Z`
  );
}

function msToLocal(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16);
}

/** 日付（YYYY-MM-DD）とその日の時（0〜24）から 'YYYY-MM-DDTHH:00' を作る（24 時は翌日の 0 時） */
export function atHour(date: string, hour: number): string {
  return msToLocal(localMs(date) + hour * HOUR);
}

/** 'YYYY-MM-DDTHH:00' に時間を足す */
export function addHours(local: string, hours: number): string {
  return msToLocal(localMs(local) + hours * HOUR);
}

/** 日付（YYYY-MM-DD）に日数を足す */
export function addDays(date: string, days: number): string {
  return new Date(localMs(date) + days * DAY).toISOString().slice(0, 10);
}

/** 今日の日付（日本時間） */
export function todayJst(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * HOUR).toISOString().slice(0, 10);
}

/** 予約がかかる晩の数（Worker の countNights と同じ。1 時間でもかかれば 1 晩） */
export function countNights(start: string, end: string): number {
  const startMs = localMs(start);
  const endMs = localMs(end);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs >= endMs)
    return 0;
  let nights = 0;
  for (
    let day = localMs(start.slice(0, 10)) - DAY;
    day <= localMs(end.slice(0, 10));
    day += DAY
  ) {
    const nightStart = day + NIGHT_START_HOUR * HOUR;
    const nightEnd = day + DAY + NIGHT_END_HOUR * HOUR;
    if (startMs < nightEnd && endMs > nightStart) nights += 1;
  }
  return nights;
}

/** 料金の見込み（晩の数 × 1 晩の料金）。保存するときの料金は Worker が同じルールで出す */
export function estimateFee(
  start: string,
  end: string,
  pricePerNight: number
): number {
  return countNights(start, end) * Math.max(pricePerNight, 0);
}

/**
 * その日に、その駐車場を予約できるか。できなければ表に出す理由
 * - 使用停止なら、できない
 * - 来客用で期間の行がなければ、いつでもできる
 * - それ以外は、その日が期間のどれかに入るときだけ（終了日が空の期間は、開始日からずっと）
 */
export function closedReason(space: ParkingSpace, date: string): string | null {
  if (space.availability !== '使用可') {
    return space.availability || '使えません';
  }
  if (space.usage === '来客用' && space.periods.length === 0) return null;
  const open = space.periods.some(
    (p) => p.start <= date && (p.end === '' || date <= p.end)
  );
  return open ? null : '予約できる期間の外';
}

/** 表の 1 行に出す予約の帯（その日の何時から何時まで。0〜24） */
export interface DaySegment {
  reservation: ParkingReservation;
  startHour: number;
  endHour: number;
  /** 前の日から続いている */
  continuesFromBefore: boolean;
  /** 次の日へ続く */
  continuesAfter: boolean;
}

/** その駐車場の、その日にかかる「予約中」の予約を、その日の中に切って時間の順に並べる */
export function daySegments(
  reservations: ParkingReservation[],
  parking: string,
  date: string
): DaySegment[] {
  const dayStart = localMs(date);
  const dayEnd = dayStart + DAY;
  return reservations
    .filter((r) => r.parking === parking && r.status === ACTIVE)
    .filter((r) => localMs(r.start) < dayEnd && localMs(r.end) > dayStart)
    .map((r) => {
      const start = Math.max(localMs(r.start), dayStart);
      const end = Math.min(localMs(r.end), dayEnd);
      return {
        reservation: r,
        startHour: Math.floor((start - dayStart) / HOUR),
        endHour: Math.ceil((end - dayStart) / HOUR),
        continuesFromBefore: localMs(r.start) < dayStart,
        continuesAfter: localMs(r.end) > dayEnd,
      };
    })
    .sort((a, b) => a.startHour - b.startHour);
}

/** その時（0〜23）が空いているか */
export function isHourFree(segments: DaySegment[], hour: number): boolean {
  return !segments.some((s) => s.startHour <= hour && hour < s.endHour);
}

/**
 * 空いている時を押したときの、終了の初めの値。2 時間後にするが、その日の次の予約の始まりより後にはしない
 */
export function defaultEnd(
  date: string,
  hour: number,
  segments: DaySegment[]
): string {
  const next = segments.find((s) => s.startHour > hour);
  const endHour = Math.min(hour + 2, next ? next.startHour : 24);
  return atHour(date, endHour);
}

/** 日時の表示（'2026-12-20T17:00' → '12/20 17:00'） */
export function formatLocal(local: string): string {
  const [date, time] = local.split('T');
  const [, month, day] = date.split('-');
  return `${Number(month)}/${Number(day)} ${time}`;
}

/** 予約の時間の表示（同じ日なら '12/20 17:00〜19:00'、日をまたげば '12/20 20:00〜12/21 10:00'） */
export function formatSpan(start: string, end: string): string {
  if (start.slice(0, 10) === end.slice(0, 10)) {
    return `${formatLocal(start)}〜${end.slice(11)}`;
  }
  return `${formatLocal(start)}〜${formatLocal(end)}`;
}

/** 日付の表示（基準の年と同じなら '11/1'、違えば '2027/1/3'） */
function formatDay(date: string, baseYear: string): string {
  const [year, month, day] = date.split('-');
  const md = `${Number(month)}/${Number(day)}`;
  return year === baseYear ? md : `${year}/${md}`;
}

/** 有効期間の表示（'11/1〜11/30'。終了日が空なら '11/1〜終わり未定'）。基準の日と年が違う日は年も付ける */
export function formatPeriodRange(
  period: ParkingPeriod,
  baseDate: string
): string {
  const year = baseDate.slice(0, 4);
  const end = period.end ? formatDay(period.end, year) : '終わり未定';
  return `${formatDay(period.start, year)}〜${end}`;
}

/**
 * 表の駐車場の名前の下に出す有効期間（期間の行がなければ空）。その日を含む期間、なければ次の期間、なければ最後の期間
 */
export function periodLabel(space: ParkingSpace, date: string): string {
  const periods = [...space.periods].sort((a, b) =>
    a.start.localeCompare(b.start)
  );
  if (periods.length === 0) return '';
  const shown =
    periods.find((p) => p.start <= date && (p.end === '' || date <= p.end)) ??
    periods.find((p) => p.start > date) ??
    periods.at(-1);
  return shown ? `期間 ${formatPeriodRange(shown, date)}` : '';
}

/** 予約を、変更の入力の初めの値にする */
export function reservationToInput(
  r: ParkingReservation
): ParkingReservationInput {
  return {
    parking: r.parking,
    start: r.start,
    end: r.end,
    property: r.property,
    reserver: r.reserver,
    proxy: r.proxy,
    guestName: r.guestName,
    carNumber: r.carNumber,
    amount: r.amount,
    payment: r.payment === '受領済み' ? '受領済み' : '未収',
    paidOn: r.paidOn,
    note: r.note,
    revision: r.revision,
  };
}

/** 区画を選んでいれば、その区画の駐車場だけ（null ならすべて） */
export function spacesInSection(
  spaces: ParkingSpace[],
  section: string | null
): ParkingSpace[] {
  return section === null
    ? spaces
    : spaces.filter((s) => s.section === section);
}

/** 月（YYYY-MM）に月数を足す */
export function addMonths(month: string, months: number): string {
  const [year, m] = month.split('-').map(Number);
  const index = year * 12 + (m - 1) + months;
  const y = Math.floor(index / 12);
  return `${String(y).padStart(4, '0')}-${String(index - y * 12 + 1).padStart(2, '0')}`;
}

/** 曜日（0 が日曜。日付は YYYY-MM-DD） */
export function weekday(date: string): number {
  return new Date(localMs(date)).getUTCDay();
}

/**
 * 月のカレンダーに並べる日（日曜始まり）。その月の 1 日を含む週の日曜から、末日を含む週の土曜まで。
 * 長さは 7 の倍数（28〜42 日。Worker の一覧の 62 日に収まる）
 */
export function monthCalendarDays(month: string): string[] {
  const first = `${month}-01`;
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const start = addDays(first, -weekday(first));
  const end = addDays(last, 6 - weekday(last));
  const days: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  return days;
}

/** カレンダーの 1 日に出す数 */
export interface DaySummary {
  /** その日にかかる「予約中」の予約の数 */
  reservations: number;
  /** その日に予約できる駐車場の数（使用停止・期間の外を除く） */
  open: number;
  /** 予約できる駐車場のうち、その日に予約が 1 件もないものの数 */
  free: number;
}

/** その日の予約の数と空き（spaces は表示している区画の駐車場） */
export function daySummary(
  spaces: ParkingSpace[],
  reservations: ParkingReservation[],
  date: string
): DaySummary {
  const busy = new Set<string>();
  let count = 0;
  for (const space of spaces) {
    const n = daySegments(reservations, space.code, date).length;
    if (n > 0) busy.add(space.code);
    count += n;
  }
  const openSpaces = spaces.filter((s) => closedReason(s, date) === null);
  return {
    reservations: count,
    open: openSpaces.length,
    free: openSpaces.filter((s) => !busy.has(s.code)).length,
  };
}
