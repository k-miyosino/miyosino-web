/**
 * 広報ページの「お知らせを出す」（LINE.md）: 入力の確かめ方・kintone に入れる形・LINE に送る文面・LINE の API。
 *
 * お知らせは kintone のお知らせアプリ（53）に「公開」で追加し、組合員への通知は kintone の条件通知に任せる。
 * 「LINE でも知らせる」なら、LINE公式アカウントの友だち全員に、タイトルとお知らせのページへのリンクだけを送る
 * （本文は送らない。LINE.md 2 章）。LINE の配信は取り消せないので、D1 の line_notices に状態を残し、
 * 同じ X-Line-Retry-Key で二重に送らないようにする（LINE.md 5-3）。
 *
 * 画像（段階 2。LINE.md 7 章）: 投稿した人がチェックした画像だけを、ブラウザで縮めた JPEG で受け取り、
 * KV（miyosino-line-images）に推測できない名前で、1 年の期限を付けて置く。LINE はその画像を GET /line/images/:id.jpg（ログインなし）から読みに来る。
 */

/** お知らせのアプリ（announcements.ts・_koho-catalog.ts と同じ） */
export const ANNOUNCEMENTS_APP_ID = '53';

export const IMPORTANCES = ['必須', '推奨', '任意'] as const;
export type Importance = (typeof IMPORTANCES)[number];

export const MAX_TITLE = 80;
export const MAX_BODY = 5000;
export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** LINE に載せる画像（1 回の配信は吹き出し 5 つまで。文字 1 つ ＋ 画像 4 枚。LINE.md 6 章） */
export const MAX_LINE_IMAGES = 4;
/** LINE の上限: 元の画像 10 MB・プレビュー 1 MB */
export const MAX_LINE_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_LINE_PREVIEW_BYTES = 1024 * 1024;

export interface AnnouncementInput {
  title: string;
  body: string;
  importance: Importance;
  notifyLine: boolean;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: string[] };

/** 「LINE でも知らせる」の初めの状態（LINE.md 4 章: 必須・推奨は送る、任意は送らない） */
export function defaultNotifyLine(importance: string): boolean {
  return importance === '必須' || importance === '推奨';
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asBoolean(value: unknown): boolean {
  return value === true || value === 'true' || value === '1';
}

/** 画面から届いたお知らせを確かめる（JSON でも multipart の文字の項目でも同じ）。エラーは画面に出せる日本語 */
export function parseAnnouncement(data: unknown): Parsed<AnnouncementInput> {
  if (typeof data !== 'object' || data === null) {
    return { ok: false, errors: ['入力の形が正しくありません'] };
  }
  const fields = data as Record<string, unknown>;
  const errors: string[] = [];
  const title = asText(fields.title);
  const body = asText(fields.body);
  const importance = asText(fields.importance);
  if (!title) errors.push('タイトルを書いてください');
  else if (title.length > MAX_TITLE) errors.push(`タイトルは ${MAX_TITLE} 文字までです`);
  if (/[\r\n]/.test(title)) errors.push('タイトルは 1 行で書いてください');
  if (!body) errors.push('本文を書いてください');
  else if (body.length > MAX_BODY) errors.push(`本文は ${MAX_BODY} 文字までです`);
  if (!(IMPORTANCES as readonly string[]).includes(importance)) errors.push('重要度を選んでください');
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { title, body, importance: importance as Importance, notifyLine: asBoolean(fields.notifyLine) },
  };
}

/** 添付のファイルを確かめる（数と大きさ） */
export function checkFiles(files: { name: string; size: number }[]): string[] {
  const errors: string[] = [];
  if (files.length > MAX_FILES) errors.push(`添付は ${MAX_FILES} つまでです`);
  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) errors.push(`「${file.name}」が大きすぎます（1 つ 10 MB まで）`);
    if (file.size === 0) errors.push(`「${file.name}」が空です`);
  }
  return errors;
}

/** LINE に載せる画像 1 枚（ブラウザで縮めた JPEG の、元の大きさとプレビュー） */
export interface LineImageUpload {
  original: Uint8Array;
  preview: Uint8Array;
}

/** JPEG か（先頭の FF D8 FF）。ブラウザで JPEG に作り直してから送ってくるので、JPEG だけ受け付ける */
export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

/** LINE に載せる画像を確かめる（枚数・元とプレビューの数がそろっているか・大きさ・JPEG か） */
export function checkLineImages(images: LineImageUpload[], previewCount: number): string[] {
  const errors: string[] = [];
  if (images.length !== previewCount) errors.push('LINE に載せる画像の送り方が正しくありません');
  if (images.length > MAX_LINE_IMAGES) errors.push(`LINE に載せる画像は ${MAX_LINE_IMAGES} 枚までです`);
  images.forEach((image, i) => {
    const n = i + 1;
    if (!isJpeg(image.original) || !isJpeg(image.preview)) {
      errors.push(`LINE に載せる ${n} 枚目の画像が JPEG ではありません`);
    }
    if (image.original.length > MAX_LINE_IMAGE_BYTES || image.preview.length > MAX_LINE_PREVIEW_BYTES) {
      errors.push(`LINE に載せる ${n} 枚目の画像が大きすぎます`);
    }
  });
  return errors;
}

/** 画像の名前（推測できない 128 ビットのランダムな値。LINE.md 7 章） */
export function newImageId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** GET /line/images/:file の :file。元の画像は {id}.jpg、プレビューは {id}-preview.jpg */
export const IMAGE_PATH = /^\/line\/images\/([0-9a-f]{32}(?:-preview)?)\.jpg$/;

/** LINE に載せる画像を残す期間（KV の期限。LINE.md 7 章。1 年） */
export const IMAGE_TTL_SECONDS = 365 * 24 * 60 * 60;

/** KV に置くときの名前 */
export function imageKeys(id: string): { original: string; preview: string } {
  return { original: `${id}.jpg`, preview: `${id}-preview.jpg` };
}

/** D1 の image_ids（JSON の配列）を読む。形が違えば画像なし */
export function parseImageIds(value: string | null | undefined): string[] {
  try {
    const ids = JSON.parse(value ?? '[]') as unknown;
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id)) : [];
  } catch {
    return [];
  }
}

/** 日本時間の日付（'YYYY-MM-DD'）。days で前後にずらす */
export function jstDate(now: Date, days = 0): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000 + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** 本文（ふつうの文章）を kintone のリッチエディターの HTML にする。画面は HTML として出すので、必ず逃がす */
export function bodyToHtml(body: string): string {
  const escaped = body
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
  return escaped
    .split(/\r?\n/)
    .map((line) => `<div>${line || '<br />'}</div>`)
    .join('');
}

/** kintone のお知らせアプリに入れるレコード */
export function kintoneRecord(input: AnnouncementInput, now: Date, fileKeys: string[]) {
  return {
    title: { value: input.title },
    body: { value: bodyToHtml(input.body) },
    date: { value: jstDate(now) },
    importance: { value: input.importance },
    publish: { value: '公開' },
    attachment: { value: fileKeys.map((fileKey) => ({ fileKey })) },
  };
}

/** お知らせのページ（LINE の中のブラウザではなく、ふだんのブラウザで開くようにする。LINE.md 6 章） */
export function announcementsUrl(siteUrl: string): string {
  return `${siteUrl.replace(/\/+$/, '')}/member/announcements/?openExternalBrowser=1`;
}

/** LINE に送る文面（LINE.md 6 章）。本文は入れない。確認画面にも、この関数の結果をそのまま出す */
export function lineText(title: string, importance: string, siteUrl: string): string {
  return [
    `【お知らせ】${title}`,
    ...(importance === '必須' ? ['※必ずお読みください'] : []),
    '',
    'くわしくは組合員専用ページで（ログインが必要です）',
    announcementsUrl(siteUrl),
  ].join('\n');
}

export type LineMessage =
  | { type: 'text'; text: string }
  | { type: 'image'; originalContentUrl: string; previewImageUrl: string };

/** LINE に送る吹き出し（文字 1 つ ＋ 画像）。画像の URL は、この Worker の GET /line/images/… */
export function lineMessages(text: string, imageIds: string[], workerOrigin: string): LineMessage[] {
  const base = `${workerOrigin.replace(/\/+$/, '')}/line/images`;
  return [
    { type: 'text', text },
    ...imageIds.slice(0, MAX_LINE_IMAGES).map((id) => ({
      type: 'image' as const,
      originalContentUrl: `${base}/${imageKeys(id).original}`,
      previewImageUrl: `${base}/${imageKeys(id).preview}`,
    })),
  ];
}

// ---- LINE Messaging API ----

const LINE_API = 'https://api.line.me';

function lineHeaders(token: string, extra: Record<string, string> = {}): Record<string, string> {
  return { Authorization: `Bearer ${token}`, ...extra };
}

/** 今月の残りの通数。上限がない（有料で追加できる）なら null */
export async function lineRemaining(token: string): Promise<number | null> {
  const [quota, consumption] = await Promise.all([
    fetch(`${LINE_API}/v2/bot/message/quota`, { headers: lineHeaders(token) }),
    fetch(`${LINE_API}/v2/bot/message/quota/consumption`, { headers: lineHeaders(token) }),
  ]);
  if (!quota.ok || !consumption.ok) {
    throw new Error(`LINE quota error: ${quota.status} ${consumption.status}`);
  }
  const q = (await quota.json()) as { type?: string; value?: number };
  const c = (await consumption.json()) as { totalUsage?: number };
  if (q.type !== 'limited') return null;
  return Math.max(Number(q.value ?? 0) - Number(c.totalUsage ?? 0), 0);
}

/**
 * 届く友だちのおおよその数（友だち − ブロック）。LINE は前日までの数しか返さないので、
 * 前日・前々日の順に試す。分からなければ null
 */
export async function lineRecipients(token: string, now: Date): Promise<number | null> {
  for (const days of [-1, -2]) {
    const date = jstDate(now, days).replace(/-/g, '');
    const response = await fetch(`${LINE_API}/v2/bot/insight/followers?date=${date}`, {
      headers: lineHeaders(token),
    });
    if (!response.ok) continue;
    const data = (await response.json()) as { status?: string; followers?: number; blocks?: number };
    if (data.status === 'ready') {
      return Math.max(Number(data.followers ?? 0) - Number(data.blocks ?? 0), 0);
    }
  }
  return null;
}

export interface LineStatus {
  /** LINE のトークンが設定されているか */
  configured: boolean;
  /** 届く友だちのおおよその数（分からなければ null） */
  recipients: number | null;
  /** 今月の残りの通数（上限がなければ null） */
  remaining: number | null;
  /** 残りの通数が足りず、送れない */
  blocked: boolean;
}

export async function lineStatus(token: string | undefined, now: Date): Promise<LineStatus> {
  if (!token) return { configured: false, recipients: null, remaining: null, blocked: true };
  const [recipients, remaining] = await Promise.all([lineRecipients(token, now), lineRemaining(token)]);
  const blocked = remaining !== null && (remaining === 0 || (recipients !== null && remaining < recipients));
  return { configured: true, recipients, remaining, blocked };
}

/** 送った結果。sent: 送れた／failed: 送れなかった（LINE が断った）／unknown: 送れたか分からない */
export type SendOutcome =
  | { result: 'sent' }
  | { result: 'failed'; reason: string }
  | { result: 'unknown'; reason: string };

/** LINE の返事を、送れた・送れなかった・分からない、に分ける */
export async function classifyLineResponse(response: Response): Promise<SendOutcome> {
  if (response.ok) return { result: 'sent' };
  // 同じ X-Line-Retry-Key で、もう受け付けたもの（前に送れていた）
  if (response.status === 409 && response.headers.get('x-line-accepted-request-id')) {
    return { result: 'sent' };
  }
  const detail = (await response.text().catch(() => '')).slice(0, 300);
  if (response.status >= 500) return { result: 'unknown', reason: `LINE ${response.status} ${detail}` };
  if (response.status === 429) {
    return { result: 'failed', reason: '今月送れる通数を使い切ったか、送る回数が多すぎます' };
  }
  return { result: 'failed', reason: `LINE が受け付けませんでした（${response.status}）` };
}

/** 友だち全員に送る（broadcast）。同じ retryKey なら、LINE が 2 度は送らない */
export async function lineBroadcast(token: string, messages: LineMessage[], retryKey: string): Promise<SendOutcome> {
  try {
    const response = await fetch(`${LINE_API}/v2/bot/message/broadcast`, {
      method: 'POST',
      headers: lineHeaders(token, { 'Content-Type': 'application/json', 'X-Line-Retry-Key': retryKey }),
      body: JSON.stringify({ messages }),
    });
    return await classifyLineResponse(response);
  } catch (error) {
    return { result: 'unknown', reason: error instanceof Error ? error.message : 'network error' };
  }
}

/** テスト送信の宛先（LINE_TEST_USER_IDS。カンマ区切り）。LINE のユーザー ID の形のものだけ */
export function testUserIds(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^U[0-9a-f]{32}$/.test(s));
}

/** 運営の LINE にだけ送る（multicast）。文字の頭に【テスト送信】を付ける */
export async function lineTestSend(token: string, to: string[], messages: LineMessage[]): Promise<SendOutcome> {
  const marked = messages.map((m) => (m.type === 'text' ? { ...m, text: `【テスト送信】\n${m.text}` } : m));
  try {
    const response = await fetch(`${LINE_API}/v2/bot/message/multicast`, {
      method: 'POST',
      headers: lineHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ to, messages: marked }),
    });
    return await classifyLineResponse(response);
  } catch (error) {
    return { result: 'unknown', reason: error instanceof Error ? error.message : 'network error' };
  }
}

// ---- 送った記録（D1 の line_notices） ----

/** skipped: 送らない／pending: 送る前／sending: 送っている（分からない）／sent: 送った／failed: 送れなかった */
export type NoticeStatus = 'skipped' | 'pending' | 'sending' | 'sent' | 'failed';

/** もう一度送ってよい状態（送っている途中は、retry key の効く間だけ送り直してよい） */
export const RESENDABLE: NoticeStatus[] = ['skipped', 'pending', 'failed', 'sending'];

/** X-Line-Retry-Key が効く時間（LINE は 24 時間。少し余裕をみる） */
export const RETRY_KEY_HOURS = 23;

export interface NoticeRow {
  id: number;
  record_id: string;
  title: string;
  importance: string;
  status: NoticeStatus;
  retry_key: string;
  recipients: number | null;
  error: string | null;
  /** LINE に載せる画像の名前（JSON の配列。段階 2） */
  image_ids: string;
  posted_by_name: string;
  created_at: string;
  attempted_at: string | null;
  sent_at: string | null;
  sent_by_name: string | null;
}

export interface NoticeView {
  id: number;
  recordId: string;
  title: string;
  importance: string;
  status: NoticeStatus;
  recipients: number | null;
  error: string | null;
  /** LINE に載せる画像の枚数 */
  imageCount: number;
  postedBy: string;
  createdAt: string;
  sentAt: string | null;
  sentBy: string | null;
}

export function toNoticeView(row: NoticeRow): NoticeView {
  return {
    id: row.id,
    recordId: row.record_id,
    title: row.title,
    importance: row.importance,
    status: row.status,
    recipients: row.recipients,
    error: row.error,
    imageCount: parseImageIds(row.image_ids).length,
    postedBy: row.posted_by_name,
    createdAt: row.created_at,
    sentAt: row.sent_at,
    sentBy: row.sent_by_name,
  };
}

/** D1 の datetime('now')（UTC の 'YYYY-MM-DD HH:MM:SS'）から、何時間たったか */
export function hoursSince(sqlTime: string | null, now: Date): number {
  if (!sqlTime) return Infinity;
  const at = Date.parse(`${sqlTime.replace(' ', 'T')}Z`);
  return Number.isNaN(at) ? Infinity : (now.getTime() - at) / (60 * 60 * 1000);
}
