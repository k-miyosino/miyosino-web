/**
 * 広報ページの「言葉で頼む」（KOHO.md 5 章）: 依頼の確かめ方・月の上限・GitHub への受け渡し・PR の状態。
 *
 * 依頼は D1（miyosino-koho の koho_requests）に記録し、GitHub の repository_dispatch で
 * .github/workflows/koho-edit.yml に渡す。Action の Claude がソースを直し、ブランチ koho/request-<依頼番号> から
 * develop 向けの PR を作る。マージは必ずシステム管理者が行う。
 */

/** 直してよいページ（Action に渡す。直してよいファイルの範囲は koho-edit.yml が別に確かめる） */
export const KOHO_PAGES = [
  { key: 'home', name: 'トップ', path: '/' },
  { key: 'features', name: '特徴', path: '/features' },
  { key: 'community', name: 'コミュニティ', path: '/community' },
  { key: 'facilities', name: '共有施設・サービス', path: '/facilities' },
  { key: 'surrounding', name: '周辺施設', path: '/surrounding' },
  { key: 'access', name: 'アクセス', path: '/access' },
  { key: 'contact', name: 'お問い合わせ', path: '/contact' },
  { key: 'common', name: 'すべてのページに出る部分（ヘッダー・フッターなど）', path: '/' },
] as const;

export type KohoPageKey = (typeof KOHO_PAGES)[number]['key'];

export const DEFAULT_MONTHLY_LIMIT = 20;
export const MIN_BODY = 10;
export const MAX_BODY = 1000;

export interface KohoRequestInput {
  page: KohoPageKey;
  body: string;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: string[] };

/** 画面から届いた依頼を確かめる。エラーは画面にそのまま出せる日本語で返す */
export function parseKohoRequest(body: unknown): Parsed<KohoRequestInput> {
  if (typeof body !== 'object' || body === null) {
    return { ok: false, errors: ['入力の形が正しくありません'] };
  }
  const data = body as Record<string, unknown>;
  const errors: string[] = [];
  const page = typeof data.page === 'string' ? data.page : '';
  if (!KOHO_PAGES.some((p) => p.key === page)) errors.push('直すページを選んでください');
  const text = typeof data.body === 'string' ? data.body.trim() : '';
  if (text.length < MIN_BODY) {
    errors.push(`どこを、どう直すかを ${MIN_BODY} 文字以上で書いてください`);
  } else if (text.length > MAX_BODY) {
    errors.push(`依頼は ${MAX_BODY} 文字までです。いくつかに分けて頼んでください`);
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: { page: page as KohoPageKey, body: text } };
}

/** 日本時間の月（'YYYY-MM'） */
export function jstMonth(now: Date): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 7);
}

/** 月の上限（環境変数 KOHO_MONTHLY_LIMIT。正しくなければ既定の 20） */
export function monthlyLimit(value: string | undefined): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_MONTHLY_LIMIT;
}

/** 依頼から作るブランチ（koho-edit.yml と同じ） */
export function requestBranch(id: number): string {
  return `koho/request-${id}`;
}

/** repository_dispatch で Action に渡す中身 */
export function dispatchPayload(id: number, input: KohoRequestInput) {
  const page = KOHO_PAGES.find((p) => p.key === input.page);
  return {
    event_type: 'koho-edit',
    client_payload: {
      id: String(id),
      page: page?.name ?? input.page,
      page_path: page?.path ?? '/',
      body: input.body,
    },
  };
}

/** D1 の行 */
export interface KohoRequestRow {
  id: number;
  month: string;
  page: string;
  body: string;
  requested_by_name: string;
  created_at: string;
  status: string;
  pr_number: number | null;
  pr_url: string | null;
}

/** GitHub の PR（使う項目だけ） */
export interface GitHubPull {
  number: number;
  html_url: string;
  state: string;
  merged_at: string | null;
}

/** PR の状態から依頼の状態を決める（PR がなければ受付のまま） */
export function statusFromPull(pull: GitHubPull | undefined): 'received' | 'pr_open' | 'merged' | 'closed' {
  if (!pull) return 'received';
  if (pull.merged_at) return 'merged';
  return pull.state === 'closed' ? 'closed' : 'pr_open';
}

/** もう変わらない状態（GitHub に問い合わせ直さない） */
export function isFinal(status: string): boolean {
  return status === 'merged' || status === 'closed' || status === 'failed';
}

/** 受付から PR ができるまでの目安（これを過ぎても PR がなければ、画面で管理者に確かめてもらうよう出す） */
export const PR_EXPECTED_MINUTES = 60;

export interface KohoRequestView {
  id: number;
  page: string;
  body: string;
  requestedBy: string;
  createdAt: string;
  status: string;
  prUrl: string | null;
  /** 受付から時間がたっても PR ができていない */
  stalled: boolean;
}

export function toView(row: KohoRequestRow, now: Date): KohoRequestView {
  const page = KOHO_PAGES.find((p) => p.key === row.page);
  const created = Date.parse(`${row.created_at.replace(' ', 'T')}Z`);
  const stalled =
    row.status === 'received' && !Number.isNaN(created) && now.getTime() - created > PR_EXPECTED_MINUTES * 60 * 1000;
  return {
    id: row.id,
    page: page?.name ?? row.page,
    body: row.body,
    requestedBy: row.requested_by_name,
    createdAt: row.created_at,
    status: row.status,
    prUrl: row.pr_url,
    stalled,
  };
}
