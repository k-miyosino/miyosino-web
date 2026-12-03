import { KohoLinks, KohoRequests } from '@/types/koho';
import { getToken } from '@/shared/utils/auth';

const KOHO_API_ENDPOINT =
  process.env.NEXT_PUBLIC_KOHO_API_URL ||
  'https://miyosino-koho.anorimura-miyosino.workers.dev';

/** 広報委員でないとき（koho Worker が 403 を返したとき）に投げる */
export class KohoForbiddenError extends Error {
  constructor() {
    super('このページは広報委員だけが使えます');
    this.name = 'KohoForbiddenError';
  }
}

export async function fetchKohoLinks(): Promise<KohoLinks> {
  const token = getToken();
  if (!token) {
    throw new Error('認証トークンがありません');
  }
  const response = await fetch(`${KOHO_API_ENDPOINT}/koho/links`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (response.status === 403) {
    throw new KohoForbiddenError();
  }
  if (!response.ok) {
    throw new Error(`読み込みに失敗しました（${response.status}）`);
  }
  return (await response.json()) as KohoLinks;
}

/** 「言葉で頼む」が使えないとき（Worker に D1・トークンがまだない） */
export class KohoNotConfiguredError extends Error {
  constructor() {
    super('言葉で頼むしくみは、まだ準備中です');
    this.name = 'KohoNotConfiguredError';
  }
}

/** 依頼を受け付けなかったとき（入力の誤り・月の上限・GitHub に渡せなかった）。messages は画面にそのまま出せる */
export class KohoRequestError extends Error {
  constructor(readonly messages: string[]) {
    super(messages.join(' / '));
    this.name = 'KohoRequestError';
  }
}

async function requestKoho(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const token = getToken();
  if (!token) {
    throw new Error('認証トークンがありません');
  }
  const response = await fetch(`${KOHO_API_ENDPOINT}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
    cache: 'no-store',
  });
  if (response.status === 403) throw new KohoForbiddenError();
  if (response.status === 503) throw new KohoNotConfiguredError();
  return response;
}

export async function fetchKohoRequests(): Promise<KohoRequests> {
  const response = await requestKoho('/koho/requests');
  if (!response.ok) {
    throw new Error(`読み込みに失敗しました（${response.status}）`);
  }
  return (await response.json()) as KohoRequests;
}

export async function createKohoRequest(input: {
  page: string;
  body: string;
}): Promise<{ id: number }> {
  const response = await requestKoho('/koho/requests', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  if ([400, 429, 502].includes(response.status)) {
    const data = (await response.json().catch(() => ({}))) as {
      messages?: unknown;
    };
    const messages = Array.isArray(data.messages)
      ? data.messages.filter((m): m is string => typeof m === 'string')
      : [];
    throw new KohoRequestError(
      messages.length > 0 ? messages : ['依頼を送れませんでした']
    );
  }
  if (!response.ok) {
    throw new Error(`送れませんでした（${response.status}）`);
  }
  return (await response.json()) as { id: number };
}
