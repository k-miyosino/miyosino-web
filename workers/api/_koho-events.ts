/**
 * 予定の登録・編集・削除の API（koho.ts から呼ぶ。OPS-PORTAL.md 2-5）。
 *
 * - GET    /koho/events      予定の全部と、場所・カテゴリ・主催の選択肢
 * - POST   /koho/events      登録する
 * - PUT    /koho/events/:id  直す（読み込んだときの revision を付ける。ほかの人が先に直していたら 409）
 * - DELETE /koho/events/:id  消す（?revision=。同じく、変わっていたら 409）
 *
 * 記録は kintone のイベントアプリ（49）だけに置く。組合員専用ページは、同じアプリを miyosino-events が読んで出す。
 * 日時は、画面とは日本時間の「YYYY-MM-DDTHH:mm」でやりとりする。0:00 は「時刻なし」（組合員専用ページと同じ）
 */

import { jsonResponse } from './_cors';
import { JWTPayload } from './_jwt';
import {
  KintoneAccess,
  KintoneRecord,
  choices,
  isLocalDateTime,
  kintone,
  kintoneErrorResponse,
  readAll,
  readFields,
  text,
  toJstLocal,
  toKintoneTime,
} from './_koho-kintone';

/** kintone のイベント */
export const EVENTS_APP_ID = '49';

export const MAX_EVENT_TITLE = 100;
export const MAX_EVENT_DESCRIPTION = 5000;

/** イベントアプリ（49）の API トークン（閲覧・追加・編集・削除） */
export type EventsConfig = KintoneAccess;

export interface EventOwner {
  code: string;
  name: string;
}

/** 画面に返す予定（src/types/koho.ts の KohoEvent と合わせる） */
export interface EventView {
  id: string;
  revision: string;
  title: string;
  start: string;
  end: string | null;
  venue: string;
  category: string;
  owners: EventOwner[];
  /** kintone のリッチエディターの HTML */
  description: string;
}

export interface EventInput {
  title: string;
  start: string;
  end: string | null;
  venue: string;
  category: string;
  /** 主催の組織コード */
  owners: string[];
  /** ふつうの文章。直すときに undefined なら、今の説明（書式つき）をそのまま残す */
  description?: string;
}

export function toEventView(record: KintoneRecord): EventView {
  const owners = Array.isArray(record.owner?.value) ? (record.owner.value as EventOwner[]) : [];
  return {
    id: text(record.$id),
    revision: text(record.$revision),
    title: text(record.title),
    start: toJstLocal(text(record.startDateTime)),
    end: toJstLocal(text(record.endDateTime)) || null,
    venue: text(record.venue),
    category: text(record.category),
    owners: owners.map(({ code, name }) => ({ code, name })),
    description: text(record.description),
  };
}

const isTime = (value: string) => !value.endsWith('T00:00');

/** 終わりが始まりより前か。終わりの 0:00 は「その日（時刻なし）」なので、日付だけで比べる */
function endsBeforeStart(start: string, end: string): boolean {
  return isTime(end) ? end <= start : end.slice(0, 10) < start.slice(0, 10);
}

export function parseEvent(body: unknown): { ok: true; value: EventInput } | { ok: false; errors: string[] } {
  const input = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const str = (key: string) => (typeof input[key] === 'string' ? (input[key] as string).trim() : '');
  const errors: string[] = [];

  const title = str('title');
  if (!title) errors.push('予定の名前を書いてください');
  else if (title.length > MAX_EVENT_TITLE) errors.push(`予定の名前は ${MAX_EVENT_TITLE} 文字までです`);
  if (/[\r\n]/.test(title)) errors.push('予定の名前は 1 行で書いてください');

  const { start, end } = input;
  const hasEnd = end !== null && end !== undefined && end !== '';
  if (!isLocalDateTime(start)) errors.push('始まりの日時を選んでください');
  if (hasEnd && !isLocalDateTime(end)) errors.push('終わりの日時が正しくありません');
  if (isLocalDateTime(start) && isLocalDateTime(end) && endsBeforeStart(start, end)) {
    errors.push('終わりは、始まりより後にしてください');
  }

  const owners = Array.isArray(input.owners) ? input.owners : [];
  if (owners.length > 20 || owners.some((code) => typeof code !== 'string' || !code)) {
    errors.push('主催が正しくありません');
  }
  const description = typeof input.description === 'string' ? str('description') : undefined;
  if (description !== undefined && description.length > MAX_EVENT_DESCRIPTION) {
    errors.push(`説明は ${MAX_EVENT_DESCRIPTION.toLocaleString('ja-JP')} 文字までです`);
  }
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      title,
      start: start as string,
      end: hasEnd ? (end as string) : null,
      venue: str('venue'),
      category: str('category'),
      owners: owners as string[],
      description,
    },
  };
}

/** 文章をリッチエディターの HTML にする（タグは文字として出す） */
export function textToHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\r\n|\r|\n/g, '<br>');
}

export function eventRecord(input: EventInput): KintoneRecord {
  return {
    title: { value: input.title },
    startDateTime: { value: toKintoneTime(input.start) },
    endDateTime: { value: input.end ? toKintoneTime(input.end) : '' },
    venue: { value: input.venue },
    category: { value: input.category },
    owner: { value: input.owners.map((code) => ({ code })) },
    ...(input.description === undefined ? {} : { description: { value: textToHtml(input.description) } }),
  };
}

const FIELD_NAMES: Record<string, string> = {
  title: '予定の名前',
  startDateTime: '始まり',
  endDateTime: '終わり',
  venue: '場所',
  category: 'カテゴリ',
  owner: '主催',
  description: '説明',
};

/** 主催の選択肢。組織の一覧は API トークンでは読めないので、これまでの予定で使った組織を、よく使う順に出す */
export function usedOwners(events: EventView[]): EventOwner[] {
  const counts = new Map<string, { owner: EventOwner; count: number }>();
  for (const owner of events.flatMap((event) => event.owners)) {
    const entry = counts.get(owner.code) ?? { owner, count: 0 };
    entry.count++;
    counts.set(owner.code, entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).map(({ owner }) => owner);
}

async function handleList(config: EventsConfig, origin?: string): Promise<Response> {
  const [records, fields] = await Promise.all([
    readAll(config, EVENTS_APP_ID, 'order by startDateTime desc, $id desc'),
    readFields(config, EVENTS_APP_ID),
  ]);
  const events = records.map(toEventView);
  const { venue, category, owner, description } = fields;
  return jsonResponse(
    {
      listUrl: `https://${config.kintoneDomain}/k/${EVENTS_APP_ID}/`,
      events,
      venues: choices(venue),
      categories: choices(category),
      owners: usedOwners(events),
      required: Object.entries({ venue, category, owners: owner, description })
        .filter(([, field]) => field?.required)
        .map(([key]) => key),
    },
    200,
    origin
  );
}

async function readEvent(config: EventsConfig, id: string): Promise<EventView> {
  const { record } = await kintone<{ record: KintoneRecord }>(config, `record.json?app=${EVENTS_APP_ID}&id=${id}`);
  return toEventView(record);
}

async function handleSave(
  request: Request,
  config: EventsConfig,
  id: string | null,
  origin?: string
): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  const parsed = parseEvent(body);
  if (!parsed.ok) return jsonResponse({ error: 'invalid', messages: parsed.errors }, 400, origin);
  const revision = (body as { revision?: unknown }).revision;
  if (id && !isRevision(revision)) return missingRevision(origin);

  const saved = await kintone<{ id?: string }>(config, 'record.json', {
    method: id ? 'PUT' : 'POST',
    body: JSON.stringify({
      app: EVENTS_APP_ID,
      ...(id ? { id, revision } : {}),
      record: eventRecord(parsed.value),
    }),
  });
  return jsonResponse({ event: await readEvent(config, id ?? String(saved.id)) }, id ? 200 : 201, origin);
}

const isRevision = (value: unknown): value is string => typeof value === 'string' && /^\d+$/.test(value);

function missingRevision(origin?: string): Response {
  return jsonResponse({ error: 'invalid', messages: ['画面を開き直してから、もう一度試してください'] }, 400, origin);
}

async function handleDelete(request: Request, config: EventsConfig, id: string, origin?: string): Promise<Response> {
  const revision = new URL(request.url).searchParams.get('revision');
  if (!isRevision(revision)) return missingRevision(origin);
  const params = new URLSearchParams({ app: EVENTS_APP_ID, 'ids[0]': id, 'revisions[0]': revision });
  await kintone(config, `records.json?${params}`, { method: 'DELETE' });
  return jsonResponse({ ok: true }, 200, origin);
}

const ONE = /^\/koho\/events\/(\d+)$/;

/** /koho/events… に答える。権限（events 操作）は koho.ts で確かめてある */
export async function handleEvents(
  request: Request,
  path: string,
  config: EventsConfig | null,
  auth: JWTPayload,
  origin?: string
): Promise<Response> {
  const id = ONE.exec(path)?.[1] ?? null;
  if (!id && path !== '/koho/events') return jsonResponse({ error: 'Not found' }, 404, origin);
  if (!config) {
    console.error('[Koho] KINTONE_EVENTS_WRITE_TOKEN is not set');
    return jsonResponse({ error: 'not_configured' }, 503, origin);
  }
  try {
    const { method } = request;
    if (!id && method === 'GET') return await handleList(config, origin);
    let response: Response;
    if (id ? method === 'PUT' : method === 'POST') response = await handleSave(request, config, id, origin);
    else if (id && method === 'DELETE') response = await handleDelete(request, config, id, origin);
    else return jsonResponse({ error: 'Method not allowed' }, 405, origin);
    // API トークンで書くと、kintone の「更新者」は Administrator になる。だれが変えたかは Worker のログに残す
    if (response.ok) console.log('[Koho] events:', method, id ?? 'new', 'by', auth.sub);
    return response;
  } catch (error) {
    return kintoneErrorResponse(error, { kind: 'events', what: '予定', fieldNames: FIELD_NAMES }, origin);
  }
}
