/**
 * 回覧板・配布資料を画面から登録する API（koho.ts から呼ぶ。OPS-PORTAL.md 2-6）。
 *
 * - GET  /koho/circulars        これまでの資料と、カテゴリの選択肢
 * - POST /koho/circulars/files  ファイルを 1 つ kintone に送り、fileKey を受け取る
 * - POST /koho/circulars        登録する（fileKey を付ける）
 *
 * 記録は kintone の配布資料アプリ（54）だけに置く。直す・消すのは kintone の画面でする
 */

import { jsonResponse } from './_cors';
import { JWTPayload } from './_jwt';
import {
  KintoneAccess,
  KintoneRecord,
  choices,
  handleUpload,
  isLocalDate,
  kintone,
  kintoneErrorResponse,
  quote,
  readAll,
  readFields,
  text,
} from './_koho-kintone';

const CIRCULARS_APP_ID = '54';
export const MAX_CIRCULAR_TEXT = 100;

const FIELD_NAMES: Record<string, string> = {
  title: '題名',
  distributionDate: '配布日',
  category: 'カテゴリ',
  distributor: '配布元',
  file: 'ファイル',
};

export interface CircularInput {
  title: string;
  date: string;
  category: string;
  distributor: string;
  fileKey: string;
}

export function parseCircular(body: unknown): { ok: true; value: CircularInput } | { ok: false; errors: string[] } {
  const input = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const str = (key: string) => (typeof input[key] === 'string' ? (input[key] as string).trim() : '');
  const value = {
    title: str('title'),
    date: str('date'),
    category: str('category'),
    distributor: str('distributor'),
    fileKey: str('fileKey'),
  };
  const errors: string[] = [];
  if (!value.title) errors.push('題名を書いてください');
  if (/[\r\n]/.test(value.title + value.distributor)) errors.push('題名と配布元は 1 行で書いてください');
  if (Math.max(value.title.length, value.distributor.length) > MAX_CIRCULAR_TEXT) {
    errors.push(`題名と配布元は ${MAX_CIRCULAR_TEXT} 文字までです`);
  }
  if (!isLocalDate(value.date)) errors.push('配布日を選んでください');
  if (!value.category) errors.push('カテゴリを選んでください');
  if (!value.distributor) errors.push('配布元を書いてください');
  if (!value.fileKey) errors.push('ファイルを選んでください');
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value };
}

async function handleList(config: KintoneAccess, origin?: string): Promise<Response> {
  const [records, fields] = await Promise.all([
    readAll(config, CIRCULARS_APP_ID, 'order by distributionDate desc, $id desc'),
    readFields(config, CIRCULARS_APP_ID),
  ]);
  const circulars = records.map((record: KintoneRecord) => ({
    id: text(record.$id),
    title: text(record.title),
    date: text(record.distributionDate),
    category: text(record.category),
    distributor: text(record.distributor),
  }));
  return jsonResponse({ circulars, categories: choices(fields.category) }, 200, origin);
}

async function handleAdd(request: Request, config: KintoneAccess, origin?: string): Promise<Response> {
  const parsed = parseCircular(await request.json().catch(() => null));
  if (!parsed.ok) return jsonResponse({ error: 'invalid', messages: parsed.errors }, 400, origin);
  const { title, date, category, distributor, fileKey } = parsed.value;

  // 2 度押しや、自動登録と重なったときに、同じ資料が 2 つ並ばないようにする
  const params = new URLSearchParams({ app: CIRCULARS_APP_ID, query: `title = ${quote(title)} limit 1` });
  const { records } = await kintone<{ records: KintoneRecord[] }>(config, `records.json?${params}`);
  if (records.length > 0) {
    const messages = [`「${title}」は、もう登録されています。別の資料なら、題名を変えてください`];
    return jsonResponse({ error: 'duplicate', messages }, 409, origin);
  }

  const { id } = await kintone<{ id: string }>(config, 'record.json', {
    method: 'POST',
    body: JSON.stringify({
      app: CIRCULARS_APP_ID,
      record: {
        title: { value: title },
        distributionDate: { value: date },
        category: { value: category },
        distributor: { value: distributor },
        file: { value: [{ fileKey }] },
      },
    }),
  });
  return jsonResponse({ id: String(id) }, 201, origin);
}

/** /koho/circulars… に答える。権限（circulars 操作）は koho.ts で確かめてある */
export async function handleCirculars(
  request: Request,
  path: string,
  config: KintoneAccess | null,
  auth: JWTPayload,
  origin?: string
): Promise<Response> {
  const isUpload = path === '/koho/circulars/files';
  if (!isUpload && path !== '/koho/circulars') return jsonResponse({ error: 'Not found' }, 404, origin);
  if (!config) {
    console.error('[Koho] KINTONE_CIRCULARS_WRITE_TOKEN is not set');
    return jsonResponse({ error: 'not_configured' }, 503, origin);
  }
  try {
    if (request.method === 'GET' && !isUpload) return await handleList(config, origin);
    if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405, origin);
    if (isUpload) return await handleUpload(request, config, origin);
    const response = await handleAdd(request, config, origin);
    // API トークンで書くと、kintone の「作成者」は人の名前にならない。だれが登録したかは Worker のログに残す
    if (response.ok) console.log('[Koho] circulars: added by', auth.sub);
    return response;
  } catch (error) {
    return kintoneErrorResponse(error, { kind: 'circulars', what: '資料', fieldNames: FIELD_NAMES }, origin);
  }
}
