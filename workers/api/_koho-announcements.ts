/**
 * 広報ページの「お知らせを出す」の API（koho.ts から呼ぶ。LINE.md 5 章）。
 *
 * - POST /koho/announcements/preview  入力を確かめ、LINE に届く文面と、届く人数・今月の残りの通数を返す（確認画面）
 * - POST /koho/announcements          添付を kintone に上げ、お知らせ（53）を「公開」で追加する。
 *                                     「LINE でも知らせる」なら、続けて友だち全員に送る
 * - GET  /koho/announcements          広報ページから出したお知らせと、LINE で送ったかどうか
 * - POST /koho/announcements/:id/line LINE だけ送る・送り直す（まだ送っていないものだけ）
 * - POST /koho/line/test              運営の LINE（LINE_TEST_USER_IDS）にだけ送る
 *
 * kintone の登録が先。LINE だけ失敗したら、記録を残して画面から送り直せるようにする。
 */

import { jsonResponse } from './_cors';
import { JWTPayload } from './_jwt';
import {
  ANNOUNCEMENTS_APP_ID,
  NoticeRow,
  NoticeStatus,
  RESENDABLE,
  RETRY_KEY_HOURS,
  SendOutcome,
  checkFiles,
  hoursSince,
  kintoneRecord,
  lineBroadcast,
  lineStatus,
  lineTestSend,
  lineText,
  parseAnnouncement,
  testUserIds,
  toNoticeView,
} from './_koho-line';

export interface AnnouncementsConfig {
  db: D1Database;
  kintoneDomain: string;
  /** お知らせアプリ（53）の API トークン（閲覧・追加） */
  kintoneToken: string;
  /** LINE のチャネルアクセストークン（なければ LINE には送れない） */
  lineToken?: string;
  lineTestUserIds?: string;
  siteUrl: string;
}

/** 1 回に受け付ける大きさ（添付 5 つ × 10 MB ＋ 文字の項目） */
const MAX_REQUEST_BYTES = 51 * 1024 * 1024;

const NOTICE_COLUMNS =
  'id, record_id, title, importance, status, retry_key, recipients, error, posted_by_name, created_at, attempted_at, sent_at, sent_by_name';

function invalid(messages: string[], origin?: string, status = 400): Response {
  return jsonResponse({ error: 'invalid', messages }, status, origin);
}

/** kintone に断られたとき（中身はログにだけ出す） */
class KintoneError extends Error {}

async function kintoneUpload(config: AnnouncementsConfig, file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file, file.name);
  const response = await fetch(`https://${config.kintoneDomain}/k/v1/file.json`, {
    method: 'POST',
    headers: { 'X-Cybozu-API-Token': config.kintoneToken },
    body: form,
  });
  if (!response.ok) {
    console.error('[Koho] kintone file upload failed:', response.status, (await response.text()).slice(0, 300));
    throw new KintoneError('upload');
  }
  return ((await response.json()) as { fileKey: string }).fileKey;
}

async function kintoneAddRecord(config: AnnouncementsConfig, record: unknown): Promise<string> {
  const response = await fetch(`https://${config.kintoneDomain}/k/v1/record.json`, {
    method: 'POST',
    headers: { 'X-Cybozu-API-Token': config.kintoneToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ app: ANNOUNCEMENTS_APP_ID, record }),
  });
  if (!response.ok) {
    console.error('[Koho] kintone record add failed:', response.status, (await response.text()).slice(0, 300));
    throw new KintoneError('record');
  }
  return String(((await response.json()) as { id: string }).id);
}

async function readNotice(db: D1Database, id: number): Promise<NoticeRow | null> {
  return db.prepare(`SELECT ${NOTICE_COLUMNS} FROM line_notices WHERE id = ?`).bind(id).first<NoticeRow>();
}

/** 送る前に、残りの通数が足りるかを確かめる。足りなければ画面に出す一文 */
async function quotaProblem(config: AnnouncementsConfig, now: Date): Promise<string | null> {
  if (!config.lineToken) return 'LINE に送るしくみが、まだ準備中です';
  try {
    const status = await lineStatus(config.lineToken, now);
    return status.blocked ? '今月 LINE で送れる通数が足りません。来月になるまで LINE では送れません' : null;
  } catch (error) {
    console.error('[Koho] LINE status failed:', error);
    return 'LINE の状態を確かめられませんでした。時間をおいて、もう一度押してください';
  }
}

/**
 * 記録 1 件を LINE で送る。二重に送らないよう、先に「送っている」にしてから LINE を呼ぶ。
 * 送っている途中（分からない）のものだけは同じ retry key で送り直し、それ以外は新しい key にする
 */
async function sendNotice(
  config: AnnouncementsConfig,
  row: NoticeRow,
  senderName: string,
  now: Date
): Promise<NoticeRow> {
  const retryKey = row.status === 'sending' ? row.retry_key : crypto.randomUUID();
  const claimed = await config.db
    .prepare(
      "UPDATE line_notices SET status = 'sending', retry_key = ?, attempted_at = datetime('now'), sent_by_name = ?, error = NULL WHERE id = ? AND status = ?"
    )
    .bind(retryKey, senderName, row.id, row.status)
    .run();
  if (Number(claimed.meta?.changes ?? 0) !== 1) {
    // ほかの人（または二度押し）が先に送り始めた
    return (await readNotice(config.db, row.id)) ?? row;
  }

  let recipients: number | null = null;
  try {
    recipients = (await lineStatus(config.lineToken, now)).recipients;
  } catch {
    // 人数が分からなくても送る（記録に残らないだけ）
  }
  const outcome: SendOutcome = await lineBroadcast(
    config.lineToken ?? '',
    lineText(row.title, row.importance, config.siteUrl),
    retryKey
  );
  if (outcome.result === 'sent') {
    await config.db
      .prepare("UPDATE line_notices SET status = 'sent', sent_at = datetime('now'), recipients = ?, error = NULL WHERE id = ?")
      .bind(recipients, row.id)
      .run();
  } else {
    console.error('[Koho] LINE broadcast:', outcome.result, outcome.reason);
    const status: NoticeStatus = outcome.result === 'failed' ? 'failed' : 'sending';
    const message =
      outcome.result === 'failed'
        ? outcome.reason
        : '送れたか分かりません。LINE公式アカウントの管理画面で届いているかを確かめてから、送り直してください';
    await config.db
      .prepare('UPDATE line_notices SET status = ?, error = ? WHERE id = ?')
      .bind(status, message, row.id)
      .run();
  }
  return (await readNotice(config.db, row.id)) ?? row;
}

export async function handlePreview(
  request: Request,
  config: AnnouncementsConfig,
  origin?: string
): Promise<Response> {
  const parsed = parseAnnouncement(await request.json().catch(() => null));
  if (!parsed.ok) return invalid(parsed.errors, origin);
  let line = null;
  try {
    line = await lineStatus(config.lineToken, new Date());
  } catch (error) {
    console.error('[Koho] LINE status failed:', error);
  }
  return jsonResponse(
    { lineText: lineText(parsed.value.title, parsed.value.importance, config.siteUrl), line },
    200,
    origin
  );
}

export async function handleCreate(
  request: Request,
  config: AnnouncementsConfig,
  payload: JWTPayload,
  origin?: string
): Promise<Response> {
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_REQUEST_BYTES) {
    return invalid(['添付が大きすぎます（1 つ 10 MB まで、5 つまで）'], origin, 413);
  }
  const form = await request.formData().catch(() => null);
  if (!form) return invalid(['入力の形が正しくありません'], origin);
  const parsed = parseAnnouncement({
    title: form.get('title'),
    body: form.get('body'),
    importance: form.get('importance'),
    notifyLine: form.get('notifyLine'),
  });
  const files = form.getAll('files').filter((f): f is File => typeof f !== 'string');
  const fileErrors = checkFiles(files);
  if (!parsed.ok || fileErrors.length > 0) {
    return invalid([...(parsed.ok ? [] : parsed.errors), ...fileErrors], origin);
  }
  const input = parsed.value;
  const now = new Date();

  // LINE で送れないと分かっているなら、kintone に入れる前に止める（入れてから送れないと困るため）
  if (input.notifyLine) {
    const problem = await quotaProblem(config, now);
    if (problem) return jsonResponse({ error: 'line_unavailable', messages: [problem] }, 409, origin);
  }

  let recordId: string;
  try {
    const fileKeys: string[] = [];
    for (const file of files) fileKeys.push(await kintoneUpload(config, file));
    recordId = await kintoneAddRecord(config, kintoneRecord(input, now, fileKeys));
  } catch (error) {
    if (!(error instanceof KintoneError)) console.error('[Koho] kintone error:', error);
    return jsonResponse(
      {
        error: 'kintone_failed',
        messages: ['kintone に登録できませんでした。時間をおいて、もう一度送ってください（LINE には送っていません）'],
      },
      502,
      origin
    );
  }

  const inserted = await config.db
    .prepare(
      `INSERT INTO line_notices (record_id, title, importance, status, retry_key, posted_by, posted_by_name) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING ${NOTICE_COLUMNS}`
    )
    .bind(
      recordId,
      input.title,
      input.importance,
      input.notifyLine ? 'pending' : 'skipped',
      crypto.randomUUID(),
      payload.sub,
      payload.name
    )
    .first<NoticeRow>();
  if (!inserted) {
    return jsonResponse({ error: 'Internal server error' }, 500, origin);
  }
  const notice = input.notifyLine ? await sendNotice(config, inserted, payload.name, now) : inserted;
  return jsonResponse({ recordId, notice: toNoticeView(notice) }, 201, origin);
}

export async function handleList(config: AnnouncementsConfig, origin?: string): Promise<Response> {
  const { results } = await config.db
    .prepare(`SELECT ${NOTICE_COLUMNS} FROM line_notices ORDER BY id DESC LIMIT 30`)
    .all<NoticeRow>();
  return jsonResponse({ notices: (results ?? []).map(toNoticeView) }, 200, origin);
}

export async function handleSendLine(
  config: AnnouncementsConfig,
  id: number,
  payload: JWTPayload,
  origin?: string
): Promise<Response> {
  const row = await readNotice(config.db, id);
  if (!row) return jsonResponse({ error: 'Not found' }, 404, origin);
  const now = new Date();
  if (!RESENDABLE.includes(row.status)) {
    return invalid(['このお知らせは、もう LINE で送りました'], origin, 409);
  }
  if (row.status === 'sending' && hoursSince(row.attempted_at, now) > RETRY_KEY_HOURS) {
    return invalid(
      [
        '前に送ってから時間がたったので、ここからは送り直せません。LINE公式アカウントの管理画面で届いているかを確かめ、届いていなければシステム管理者に頼んでください',
      ],
      origin,
      409
    );
  }
  const problem = await quotaProblem(config, now);
  if (problem) return jsonResponse({ error: 'line_unavailable', messages: [problem] }, 409, origin);
  const notice = await sendNotice(config, row, payload.name, now);
  return jsonResponse({ notice: toNoticeView(notice) }, 200, origin);
}

export async function handleTestSend(
  request: Request,
  config: AnnouncementsConfig,
  origin?: string
): Promise<Response> {
  const parsed = parseAnnouncement(await request.json().catch(() => null));
  if (!parsed.ok) return invalid(parsed.errors, origin);
  const to = testUserIds(config.lineTestUserIds);
  if (!config.lineToken || to.length === 0) {
    return jsonResponse({ error: 'line_unavailable', messages: ['テスト送信の宛先が、まだ設定されていません'] }, 409, origin);
  }
  const outcome = await lineTestSend(
    config.lineToken,
    to,
    lineText(parsed.value.title, parsed.value.importance, config.siteUrl)
  );
  if (outcome.result !== 'sent') {
    console.error('[Koho] LINE test send:', outcome.result, outcome.reason);
    return jsonResponse({ error: 'line_failed', messages: ['テスト送信できませんでした'] }, 502, origin);
  }
  return jsonResponse({ sentTo: to.length }, 200, origin);
}
