/**
 * 自動登録の結果（koho.ts から呼ぶ。GET /koho/import-log）。
 *
 * NAS のフォルダから配布資料・会議情報を kintone に登録するしくみ（別のリポジトリ miyosino-kintone-importer）が、
 * 1 回動くごとに kintone の「配布資料 自動登録の記録」（152）に 1 レコード残す。その新しいものを返す。
 * エラー内容にはファイル名が入るので、アプリを見られる役割（事務員・システム管理）にだけ返す
 */

import { jsonResponse } from './_cors';

/** kintone の「配布資料 自動登録の記録」 */
export const IMPORT_LOG_APP_ID = '152';
const RUN_LIMIT = 10;

export interface ImportRun {
  id: string;
  /** 動かした日時（ISO 8601） */
  runAt: string;
  /** 成功／エラーあり／実行できなかった */
  result: string;
  registered: number;
  rejected: number;
  failed: number;
  errors: string;
}

type Field = { value?: unknown } | undefined;

const text = (field: Field) => (typeof field?.value === 'string' ? field.value : '');
const count = (field: Field) => Number(field?.value) || 0;

export function toImportRun(record: Record<string, Field>): ImportRun {
  return {
    id: text(record.$id),
    runAt: text(record.runAt),
    result: text(record.result),
    registered: count(record.registered),
    rejected: count(record.rejected),
    failed: count(record.failed),
    errors: text(record.errors),
  };
}

export async function handleImportLog(domain: string, token: string | undefined, origin?: string): Promise<Response> {
  if (!token) return jsonResponse({ error: 'not_configured' }, 503, origin);
  const url = new URL(`https://${domain}/k/v1/records.json`);
  url.searchParams.set('app', IMPORT_LOG_APP_ID);
  url.searchParams.set('query', `order by runAt desc limit ${RUN_LIMIT}`);
  const response = await fetch(url.toString(), { headers: { 'X-Cybozu-API-Token': token } });
  if (!response.ok) {
    console.error('[Koho] import log read failed:', response.status, (await response.text()).slice(0, 300));
    return jsonResponse({ error: 'kintone_failed' }, 502, origin);
  }
  const { records } = (await response.json()) as { records: Record<string, Field>[] };
  return jsonResponse(
    { listUrl: `https://${domain}/k/${IMPORT_LOG_APP_ID}/`, runs: records.map(toImportRun) },
    200,
    origin
  );
}
