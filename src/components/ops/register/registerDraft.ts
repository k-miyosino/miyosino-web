import { addDays } from '@/components/member/office/officeReservations';
import {
  datePart,
  renewTitle,
  timePart,
} from '@/components/ops/events/eventDraft';
import {
  KohoCircular,
  KohoCirculars,
  KohoMeeting,
  KohoMeetingEvent,
  KohoMeetingFileKind,
  KohoMinutes,
} from '@/types/koho';

/**
 * 回覧板・配布資料と会議情報の登録画面の計算（画面の部品を持たない）。
 * 毎月同じ形で出すものが多いので、同じカテゴリの前回のものから、題名などの候補を作る
 */

/** 1 つのファイルの上限。中継する Cloudflare が 1 回 100 MB までなので、少し小さくする（workers/api/_koho-kintone.ts） */
export const MAX_FILE_BYTES = 99_000_000;

export const DOCUMENT_TYPES =
  '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png';
export const AUDIO_TYPES = '.mp3,.m4a,.wav';

/** そのファイルを送れない理由。送れるなら null */
export function fileProblem(file: File, accept: string): string | null {
  const name = file.name.toLowerCase();
  if (!accept.split(',').some((type) => name.endsWith(type))) {
    return `「${file.name}」は、ここでは選べない種類のファイルです（選べるもの: ${accept.replaceAll(',', ' ')}）`;
  }
  if (file.size === 0) return `「${file.name}」は、中身が空です`;
  if (file.size > MAX_FILE_BYTES) {
    return `「${file.name}」は大きすぎます（${sizeLabel(file.size)}。ここから送れるのは 99 MB まで）。kintone の画面から登録してください`;
  }
  return null;
}

/** 「850 KB」「12.3 MB」 */
export function sizeLabel(bytes: number): string {
  return bytes < 1_000_000
    ? `${Math.max(1, Math.round(bytes / 1000))} KB`
    : `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export const baseName = (fileName: string) => fileName.replace(/\.[^.]+$/, '');

/**
 * 名前が指す年月（YYYY-MM-DD の形で、日は 1 日）。「2027年1月度」「令和9年1月度」など。
 * 1 月度の会議を 12 月に開くことがあるので、日付より名前を優先する。名前になければ日付から取る
 */
export function monthInTitle(title: string, date: string): string {
  const name = title.normalize('NFKC');
  const west = /(\d{4})年/.exec(name);
  const era = /令和(\d{1,2})年/.exec(name);
  const month = /(?<!\d)(\d{1,2})月/.exec(name);
  let year = date.slice(0, 4);
  if (west) year = west[1];
  else if (era) year = String(Number(era[1]) + 2018);
  const mm = month ? month[1].padStart(2, '0') : date.slice(5, 7);
  return `${year}-${mm}-01`;
}

const monthNumber = (date: string) =>
  Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;

function shiftMonths(date: string, months: number): string {
  const total = monthNumber(date) + months;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-01`;
}

// ---- 回覧板・配布資料 ----

export interface CircularDraft {
  title: string;
  date: string;
  category: string;
  distributor: string;
  file: File | null;
}

/** 同じカテゴリの、いちばん新しい資料 */
const latestCircular = (items: readonly KohoCircular[], category: string) =>
  items.find((item) => item.category === category) ?? null;

/** 前回の配布元 */
export const lastDistributor = (
  items: readonly KohoCircular[],
  category: string
) => latestCircular(items, category)?.distributor ?? '';

/** 前回の題名の年と月を、今回の配布日に合わせたもの。年も月も入っていない題名や、もうある題名なら null */
export function suggestCircularTitle(
  items: readonly KohoCircular[],
  category: string,
  date: string
): string | null {
  const last = latestCircular(items, category);
  if (!last || !date) return null;
  const from = monthInTitle(last.title, last.date);
  // 12 月に「1月号」を配ることがあるので、配布日と題名の月のずれは前回と同じにする
  const to = shiftMonths(date, monthNumber(from) - monthNumber(last.date));
  const title = renewTitle(last.title, from, to);
  return items.some((item) => item.title === title) ? null : title;
}

/** 登録できない理由。最後は koho Worker と kintone の確認が正 */
export function circularErrors(
  draft: CircularDraft,
  { circulars }: KohoCirculars
): string[] {
  const title = draft.title.trim();
  const errors: string[] = [];
  if (!draft.category) errors.push('カテゴリを選んでください');
  if (!draft.date) errors.push('配布日を選んでください');
  if (!title) errors.push('題名を書いてください');
  else if (circulars.some((item) => item.title === title)) {
    errors.push(
      `「${title}」は、もう登録されています。別の資料なら、題名を変えてください`
    );
  }
  if (!draft.distributor.trim()) errors.push('配布元を書いてください');
  if (!draft.file) errors.push('ファイルを選んでください');
  return errors;
}

// ---- 会議情報 ----

export interface MaterialDraft {
  title: string;
  file: File;
}

export interface MeetingDraft {
  event: string;
  category: string;
  title: string;
  date: string;
  time: string;
  venue: string;
  publishDate: string;
  audio: File[];
  minutes: File[];
  materials: MaterialDraft[];
  /** ないと分かっているもの */
  none: KohoMeetingFileKind[];
}

export const EMPTY_MEETING: MeetingDraft = {
  event: '',
  category: '',
  title: '',
  date: '',
  time: '',
  venue: '',
  publishDate: '',
  audio: [],
  minutes: [],
  materials: [],
  none: [],
};

const PAST_DAYS = 365;
const COMING_DAYS = 60;

/** 会議とつなぐ予定の候補（1 年前から 60 日先まで。新しい順） */
export function eventChoices(
  events: readonly KohoMeetingEvent[],
  today: string
): KohoMeetingEvent[] {
  const from = addDays(today, -PAST_DAYS);
  const to = addDays(today, COMING_DAYS);
  return events.filter(({ start }) => {
    const date = datePart(start);
    return from <= date && date <= to;
  });
}

/** 選んだ予定とカテゴリから、会議名・日時・場所の候補を作る。時刻と場所は、同じカテゴリの前回の会議に合わせる */
export function proposeMeeting(
  eventTitle: string,
  category: string,
  { events, meetings }: Pick<KohoMinutes, 'events' | 'meetings'>
): Partial<MeetingDraft> {
  const event = events.find(({ title }) => title === eventTitle);
  if (!event) return {};
  const date = datePart(event.start);
  const last = meetings.find((meeting) => meeting.category === category);
  const eventTime = timePart(event.start);
  return {
    title: last
      ? renewTitle(
          last.title,
          monthInTitle(last.title, datePart(last.start)),
          monthInTitle(event.title, date)
        )
      : event.title,
    date,
    // 予定の 0:00 は「時刻なし」
    time: last ? timePart(last.start) : eventTime.replace('00:00', ''),
    venue: last?.venue || event.venue,
    publishDate: date,
  };
}

/** 登録できない理由。最後は koho Worker と kintone の確認が正 */
export function meetingErrors(
  draft: MeetingDraft,
  { meetings }: Pick<KohoMinutes, 'meetings'>
): string[] {
  const title = draft.title.trim();
  const errors: string[] = [];
  if (!draft.event) errors.push('予定を選んでください');
  if (!draft.category) errors.push('カテゴリを選んでください');
  if (!title) errors.push('会議名を書いてください');
  else if (
    meetings.some((m) => m.title === title && m.category === draft.category)
  ) {
    errors.push(
      `「${title}」は、もう登録されています。音声や議事録は、上の「登録した会議に足す」から足してください`
    );
  }
  if (!draft.date || !draft.time) errors.push('日時を選んでください');
  if (!draft.venue) errors.push('場所を選んでください');
  if (!draft.publishDate) errors.push('公開日を選んでください');
  return errors;
}

const WAITING_DAYS = 120;

/** その会議に、まだ付いていないもの。「なし」の印があるものは待たない */
export const missingKinds = (meeting: KohoMeeting): KohoMeetingFileKind[] => [
  ...(meeting.hasMinutes || meeting.noMinutes ? [] : (['minutes'] as const)),
  ...(meeting.hasAudio || meeting.noAudio ? [] : (['audio'] as const)),
];

/** 音声か議事録がまだない、最近の会議（新しい順）。議事録は会議のあと何日もたってからできるため */
export function meetingsWaitingFiles(
  meetings: readonly KohoMeeting[],
  today: string
): KohoMeeting[] {
  const from = addDays(today, -WAITING_DAYS);
  return meetings.filter(
    (m) =>
      missingKinds(m).length > 0 &&
      datePart(m.start) >= from &&
      datePart(m.start) <= today
  );
}
