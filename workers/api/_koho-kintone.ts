/**
 * koho Worker が kintone を読み書きする共通の部品（予定・回覧板・会議情報で使う）
 */

import { jsonResponse } from './_cors';

export type KintoneField = { value?: unknown } | undefined;
export type KintoneRecord = Record<string, KintoneField>;

export interface KintoneAccess {
  kintoneDomain: string;
  /** API トークン。ルックアップで 2 つのアプリを使うときは、カンマでつなぐ */
  kintoneToken: string;
}

export interface FormField {
  required?: boolean;
  options?: Record<string, { label: string; index: string }>;
}

const JST_MS = 9 * 60 * 60 * 1000;
const PAGE_SIZE = 500;
/** kintone の offset の上限（10,000）まで */
const MAX_PAGES = 20;

/** 文字の項目の値。空の項目や、項目そのものがないときは空文字 */
export const text = (field: KintoneField) => (typeof field?.value === 'string' ? field.value : '');

/** kintone の日時（UTC）を、日本時間の「YYYY-MM-DDTHH:mm」にする */
export function toJstLocal(value: string): string {
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? '' : new Date(ms + JST_MS).toISOString().slice(0, 16);
}

/** 「YYYY-MM-DDTHH:mm」が、ある日時か（2 月 30 日などを通さない） */
export function isLocalDateTime(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  return toJstLocal(`${value}:00+09:00`) === value;
}

export const isLocalDate = (value: unknown): value is string =>
  typeof value === 'string' && isLocalDateTime(`${value}T00:00`);

/** 日本時間の「YYYY-MM-DDTHH:mm」を、kintone に書く形にする */
export const toKintoneTime = (local: string) => `${local}:00+09:00`;

/** kintone に断られた。fieldErrors は、項目ごとの断り（CB_VA01 の errors） */
export class KintoneError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fieldErrors: unknown
  ) {
    super(`kintone ${status} ${code}`);
  }
}

async function readResponse<T>(response: Response): Promise<T> {
  if (response.ok) return (await response.json()) as T;
  const error = (await response.json().catch(() => ({}))) as { code?: string; errors?: unknown };
  throw new KintoneError(response.status, error.code ?? '', error.errors);
}

export async function kintone<T>(access: KintoneAccess, path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`https://${access.kintoneDomain}/k/v1/${path}`, {
    ...init,
    headers: {
      'X-Cybozu-API-Token': access.kintoneToken,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  return readResponse<T>(response);
}

/** 条件に合うレコードを全部読む。query には並べ方（order by）まで書く */
export async function readAll(access: KintoneAccess, app: string, query: string): Promise<KintoneRecord[]> {
  const all: KintoneRecord[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const params = new URLSearchParams({ app, query: `${query} limit ${PAGE_SIZE} offset ${page * PAGE_SIZE}` });
    const { records } = await kintone<{ records: KintoneRecord[] }>(access, `records.json?${params}`);
    all.push(...records);
    if (records.length < PAGE_SIZE) break;
  }
  return all;
}

export async function readFields(access: KintoneAccess, app: string): Promise<Record<string, FormField>> {
  const form = await kintone<{ properties: Record<string, FormField> }>(access, `app/form/fields.json?app=${app}`);
  return form.properties;
}

/** ドロップダウンの選択肢（kintone で並べた順） */
export function choices(field: FormField | undefined): string[] {
  return Object.values(field?.options ?? {})
    .sort((a, b) => Number(a.index) - Number(b.index))
    .map((option) => option.label);
}

/** kintone のクエリに書く文字列 */
export const quote = (value: string) => `"${value.replace(/\\/g, '\\\\').replace(/"/g, String.raw`\"`)}"`;

/** 中継する Cloudflare の上限（1 回 100 MB）より少し小さくする。画面（registerDraft.ts）では、ファイルを 99 MB までにしている */
const MAX_UPLOAD_BYTES = 100_000_000;

/**
 * 画面から届いたファイル（multipart の file が 1 つ）を、そのまま kintone に渡して fileKey を返す。
 * 会議の音声は 100 MB 近くあり、Worker のメモリ（128 MB）に読み込むと足りなくなるので、中身を読まずに流す。
 * レコードに付けなかったファイルは、kintone が 3 日で消す
 */
export async function handleUpload(request: Request, access: KintoneAccess, origin?: string): Promise<Response> {
  const invalid = (message: string, status: number) =>
    jsonResponse({ error: 'invalid', messages: [message] }, status, origin);
  const contentType = request.headers.get('Content-Type') ?? '';
  if (!contentType.startsWith('multipart/form-data') || !request.body) {
    return invalid('ファイルの送り方が正しくありません', 400);
  }
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_UPLOAD_BYTES) {
    return invalid('ファイルが大きすぎます（1 つ 99 MB まで）', 413);
  }
  const response = await fetch(`https://${access.kintoneDomain}/k/v1/file.json`, {
    method: 'POST',
    headers: { 'X-Cybozu-API-Token': access.kintoneToken, 'Content-Type': contentType },
    body: request.body,
  });
  const { fileKey } = await readResponse<{ fileKey: string }>(response);
  return jsonResponse({ fileKey }, 201, origin);
}

/** kintone の項目ごとの断りを、画面の項目の名前にして並べる */
function fieldMessages(errors: unknown, names: Record<string, string>): string[] {
  if (typeof errors !== 'object' || errors === null) return [];
  return Object.entries(errors as Record<string, { messages?: string[] }>).map(([key, { messages }]) => {
    const code = /^record[.[]([^.\]]+)/.exec(key)?.[1] ?? '';
    return `${names[code] ?? code}: ${(messages ?? []).join(' ')}`;
  });
}

/** kintone の断りを、画面に出す文にする。what は「予定」など、kind はログに出す名前 */
export function kintoneErrorResponse(
  error: unknown,
  { kind, what, fieldNames }: { kind: string; what: string; fieldNames: Record<string, string> },
  origin?: string
): Response {
  if (!(error instanceof KintoneError)) {
    console.error(`[Koho] ${kind}:`, error);
    return jsonResponse({ error: 'kintone_failed', messages: ['kintone とつながりませんでした'] }, 502, origin);
  }
  console.error(`[Koho] ${kind}: kintone`, error.status, error.code);
  if (error.code === 'GAIA_CO02') {
    const messages = [`ほかの人が先にこの${what}を直しました。画面を読み込み直してから、もう一度直してください`];
    return jsonResponse({ error: 'conflict', messages }, 409, origin);
  }
  if (error.code === 'GAIA_RE01') {
    const messages = [`この${what}は、もう消されています。画面を読み込み直してください`];
    return jsonResponse({ error: 'gone', messages }, 409, origin);
  }
  const messages = fieldMessages(error.fieldErrors, fieldNames);
  if (messages.length > 0) return jsonResponse({ error: 'invalid', messages }, 400, origin);
  return jsonResponse(
    {
      error: 'kintone_failed',
      messages: ['kintone に断られました。時間をおいても直らなければ、システム管理者に知らせてください'],
    },
    502,
    origin
  );
}
