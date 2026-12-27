import {
  addDays,
  weekday,
} from '@/components/member/office/officeReservations';
import {
  KohoEvent,
  KohoEventField,
  KohoEventInput,
  KohoEventOwner,
} from '@/types/koho';

/**
 * 予定のカレンダーの計算（画面の部品を持たない）。日時は日本時間の文字列（YYYY-MM-DDTHH:mm）のまま扱う。
 * 0:00 は「時刻なし」（組合員専用ページのイベント情報と同じ）
 */

/** 入力中の予定 */
export interface EventDraft {
  title: string;
  date: string;
  /** 終わりの日。1 日だけの予定なら date と同じ */
  endDate: string;
  allDay: boolean;
  startTime: string;
  /** 空なら、終わりの時刻は決めない */
  endTime: string;
  venue: string;
  category: string;
  owners: string[];
  description: string;
  /** 説明を書き直したか。直していなければ送らず、kintone の書式を残す */
  descriptionChanged: boolean;
}

export const datePart = (local: string) => local.slice(0, 10);
export const timePart = (local: string) => local.slice(11, 16);
const NO_TIME = '00:00';
const DEFAULT_START = '10:00';
const DEFAULT_MINUTES = 60;

const lastDay = (event: { start: string; end: string | null }) =>
  datePart(event.end ?? event.start);

/** その日にかかる予定（始まりの早い順） */
export function eventsOnDay(
  events: readonly KohoEvent[],
  date: string
): KohoEvent[] {
  return events
    .filter((e) => datePart(e.start) <= date && date <= lastDay(e))
    .sort((a, b) => a.start.localeCompare(b.start));
}

const WEEKDAYS = '日月火水木金土';

/** 「8月1日（土）」 */
export function dayLabel(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${m}月${d}日（${WEEKDAYS[weekday(date)]}）`;
}

/** 「10:00〜12:00」「終日」「8月1日（土）〜8月3日（月）」 */
export function whenLabel(event: KohoEvent): string {
  const time = (local: string) =>
    timePart(local) === NO_TIME ? '' : timePart(local).replace(/^0/, '');
  const start = time(event.start);
  const end = event.end ? time(event.end) : '';
  if (datePart(event.start) === lastDay(event)) {
    return start || end ? `${start}〜${end}` : '終日';
  }
  return `${dayLabel(datePart(event.start))}${start}〜${dayLabel(lastDay(event))}${end}`;
}

/** 分を足す（日をまたげば、次の日になる） */
export function addMinutes(local: string, minutes: number): string {
  return new Date(Date.parse(`${local}:00Z`) + minutes * 60_000)
    .toISOString()
    .slice(0, 16);
}

const minutesBetween = (start: string, end: string) =>
  (Date.parse(`${end}:00Z`) - Date.parse(`${start}:00Z`)) / 60_000;

export function newDraft(date: string, startTime = DEFAULT_START): EventDraft {
  // 遅い時刻から始めると、終わりは次の日になる
  const end = addMinutes(`${date}T${startTime}`, DEFAULT_MINUTES);
  return {
    title: '',
    date,
    endDate: datePart(end),
    allDay: false,
    startTime,
    endTime: timePart(end),
    venue: '',
    category: '',
    owners: [],
    description: '',
    descriptionChanged: false,
  };
}

/** 登録してある予定を、直すための入力にする */
export function draftOf(event: KohoEvent): EventDraft {
  const endTime = event.end ? timePart(event.end) : NO_TIME;
  const allDay = timePart(event.start) === NO_TIME && endTime === NO_TIME;
  return {
    title: event.title,
    date: datePart(event.start),
    endDate: lastDay(event),
    allDay,
    startTime: allDay ? DEFAULT_START : timePart(event.start),
    endTime: endTime === NO_TIME ? '' : endTime,
    venue: event.venue,
    category: event.category,
    owners: event.owners.map((owner) => owner.code),
    description: htmlToText(event.description),
    descriptionChanged: false,
  };
}

/**
 * 前の予定を写して、別の日の新しい予定にする。名前の年と月は、新しい日に合わせる。
 * 説明は文章だけを写す（日付や金額が前のままのことがあるので、画面で確かめてもらう）
 */
export function copyDraft(source: KohoEvent, date: string): EventDraft {
  const draft = draftOf(source);
  const days = minutesBetween(`${draft.date}T00:00`, `${draft.endDate}T00:00`);
  return {
    ...draft,
    title: renewTitle(source.title, draft.date, date),
    date,
    endDate: addDays(date, days / (24 * 60)),
    descriptionChanged: true,
  };
}

const toHalf = (digits: string) =>
  digits.replace(/[０-９]/g, (c) =>
    String.fromCharCode(c.charCodeAt(0) - 0xfee0)
  );
/** 元の数字が全角なら、全角で返す */
const likeOriginal = (original: string, value: number) =>
  /[０-９]/.test(original)
    ? String(value).replace(/\d/g, (c) =>
        String.fromCharCode(c.charCodeAt(0) + 0xfee0)
      )
    : String(value);

/** 名前の中の年（2025・令和7・R7。年度も）と月を、日付の移動の分だけ進める。「夏まつり2025」→「夏まつり2026」 */
export function renewTitle(title: string, from: string, to: string): string {
  const [fromYear, fromMonth] = from.split('-').map(Number);
  const [toYear, toMonth] = to.split('-').map(Number);
  const years = toYear - fromYear;
  return title
    .replace(/[0-9０-９]+/g, (digits) => {
      const year = Number(toHalf(digits));
      // 1〜3 月の「年度」は前の年なので、前の年も年とみなす
      return digits.length === 4 && (year === fromYear || year === fromYear - 1)
        ? likeOriginal(digits, year + years)
        : digits;
    })
    .replace(
      /(令和|(?<![A-Za-z])[RrＲ])([0-9０-９]{1,2})/g,
      (_, era: string, digits: string) =>
        era + likeOriginal(digits, Number(toHalf(digits)) + years)
    )
    .replace(
      /(^|[^0-9０-９])([0-9０-９]{1,2})(?=月)/g,
      (all, before: string, digits: string) =>
        Number(toHalf(digits)) === fromMonth
          ? before + likeOriginal(digits, toMonth)
          : all
    );
}

/** 始まりを変えたとき、終わりも同じ長さになるように動かす */
export function moveStart(
  draft: EventDraft,
  change: { date?: string; startTime?: string }
): EventDraft {
  const next = { ...draft, ...change };
  // 入力の途中（空）や、終わりの時刻がないときは、日だけを合わせる
  const timed = !draft.allDay && draft.startTime && draft.endTime;
  if (!next.date || !draft.date) return next;
  if (!timed || !next.startTime) {
    const days =
      minutesBetween(`${draft.date}T00:00`, `${draft.endDate}T00:00`) / 1440;
    return { ...next, endDate: addDays(next.date, Math.max(0, days)) };
  }
  const length = minutesBetween(
    `${draft.date}T${draft.startTime}`,
    `${draft.endDate}T${draft.endTime}`
  );
  if (!(length > 0)) return next;
  return withLength(next, length);
}

/** 始まりから数えて、終わりを決める */
export function withLength(draft: EventDraft, minutes: number): EventDraft {
  const end = addMinutes(`${draft.date}T${draft.startTime}`, minutes);
  return { ...draft, endDate: datePart(end), endTime: timePart(end) };
}

/** kintone に送る形にする */
export function toInput(draft: EventDraft): KohoEventInput {
  const days = draft.endDate !== draft.date;
  let end: string | null = null;
  if (draft.allDay || !draft.endTime) {
    end = days ? `${draft.endDate}T${NO_TIME}` : null;
  } else {
    end = `${draft.endDate}T${draft.endTime}`;
  }
  return {
    title: draft.title.trim(),
    start: `${draft.date}T${draft.allDay ? NO_TIME : draft.startTime}`,
    end,
    venue: draft.venue,
    category: draft.category,
    owners: draft.owners,
    ...(draft.descriptionChanged
      ? { description: draft.description.trim() }
      : {}),
  };
}

const normalize = (value: string) => value.normalize('NFKC').trim();

const REQUIRED_MESSAGES: Record<KohoEventField, string> = {
  venue: '場所を選んでください',
  category: 'カテゴリを選んでください',
  owners: '主催を選んでください',
  description: '説明を書いてください',
};

/** 登録できない理由。最後は koho Worker と kintone の確認が正 */
export function draftErrors(
  draft: EventDraft,
  events: readonly KohoEvent[],
  selfId: string | null,
  required: readonly KohoEventField[]
): string[] {
  const errors: string[] = [];
  const title = draft.title.trim();
  if (!title) errors.push('予定の名前を書いてください');
  else if (events.some((e) => e.id !== selfId && e.title === title)) {
    errors.push(
      `「${title}」は、もうあります。年や月を入れて、別の名前にしてください`
    );
  }
  if (!draft.date || !draft.endDate) errors.push('日付を選んでください');
  else if (!draft.allDay && !draft.startTime) {
    errors.push('始まりの時刻を選んでください');
  } else {
    const { start, end } = toInput(draft);
    const timedEnd = !draft.allDay && draft.endTime !== '';
    if (
      draft.endDate < draft.date ||
      (timedEnd && end !== null && end <= start)
    ) {
      errors.push('終わりは、始まりより後にしてください');
    }
  }
  for (const field of required) {
    if (draft[field].length === 0) errors.push(REQUIRED_MESSAGES[field]);
  }
  return errors;
}

/** 予定がふさぐ時間。時刻なしはその日の終わりまで、終わりの時刻がなければ 1 時間とみなす */
export function eventSpan(event: {
  start: string;
  end: string | null;
}): [string, string] {
  if (event.end && timePart(event.end) !== NO_TIME) {
    return [event.start, event.end];
  }
  const timedOneDay =
    timePart(event.start) !== NO_TIME &&
    lastDay(event) === datePart(event.start);
  return [
    event.start,
    timedOneDay
      ? addMinutes(event.start, DEFAULT_MINUTES)
      : `${addDays(lastDay(event), 1)}T00:00`,
  ];
}

/** 同じ場所で、時間が重なる予定（止めずに知らせるだけ） */
export function overlappingEvents(
  draft: EventDraft,
  events: readonly KohoEvent[],
  selfId: string | null
): KohoEvent[] {
  if (!draft.venue || !draft.date || !draft.endDate) return [];
  if (!draft.allDay && !draft.startTime) return [];
  const [start, end] = eventSpan(toInput(draft));
  return events.filter((event) => {
    if (event.id === selfId || event.venue !== draft.venue) return false;
    const [otherStart, otherEnd] = eventSpan(event);
    return start < otherEnd && otherStart < end;
  });
}

/** 名前から年・月・回数を除いたもの。毎年・毎月の同じ行事をまとめるため */
const seriesName = (title: string) =>
  normalize(title).replace(/令和|\d+|年度|年|月度|月|第|回|\s/g, '');

/**
 * 写せる前の予定。名前を書いていれば似た名前のもの、まだなら去年までの同じ時期（前後 3 週間）のもの。
 * 毎年・毎月の同じ行事は、いちばん新しい 1 つだけにする
 */
export function copySuggestions(
  events: readonly KohoEvent[],
  title: string,
  date: string,
  limit = 4
): KohoEvent[] {
  if (!date) return [];
  const query = normalize(title);
  const sameSeason = (event: KohoEvent) => {
    const eventDate = datePart(event.start);
    if (eventDate.slice(0, 4) >= date.slice(0, 4)) return false;
    // うるう日は 1 日ずれても困らないので、年だけを合わせて比べる
    const days = Math.abs(
      minutesBetween(`${eventDate}T00:00`, `${date}T00:00`) / 1440
    );
    const offset = days % 365.25;
    return Math.min(offset, 365.25 - offset) <= 21;
  };
  const found = new Map<string, KohoEvent>();
  for (const event of [...events].sort((a, b) =>
    b.start.localeCompare(a.start)
  )) {
    const matches = query
      ? normalize(event.title).includes(query)
      : sameSeason(event);
    const name = seriesName(event.title);
    if (matches && !found.has(name)) found.set(name, event);
    if (found.size >= limit) break;
  }
  return [...found.values()];
}

/** 主催の組織の名前を並べる */
export const ownerNames = (owners: readonly KohoEventOwner[]) =>
  owners.map((owner) => owner.name).join('、');

/** 説明に、書き直すと消える書式（太字・リンク・色など）があるか */
export function hasFormatting(html: string): boolean {
  return /<(?!\/?(?:br|div|p)\b)|\sstyle=/i.test(html);
}

/** 説明の HTML を、ふつうの文章にする */
export function htmlToText(html: string): string {
  if (!html) return '';
  const lines = html
    .replace(/[\r\n]+/g, ' ')
    .replace(/<br\s*\/?>\s*(?=<\/(?:div|p)>)/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:div|p|li|tr|h\d)>/gi, '\n');
  const parsed = new DOMParser().parseFromString(lines, 'text/html');
  return (parsed.body.textContent ?? '').replace(/\u00a0/g, ' ').trim();
}
