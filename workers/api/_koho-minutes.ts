/**
 * 会議情報を画面から登録する API（koho.ts から呼ぶ。OPS-PORTAL.md 2-6）。
 *
 * - GET  /koho/minutes            これまでの会議・つなぐ予定・選択肢
 * - POST /koho/minutes/files      ファイルを 1 つ kintone に送り、fileKey を受け取る
 * - POST /koho/minutes            会議を登録する
 * - POST /koho/minutes/:id/files  登録してある会議に、まだない音声か議事録を足す（上書きはしない）
 * - POST /koho/minutes/:id/none   音声か議事録が「ない会議」の印を付ける
 *
 * 記録は kintone の会議情報アプリ（48）だけに置く。会議は、予定（イベントアプリ 49）を名前で参照する（ルックアップ）ので、
 * 2 つのアプリのトークンをつないで使う。直す・消すのは kintone の画面でする
 */

import { jsonResponse } from './_cors';
import { JWTPayload } from './_jwt';
import { EVENTS_APP_ID } from './_koho-events';
import {
  KintoneAccess,
  KintoneField,
  KintoneRecord,
  choices,
  handleUpload,
  isLocalDate,
  isLocalDateTime,
  kintone,
  kintoneErrorResponse,
  quote,
  readAll,
  readFields,
  text,
  toJstLocal,
  toKintoneTime,
} from './_koho-kintone';

const MINUTES_APP_ID = '48';
export const MAX_MEETING_TITLE = 100;
const MAX_MEETING_FILES = 10;

/** 音声・議事録がない会議の印（チェックボックス）。kintone に項目がなければ、印を付けるボタンを出さない */
const NONE_FIELD = 'noFiles';
const NONE_OPTIONS = { audio: '音声なし', minutes: '議事録なし' } as const;
type FileKind = keyof typeof NONE_OPTIONS;

const FIELD_NAMES: Record<string, string> = {
  title: '会議名',
  category: 'カテゴリ',
  relatedSchedule: '予定',
  StartDateTime: '日時',
  公開日: '公開日',
  venue: '場所',
  audio: '音声',
  minutes: '議事録',
  materials: '資料',
  noFiles: '音声・議事録なし',
};

export interface MeetingInput {
  title: string;
  category: string;
  /** つなぐ予定の名前（イベントアプリの title） */
  event: string;
  start: string;
  publishDate: string;
  venue: string;
  audio: string[];
  minutes: string[];
  materials: { title: string; fileKey: string }[];
  /** ないと分かっているもの */
  none: FileKind[];
}

type Parsed<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const asRecord = (body: unknown) =>
  (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
const asText = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const asKind = (value: unknown): FileKind | null => (value === 'audio' || value === 'minutes' ? value : null);
const asKeys = (value: unknown) => (Array.isArray(value) ? value.map(asText).filter(Boolean) : []);

export function parseMeeting(body: unknown): Parsed<MeetingInput> {
  const input = asRecord(body);
  const value: MeetingInput = {
    title: asText(input.title),
    category: asText(input.category),
    event: asText(input.event),
    start: asText(input.start),
    publishDate: asText(input.publishDate),
    venue: asText(input.venue),
    audio: asKeys(input.audio),
    minutes: asKeys(input.minutes),
    materials: (Array.isArray(input.materials) ? input.materials : [])
      .map(asRecord)
      .map((m) => ({ title: asText(m.title), fileKey: asText(m.fileKey) })),
    none: asKeys(input.none).map(asKind).filter((kind) => kind !== null),
  };
  const errors: string[] = [];
  if (!value.event) errors.push('予定を選んでください');
  if (!value.category) errors.push('カテゴリを選んでください');
  if (!value.title) errors.push('会議名を書いてください');
  else if (value.title.length > MAX_MEETING_TITLE) errors.push(`会議名は ${MAX_MEETING_TITLE} 文字までです`);
  if (/[\r\n]/.test(value.title)) errors.push('会議名は 1 行で書いてください');
  if (!isLocalDateTime(value.start)) errors.push('日時を選んでください');
  if (!isLocalDate(value.publishDate)) errors.push('公開日を選んでください');
  if (!value.venue) errors.push('場所を選んでください');
  if (value.minutes.length > 1) errors.push('議事録は 1 つまでです');
  for (const kind of value.none) {
    if (value[kind].length > 0) errors.push(`${FIELD_NAMES[kind]}のファイルと「${NONE_OPTIONS[kind]}」は、どちらかにしてください`);
  }
  if (value.materials.some((m) => !m.fileKey)) errors.push('資料のファイルを選んでください');
  if (Math.max(value.audio.length, value.materials.length) > MAX_MEETING_FILES) {
    errors.push(`音声と資料は、それぞれ ${MAX_MEETING_FILES} 個までです`);
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value };
}

const attachments = (fileKeys: string[]) => ({ value: fileKeys.map((fileKey) => ({ fileKey })) });

export function meetingRecord(input: MeetingInput): KintoneRecord {
  return {
    title: { value: input.title },
    category: { value: input.category },
    relatedSchedule: { value: input.event },
    StartDateTime: { value: toKintoneTime(input.start) },
    公開日: { value: input.publishDate },
    venue: { value: input.venue },
    ...(input.audio.length > 0 ? { audio: attachments(input.audio) } : {}),
    ...(input.minutes.length > 0 ? { minutes: attachments(input.minutes) } : {}),
    ...(input.materials.length > 0
      ? {
          materials: {
            value: input.materials.map(({ title, fileKey }) => ({
              value: { relatedMaterialTitle: { value: title }, file: attachments([fileKey]) },
            })),
          },
        }
      : {}),
    ...(input.none.length > 0 ? { [NONE_FIELD]: { value: input.none.map((kind) => NONE_OPTIONS[kind]) } } : {}),
  };
}

const hasFile = (field: KintoneField) => Array.isArray(field?.value) && field.value.length > 0;

const checked = (field: KintoneField) => (Array.isArray(field?.value) ? (field.value as string[]) : []);

async function handleList(config: KintoneAccess, origin?: string): Promise<Response> {
  const [meetings, events, fields] = await Promise.all([
    readAll(config, MINUTES_APP_ID, 'order by StartDateTime desc, $id desc'),
    readAll(config, EVENTS_APP_ID, 'order by startDateTime desc, $id desc'),
    readFields(config, MINUTES_APP_ID),
  ]);
  return jsonResponse(
    {
      meetings: meetings.map((record) => ({
        id: text(record.$id),
        title: text(record.title),
        category: text(record.category),
        start: toJstLocal(text(record.StartDateTime)),
        venue: text(record.venue),
        hasAudio: hasFile(record.audio),
        hasMinutes: hasFile(record.minutes),
        noAudio: checked(record[NONE_FIELD]).includes(NONE_OPTIONS.audio),
        noMinutes: checked(record[NONE_FIELD]).includes(NONE_OPTIONS.minutes),
      })),
      events: events.map((record) => ({
        title: text(record.title),
        start: toJstLocal(text(record.startDateTime)),
        venue: text(record.venue),
      })),
      categories: choices(fields.category),
      venues: choices(fields.venue),
      canMarkNone: Object.values(NONE_OPTIONS).every((option) => choices(fields[NONE_FIELD]).includes(option)),
    },
    200,
    origin
  );
}

async function handleAdd(request: Request, config: KintoneAccess, origin?: string): Promise<Response> {
  const parsed = parseMeeting(await request.json().catch(() => null));
  if (!parsed.ok) return jsonResponse({ error: 'invalid', messages: parsed.errors }, 400, origin);
  const { title, category } = parsed.value;

  // 2 度押しや、自動登録と重なったときに、同じ会議が 2 つ並ばないようにする
  const query = `title = ${quote(title)} and category in (${quote(category)}) limit 1`;
  const params = new URLSearchParams({ app: MINUTES_APP_ID, query });
  const { records } = await kintone<{ records: KintoneRecord[] }>(config, `records.json?${params}`);
  if (records.length > 0) {
    const messages = [`「${title}」は、もう登録されています。音声や議事録は、登録してある会議に足してください`];
    return jsonResponse({ error: 'duplicate', messages }, 409, origin);
  }

  const { id } = await kintone<{ id: string }>(config, 'record.json', {
    method: 'POST',
    body: JSON.stringify({ app: MINUTES_APP_ID, record: meetingRecord(parsed.value) }),
  });
  return jsonResponse({ id: String(id) }, 201, origin);
}

async function handleAttach(
  request: Request,
  config: KintoneAccess,
  id: string,
  origin?: string
): Promise<Response> {
  const input = asRecord(await request.json().catch(() => null));
  const kind = asKind(input.kind);
  const fileKey = asText(input.fileKey);
  if (!kind || !fileKey) {
    return jsonResponse({ error: 'invalid', messages: ['ファイルを選んでください'] }, 400, origin);
  }
  const { record } = await kintone<{ record: KintoneRecord }>(
    config,
    `record.json?app=${MINUTES_APP_ID}&id=${id}`
  );
  // 添付の項目は、書くと前のファイルが消える。すでにあれば書かない
  if (hasFile(record[kind])) {
    const messages = [`この会議には、もう${FIELD_NAMES[kind]}があります。差し替えるときは kintone で直してください`];
    return jsonResponse({ error: 'duplicate', messages }, 409, origin);
  }
  await kintone(config, 'record.json', {
    method: 'PUT',
    body: JSON.stringify({
      app: MINUTES_APP_ID,
      id,
      // 調べたあとに、ほかの人が直していたら断られる
      revision: text(record.$revision),
      record: { [kind]: attachments([fileKey]) },
    }),
  });
  return jsonResponse({ id }, 200, origin);
}

async function handleNone(
  request: Request,
  config: KintoneAccess,
  id: string,
  origin?: string
): Promise<Response> {
  const kind = asKind(asRecord(await request.json().catch(() => null)).kind);
  if (!kind) return jsonResponse({ error: 'invalid', messages: ['音声か議事録を選んでください'] }, 400, origin);
  const { record } = await kintone<{ record: KintoneRecord }>(
    config,
    `record.json?app=${MINUTES_APP_ID}&id=${id}`
  );
  if (hasFile(record[kind])) {
    const messages = [`この会議には、もう${FIELD_NAMES[kind]}があります`];
    return jsonResponse({ error: 'duplicate', messages }, 409, origin);
  }
  // もう片方の印を消さないように、今の印に足す
  const value = [...new Set([...checked(record[NONE_FIELD]), NONE_OPTIONS[kind]])];
  await kintone(config, 'record.json', {
    method: 'PUT',
    body: JSON.stringify({
      app: MINUTES_APP_ID,
      id,
      revision: text(record.$revision),
      record: { [NONE_FIELD]: { value } },
    }),
  });
  return jsonResponse({ id }, 200, origin);
}

const ON_MEETING = /^\/koho\/minutes\/(\d+)\/(files|none)$/;

function route(request: Request, path: string, config: KintoneAccess, origin?: string): Promise<Response> | null {
  const { method } = request;
  if (method === 'GET' && path === '/koho/minutes') return handleList(config, origin);
  if (method !== 'POST') return null;
  if (path === '/koho/minutes') return handleAdd(request, config, origin);
  if (path === '/koho/minutes/files') return handleUpload(request, config, origin);
  const [, id = '', action] = ON_MEETING.exec(path) ?? [];
  return (action === 'none' ? handleNone : handleAttach)(request, config, id, origin);
}

/** /koho/minutes… に答える。権限（minutes 操作）は koho.ts で確かめてある */
export async function handleMinutes(
  request: Request,
  path: string,
  config: KintoneAccess | null,
  auth: JWTPayload,
  origin?: string
): Promise<Response> {
  if (path !== '/koho/minutes' && path !== '/koho/minutes/files' && !ON_MEETING.test(path)) {
    return jsonResponse({ error: 'Not found' }, 404, origin);
  }
  if (!config) {
    console.error('[Koho] KINTONE_MINUTES_WRITE_TOKEN or KINTONE_EVENTS_WRITE_TOKEN is not set');
    return jsonResponse({ error: 'not_configured' }, 503, origin);
  }
  try {
    const response = await route(request, path, config, origin);
    if (!response) return jsonResponse({ error: 'Method not allowed' }, 405, origin);
    // API トークンで書くと、kintone の「作成者」は人の名前にならない。だれが登録したかは Worker のログに残す
    if (response.ok && request.method === 'POST') console.log('[Koho] minutes: POST', path, 'by', auth.sub);
    return response;
  } catch (error) {
    return kintoneErrorResponse(error, { kind: 'minutes', what: '会議', fieldNames: FIELD_NAMES }, origin);
  }
}
