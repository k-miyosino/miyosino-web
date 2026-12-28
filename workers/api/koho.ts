/**
 * Cloudflare Workers - 広報ページ（/member/koho）の API
 *
 * 操作ごとに、使える役割（JWT の koho・clerk）の人にだけ答える。対応表は src/shared/permissions/opsOperations.ts。
 * お知らせと、組合員向けの kintone のリンクは事務員と広報委員、「言葉で頼む」と microCMS は広報委員だけ。
 * 設計と設定の手順は KOHO.md。
 *
 * エンドポイント（すべて Authorization: Bearer <JWT> が必要）:
 * - /koho/circulars・/koho/minutes  回覧板・配布資料と会議情報の登録（_koho-circulars.ts・_koho-minutes.ts）
 * - GET  /koho/links     リンク集（kintone のアプリ・microCMS。使える操作のものだけ）
 * - GET  /koho/requests  「言葉で頼む」の依頼と状態、今月の件数（段階 2）
 * - POST /koho/requests  依頼する（月の上限まで。D1 に記録し、GitHub の repository_dispatch で Action に渡す）
 * - GET  /koho/import-log 配布資料・会議情報の自動登録の結果（事務員・システム管理。_koho-import-log.ts）
 * - /koho/events…  予定の登録・編集・削除（イベントアプリ 49。_koho-events.ts）
 * - /koho/announcements…・/koho/line/test  お知らせを出す（kintone に登録し、LINE でも知らせる。LINE.md。_koho-announcements.ts）
 *
 * ログインなしで答えるのは、LINE が画像を読みに来る GET /line/images/:id.jpg だけ（LINE.md 7 章）
 *
 * リンク集は kintone・microCMS には問い合わせない（リンクを作って返すだけ）。
 * D1: KOHO_DB（miyosino-koho）。GitHub: KOHO_GITHUB_TOKEN（このリポジトリだけの fine-grained トークン）
 * 予定: KINTONE_EVENTS_WRITE_TOKEN（アプリ 49 の閲覧・追加・編集・削除）
 * 回覧板・配布資料: KINTONE_CIRCULARS_WRITE_TOKEN（アプリ 54 の閲覧・追加）
 * 会議情報: KINTONE_MINUTES_WRITE_TOKEN（アプリ 48 の閲覧・追加・編集）と、KINTONE_EVENTS_WRITE_TOKEN
 * お知らせ: KINTONE_ANNOUNCEMENTS_WRITE_TOKEN（アプリ 53 の閲覧・追加）、LINE_CHANNEL_ACCESS_TOKEN、LINE_TEST_USER_IDS
 * サイト設定: KINTONE_APP_ID_SITE_SETTINGS と KINTONE_SITE_SETTINGS_TOKEN（閲覧だけ）。LINE の機能を使うかを読む（SITE-SETTINGS.md）
 */

import { corsHeaders, jsonResponse } from './_cors';
import { JWTPayload, verifyJWT } from './_jwt';
import {
  GitHubPull,
  KOHO_PAGES,
  KohoRequestRow,
  dispatchPayload,
  isFinal,
  jstMonth,
  monthlyLimit,
  parseKohoRequest,
  requestBranch,
  statusFromPull,
  toView,
} from './_koho-requests';
import {
  KohoCatalogEnv,
  buildKintoneApps,
  buildMicrocms,
} from './_koho-catalog';
import {
  AnnouncementsConfig,
  handleCreate,
  handleLineImage,
  handleList,
  handlePreview,
  handleSendLine,
  handleTestSend,
} from './_koho-announcements';
import { handleEvents } from './_koho-events';
import { handleCirculars } from './_koho-circulars';
import { handleMinutes } from './_koho-minutes';
import { handleImportLog } from './_koho-import-log';
import { SiteSettingsSource } from './_site-settings';
import {
  OperationId,
  canOperate,
} from '../../src/shared/permissions/opsOperations';

interface Env extends KohoCatalogEnv {
  JWT_SECRET: string;
  /** 「言葉で頼む」の依頼の記録（段階 2。なければ依頼の機能だけ使えない） */
  KOHO_DB?: D1Database;
  /** repository_dispatch を送り、PR の状態を読むトークン */
  KOHO_GITHUB_TOKEN?: string;
  /** 'owner/repo'（wrangler.koho.toml の vars） */
  KOHO_GITHUB_REPO?: string;
  /** 月の上限件数（wrangler.koho.toml の vars。既定 20） */
  KOHO_MONTHLY_LIMIT?: string;
  /** お知らせアプリ（53）の API トークン（閲覧・追加。なければ「お知らせを出す」が使えない） */
  KINTONE_ANNOUNCEMENTS_WRITE_TOKEN?: string;
  /** イベントアプリ（49）の API トークン（閲覧・追加・編集・削除。なければ予定のカレンダーが使えない） */
  KINTONE_EVENTS_WRITE_TOKEN?: string;
  /** 配布資料アプリ（54）の API トークン（閲覧・追加。なければ画面から登録できない） */
  KINTONE_CIRCULARS_WRITE_TOKEN?: string;
  /** 会議情報アプリ（48）の API トークン（閲覧・追加・編集。なければ画面から登録できない） */
  KINTONE_MINUTES_WRITE_TOKEN?: string;
  /** 「配布資料 自動登録の記録」（152）の API トークン（閲覧だけ。なければ結果を出せないだけ） */
  KINTONE_IMPORT_LOG_TOKEN?: string;
  /** LINE のチャネルアクセストークン（どのアカウントから送るかは、これだけで決まる。LINE.md 5-6） */
  LINE_CHANNEL_ACCESS_TOKEN?: string;
  /** テスト送信の宛先（運営の LINE のユーザー ID。カンマ区切り） */
  LINE_TEST_USER_IDS?: string;
  /** LINE のリンクに使うホームページの URL（wrangler.koho.toml の vars） */
  LINE_SITE_URL?: string;
  /** LINE に載せる画像の置き場所（KV miyosino-line-images。段階 2） */
  LINE_IMAGES?: KVNamespace;
  /** 「サイト設定」アプリの ID（なければ、設定はすべて安全な側（LINE は OFF）になる） */
  KINTONE_APP_ID_SITE_SETTINGS?: string;
  /** 「サイト設定」アプリの API トークン（閲覧だけ） */
  KINTONE_SITE_SETTINGS_TOKEN?: string;
}

function siteSettingsSource(env: Env): SiteSettingsSource | null {
  if (!env.KINTONE_APP_ID_SITE_SETTINGS || !env.KINTONE_SITE_SETTINGS_TOKEN) return null;
  return {
    kintoneDomain: env.KINTONE_DOMAIN,
    kintoneToken: env.KINTONE_SITE_SETTINGS_TOKEN,
    appId: env.KINTONE_APP_ID_SITE_SETTINGS,
  };
}

function announcementsConfig(env: Env, request: Request): AnnouncementsConfig | null {
  if (!env.KOHO_DB || !env.KINTONE_ANNOUNCEMENTS_WRITE_TOKEN || !env.LINE_SITE_URL?.startsWith('https://')) {
    return null;
  }
  return {
    db: env.KOHO_DB,
    kintoneDomain: env.KINTONE_DOMAIN,
    kintoneToken: env.KINTONE_ANNOUNCEMENTS_WRITE_TOKEN,
    lineToken: env.LINE_CHANNEL_ACCESS_TOKEN || undefined,
    lineTestUserIds: env.LINE_TEST_USER_IDS,
    siteUrl: env.LINE_SITE_URL,
    images: env.LINE_IMAGES,
    workerOrigin: new URL(request.url).origin,
    siteSettings: siteSettingsSource(env),
  };
}

/** お知らせを出す（LINE.md）。扱わないパスなら null */
function routeAnnouncements(
  request: Request,
  path: string,
  env: Env,
  auth: JWTPayload,
  origin?: string
): Promise<Response> | null {
  const sendLine = /^\/koho\/announcements\/(\d+)\/line$/.exec(path);
  const known =
    path === '/koho/announcements' ||
    path === '/koho/announcements/preview' ||
    path === '/koho/line/test' ||
    sendLine !== null;
  if (!known) return null;
  const config = announcementsConfig(env, request);
  if (!config) {
    console.error('[Koho] KOHO_DB, KINTONE_ANNOUNCEMENTS_WRITE_TOKEN or LINE_SITE_URL is not set');
    return Promise.resolve(jsonResponse({ error: 'not_configured' }, 503, origin));
  }
  if (request.method === 'GET' && path === '/koho/announcements') return handleList(config, origin);
  if (request.method !== 'POST') return Promise.resolve(jsonResponse({ error: 'Method not allowed' }, 405, origin));
  if (path === '/koho/announcements') return handleCreate(request, config, auth, origin);
  if (path === '/koho/announcements/preview') return handlePreview(request, config, origin);
  if (path === '/koho/line/test') return handleTestSend(request, config, origin);
  return handleSendLine(config, Number(sendLine?.[1]), auth, origin);
}

// プリフライトで許すもの（PUT・DELETE は予定を直す・消すため）
const METHODS = 'GET, POST, PUT, DELETE, OPTIONS';
const REPO_PATTERN = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
// 一度に状態を問い合わせる依頼の数（GitHub API の回数を抑える）
const MAX_STATUS_LOOKUPS = 10;

interface RequestsConfig {
  db: D1Database;
  token: string;
  repo: string;
}

function requestsConfig(env: Env): RequestsConfig | null {
  const repo = env.KOHO_GITHUB_REPO ?? '';
  if (!env.KOHO_DB || !env.KOHO_GITHUB_TOKEN || !REPO_PATTERN.test(repo)) return null;
  return { db: env.KOHO_DB, token: env.KOHO_GITHUB_TOKEN, repo };
}

function github(config: RequestsConfig, path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`https://api.github.com/repos/${config.repo}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${config.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'miyosino-koho',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
}

async function countThisMonth(db: D1Database, month: string): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM koho_requests WHERE month = ? AND status != 'failed'")
    .bind(month)
    .first<{ n: number }>();
  return Number(row?.n ?? 0);
}

/** PR ができたか・マージされたかを GitHub に問い合わせ、変わっていれば記録を直す */
async function refreshStatuses(config: RequestsConfig, rows: KohoRequestRow[]): Promise<void> {
  const owner = config.repo.split('/')[0];
  const targets = rows.filter((r) => !isFinal(r.status)).slice(0, MAX_STATUS_LOOKUPS);
  await Promise.all(
    targets.map(async (row) => {
      const head = encodeURIComponent(`${owner}:${requestBranch(row.id)}`);
      const response = await github(config, `/pulls?state=all&head=${head}`);
      if (!response.ok) {
        console.error('[Koho] Failed to read pull requests:', response.status);
        return;
      }
      const pulls = (await response.json()) as GitHubPull[];
      const pull = Array.isArray(pulls) ? pulls[0] : undefined;
      const status = statusFromPull(pull);
      if (status === row.status && (pull?.html_url ?? null) === row.pr_url) return;
      row.status = status;
      row.pr_number = pull?.number ?? null;
      row.pr_url = pull?.html_url ?? null;
      await config.db
        .prepare('UPDATE koho_requests SET status = ?, pr_number = ?, pr_url = ? WHERE id = ?')
        .bind(row.status, row.pr_number, row.pr_url, row.id)
        .run();
    })
  );
}

async function handleListRequests(config: RequestsConfig, env: Env, origin?: string): Promise<Response> {
  const now = new Date();
  const month = jstMonth(now);
  const { results } = await config.db
    .prepare(
      'SELECT id, month, page, body, requested_by_name, created_at, status, pr_number, pr_url FROM koho_requests ORDER BY id DESC LIMIT 30'
    )
    .all<KohoRequestRow>();
  const rows = results ?? [];
  await refreshStatuses(config, rows);
  return jsonResponse(
    {
      month,
      used: await countThisMonth(config.db, month),
      limit: monthlyLimit(env.KOHO_MONTHLY_LIMIT),
      pages: KOHO_PAGES.map(({ key, name }) => ({ key, name })),
      requests: rows.map((r) => toView(r, now)),
    },
    200,
    origin
  );
}

async function handleCreateRequest(
  request: Request,
  config: RequestsConfig,
  env: Env,
  payload: JWTPayload,
  origin?: string
): Promise<Response> {
  const parsed = parseKohoRequest(await request.json().catch(() => null));
  if (!parsed.ok) return jsonResponse({ error: 'invalid', messages: parsed.errors }, 400, origin);

  const month = jstMonth(new Date());
  const limit = monthlyLimit(env.KOHO_MONTHLY_LIMIT);
  if ((await countThisMonth(config.db, month)) >= limit) {
    return jsonResponse(
      { error: 'limit', messages: [`今月の依頼は ${limit} 件までです。来月になったら、また頼めます`] },
      429,
      origin
    );
  }

  const inserted = await config.db
    .prepare(
      'INSERT INTO koho_requests (month, page, body, requested_by, requested_by_name) VALUES (?, ?, ?, ?, ?) RETURNING id'
    )
    .bind(month, parsed.value.page, parsed.value.body, payload.sub, payload.name)
    .first<{ id: number }>();
  const id = Number(inserted?.id);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ error: 'Internal server error' }, 500, origin);
  }

  const dispatched = await github(config, '/dispatches', {
    method: 'POST',
    body: JSON.stringify(dispatchPayload(id, parsed.value)),
  });
  if (!dispatched.ok) {
    // 依頼の本文は個人情報を含みうるのでログに出さない。GitHub の返事（エラーの説明）だけを出す
    const reason = (await dispatched.text().catch(() => '')).slice(0, 300);
    console.error('[Koho] repository_dispatch failed:', dispatched.status, reason);
    await config.db.prepare("UPDATE koho_requests SET status = 'failed' WHERE id = ?").bind(id).run();
    return jsonResponse(
      { error: 'dispatch_failed', messages: ['依頼を受け付けられませんでした。時間をおいて、もう一度送ってください'] },
      502,
      origin
    );
  }
  return jsonResponse({ id }, 201, origin);
}

// 利用者を識別できなかったときの sub（auth.ts と同じ）
const UNIDENTIFIED_USER_ID = 'kintone-user';

/** この Worker が答える操作（対応表のうち、台帳・システム管理などほかの Worker のものは入れない） */
const KOHO_OPERATIONS: readonly OperationId[] = [
  'announcements',
  'events',
  'circulars',
  'minutes',
  'greenwellness',
  'applications',
  'siteContent',
  'siteRequests',
  'importLog',
];

/** この Worker の操作をどれか使える人の JWT か確かめる（操作ごとの判定は fetch の中）。だめなら返す Response */
async function authenticate(
  request: Request,
  env: Env,
  origin?: string
): Promise<JWTPayload | Response> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Unauthorized' }, 401, origin);
  }
  const payload = await verifyJWT(authHeader.substring(7), env.JWT_SECRET);
  if (!payload) {
    return jsonResponse({ error: 'Invalid token' }, 401, origin);
  }
  if (!KOHO_OPERATIONS.some((operation) => canOperate(payload, operation)) || payload.sub === UNIDENTIFIED_USER_ID) {
    return jsonResponse({ error: 'forbidden' }, 403, origin);
  }
  return payload;
}

/** パスがどの操作か。リンク集（中身を操作ごとに選んで返す）と知らないパスは null */
function operationForPath(path: string): OperationId | null {
  if (path === '/koho/requests' || path.startsWith('/koho/requests/')) return 'siteRequests';
  if (path === '/koho/announcements' || path.startsWith('/koho/announcements/') || path.startsWith('/koho/line/')) {
    return 'announcements';
  }
  if (path === '/koho/import-log') return 'importLog';
  if (path === '/koho/events' || path.startsWith('/koho/events/')) return 'events';
  if (path === '/koho/circulars' || path.startsWith('/koho/circulars/')) return 'circulars';
  if (path === '/koho/minutes' || path.startsWith('/koho/minutes/')) return 'minutes';
  return null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname.replace(/\/$/, '');
    const origin = request.headers.get('Origin') || undefined;

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders(origin, METHODS) });
    }
    // LINE が画像を読みに来る（ログインなし）。チェックした画像しか置いていない
    if (path === '/line' || path.startsWith('/line/')) {
      return handleLineImage(request, env.LINE_IMAGES, path);
    }
    if (!env.JWT_SECRET || !env.KINTONE_DOMAIN) {
      console.error('[Koho] Required environment variables are not set');
      return jsonResponse({ error: 'Server configuration error' }, 500, origin);
    }

    const auth = await authenticate(request, env, origin);
    if (auth instanceof Response) {
      return auth;
    }

    const can = (operation: OperationId) => canOperate(auth, operation);
    const operation = operationForPath(path);
    if (operation && !can(operation)) {
      return jsonResponse({ error: 'forbidden' }, 403, origin);
    }

    if (request.method === 'GET' && path === '/koho/links') {
      return jsonResponse(
        {
          me: { code: auth.sub, name: auth.name },
          kintone: buildKintoneApps(env, can),
          ...(can('siteContent') ? { microcms: buildMicrocms(env) } : {}),
        },
        200,
        origin
      );
    }
    if (request.method === 'GET' && path === '/koho/import-log') {
      return handleImportLog(env.KINTONE_DOMAIN, env.KINTONE_IMPORT_LOG_TOKEN, origin);
    }
    if (operation === 'events') {
      const config = env.KINTONE_EVENTS_WRITE_TOKEN
        ? { kintoneDomain: env.KINTONE_DOMAIN, kintoneToken: env.KINTONE_EVENTS_WRITE_TOKEN }
        : null;
      return handleEvents(request, path, config, auth, origin);
    }
    if (operation === 'circulars') {
      const config = env.KINTONE_CIRCULARS_WRITE_TOKEN
        ? { kintoneDomain: env.KINTONE_DOMAIN, kintoneToken: env.KINTONE_CIRCULARS_WRITE_TOKEN }
        : null;
      return handleCirculars(request, path, config, auth, origin);
    }
    if (operation === 'minutes') {
      const config =
        env.KINTONE_MINUTES_WRITE_TOKEN && env.KINTONE_EVENTS_WRITE_TOKEN
          ? {
              kintoneDomain: env.KINTONE_DOMAIN,
              kintoneToken: `${env.KINTONE_MINUTES_WRITE_TOKEN},${env.KINTONE_EVENTS_WRITE_TOKEN}`,
            }
          : null;
      return handleMinutes(request, path, config, auth, origin);
    }
    if (path === '/koho/requests' && (request.method === 'GET' || request.method === 'POST')) {
      const config = requestsConfig(env);
      if (!config) {
        console.error('[Koho] KOHO_DB, KOHO_GITHUB_TOKEN or KOHO_GITHUB_REPO is not set');
        return jsonResponse({ error: 'not_configured' }, 503, origin);
      }
      return request.method === 'GET'
        ? handleListRequests(config, env, origin)
        : handleCreateRequest(request, config, env, auth, origin);
    }
    const announcements = routeAnnouncements(request, path, env, auth, origin);
    if (announcements) return announcements;
    return jsonResponse({ error: 'Not found' }, 404, origin);
  },
};
