/**
 * 認証関連のユーティリティ関数
 *
 * Kintone OAuth 2.0認証を使用した認証状態の管理
 * localStorage方式（クロスドメインCookie問題の回避）
 */

import { clearChatSession } from './chatSession';

const AUTH_API_ENDPOINT =
  process.env.NEXT_PUBLIC_AUTH_API_URL ||
  'https://miyosino-auth.anorimura-miyosino.workers.dev';

const TOKEN_KEY = 'auth_token';
const REFRESH_TOKEN_KEY = 'auth_refresh_token';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface AuthStatus {
  authenticated: boolean;
  user?: AuthUser;
}

interface DecodedJwtPayload {
  exp?: number;
  sub?: string;
  name?: string;
  admin?: boolean;
  clerk?: boolean;
  koho?: boolean;
}

/**
 * JWTペイロードをクライアント側でデコード（署名検証なし）
 * 有効期限チェックやペイロード参照のみに使用する
 */
function decodeJwtPayload(token: string): DecodedJwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    // ペイロードは UTF-8（表示名に日本語が入る）なので、バイト列として復号する
    const bytes = Uint8Array.from(
      atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')),
      (c) => c.charCodeAt(0)
    );
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    return payload as DecodedJwtPayload;
  } catch {
    return null;
  }
}

/**
 * トークンが期限切れかどうかを確認（クライアント側、署名検証なし）
 * サーバー検証の代わりには使えないが、無駄なAPI呼び出しを減らすために使用
 */
function isTokenExpired(token: string): boolean {
  const payload = decodeJwtPayload(token);
  if (!payload?.exp) return true;
  // 30秒のバッファを持たせる
  return payload.exp < Math.floor(Date.now() / 1000) + 30;
}

/**
 * 運用ダッシュボードの管理者として発行されたトークンか（画面の側だけで確かめる。署名は確かめない）。
 * リンクを出すかどうかを決めるだけに使う。実際に見せるかどうかは ops Worker が確かめる
 */
export function isOpsAdmin(): boolean {
  const token = getToken();
  if (!token || isTokenExpired(token)) return false;
  return decodeJwtPayload(token)?.admin === true;
}

/**
 * 事務員専用ページの事務員として発行されたトークンか（画面の側だけで確かめる。署名は確かめない）。
 * リンクや事務員専用ページを出すかどうかを決めるだけに使う。実際にデータを返すかどうかは office Worker が確かめる
 */
export function isOfficeClerk(): boolean {
  const token = getToken();
  if (!token || isTokenExpired(token)) return false;
  return decodeJwtPayload(token)?.clerk === true;
}

/**
 * 広報ページの広報委員として発行されたトークンか（画面の側だけで確かめる。署名は確かめない）。
 * リンクや広報ページを出すかどうかを決めるだけに使う。実際にデータを返すかどうかは koho Worker が確かめる
 */
export function isKohoMember(): boolean {
  const token = getToken();
  if (!token || isTokenExpired(token)) return false;
  return decodeJwtPayload(token)?.koho === true;
}

/**
 * ログイン中の人の表示名（JWT の name。画面の側だけで読む。署名は確かめない）。
 * 組合運用ページの上のバーに出すだけに使う。期限切れ・トークンなしは null
 */
export function getTokenUserName(): string | null {
  const token = getToken();
  if (!token || isTokenExpired(token)) return null;
  const name = decodeJwtPayload(token)?.name;
  return typeof name === 'string' && name !== '' ? name : null;
}

/** ログインの状態が変わったときに window に送るイベントの名前（チャット欄が表示を切り替えるのに使う） */
export const AUTH_CHANGE_EVENT = 'miyosino-auth-change';

function notifyAuthChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }
}

/**
 * 期限の切れていないログインのトークンがあるか（画面の側だけで確かめる。署名は確かめない）。
 * 公開ページでチャット欄を出すかどうかを決めるのに使う。ログイン画面へは飛ばさない
 */
export function hasValidToken(): boolean {
  const token = getToken();
  return token !== null && !isTokenExpired(token);
}

/**
 * URLからトークンを取得してlocalStorageに保存
 * 認証後のリダイレクト時に呼び出される
 * @returns トークンが保存された場合true、そうでない場合false
 */
export function handleAuthCallback(): boolean {
  if (typeof window === 'undefined') return false;

  try {
    // 認証Workerはトークンをフラグメント（#以降）で渡す
    // 旧バージョンのWorkerはクエリ（?以降）で渡していたため、両方に対応する
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const queryParams = new URLSearchParams(window.location.search);
    const token = hashParams.get('token') || queryParams.get('token');
    const refreshToken =
      hashParams.get('refresh_token') || queryParams.get('refresh_token');

    if (token) {
      // トークンをlocalStorageに保存
      localStorage.setItem(TOKEN_KEY, token);

      // リフレッシュトークンが含まれていれば保存
      if (refreshToken) {
        localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
      }

      // URLからトークンを削除（セキュリティ対策: ブラウザ履歴に残さない）
      hashParams.delete('token');
      hashParams.delete('refresh_token');
      queryParams.delete('token');
      queryParams.delete('refresh_token');
      const newUrl =
        window.location.pathname +
        (queryParams.toString() ? '?' + queryParams.toString() : '') +
        (hashParams.toString() ? '#' + hashParams.toString() : '');
      window.history.replaceState({}, '', newUrl);

      notifyAuthChange();
      return true;
    }
    return false;
  } catch (error) {
    console.error('[Auth] handleAuthCallback error:', error);
    return false;
  }
}

/**
 * localStorageからJWTトークンを取得
 */
export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

/**
 * localStorageからリフレッシュトークンを取得
 */
export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

/**
 * Kintoneのリフレッシュトークンを使用してJWTをサイレント更新
 * ユーザーに認可画面を再表示することなくセッションを延長する
 * @returns 更新成功の場合true
 */
export async function silentRefresh(): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    console.log('[Auth] No refresh token available for silent refresh');
    return false;
  }

  try {
    console.log('[Auth] Attempting silent refresh...');
    const response = await fetch(
      `${AUTH_API_ENDPOINT}/refresh?refresh_token=${encodeURIComponent(refreshToken)}`
    );

    if (!response.ok) {
      console.log('[Auth] Silent refresh failed:', response.status);
      // リフレッシュトークンが無効ならクリア
      if (response.status === 401) {
        localStorage.removeItem(REFRESH_TOKEN_KEY);
      }
      return false;
    }

    const data = (await response.json()) as {
      token: string;
      refresh_token?: string;
    };

    if (!data.token) {
      console.error('[Auth] Silent refresh: no token in response');
      return false;
    }

    localStorage.setItem(TOKEN_KEY, data.token);
    if (data.refresh_token) {
      localStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
    }

    console.log('[Auth] Silent refresh successful');
    notifyAuthChange();
    return true;
  } catch (error) {
    console.error('[Auth] Silent refresh error:', error);
    return false;
  }
}

/**
 * 認証状態を確認
 * 1. localStorageのJWTをチェック
 * 2. 期限切れならリフレッシュトークンでサイレント更新を試みる
 * 3. サーバー側でJWTを検証
 */
export async function checkAuthStatus(): Promise<AuthStatus> {
  try {
    let token = getToken();

    if (!token) {
      // JWTがない場合、リフレッシュトークンでサイレント更新を試みる
      const refreshed = await silentRefresh();
      if (!refreshed) {
        return { authenticated: false };
      }
      token = getToken();
      if (!token) {
        return { authenticated: false };
      }
    }

    // クライアント側で期限チェック（無駄なAPI呼び出しを減らす）
    if (isTokenExpired(token)) {
      localStorage.removeItem(TOKEN_KEY);
      const refreshed = await silentRefresh();
      if (!refreshed) {
        return { authenticated: false };
      }
      token = getToken();
      if (!token) {
        return { authenticated: false };
      }
    }

    // サーバー側でJWT署名と有効性を検証
    const response = await fetch(`${AUTH_API_ENDPOINT}/verify`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      // サーバーエラー（5xx）の場合はトークンを消さずにリトライ可能な状態にする
      if (response.status >= 500) {
        console.warn('[Auth] Server error during verify, keeping token');
        return { authenticated: false };
      }
      localStorage.removeItem(TOKEN_KEY);
      return { authenticated: false };
    }

    const data = (await response.json()) as AuthStatus;
    return data;
  } catch (error) {
    console.error('[Auth] Failed to check auth status:', error);
    // ネットワークエラー時はトークンを削除しない（一時的な障害の可能性）
    return { authenticated: false };
  }
}

/**
 * ログインページへリダイレクト
 */
export function redirectToLogin(redirectUri?: string): void {
  // リダイレクト先は絶対URLである必要がある
  const currentUrl = redirectUri
    ? new URL(redirectUri, window.location.origin).toString()
    : window.location.href;

  const loginUrl = `${AUTH_API_ENDPOINT}/login?redirect_uri=${encodeURIComponent(currentUrl)}`;
  window.location.href = loginUrl;
}

/**
 * ログアウト
 */
export async function logout(): Promise<void> {
  const token = getToken();

  // localStorageからトークンを削除
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  // チャットの会話も消す（共用の端末で次の人に残らないように）
  clearChatSession();
  notifyAuthChange();

  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

  const kintoneLogoutUrl = process.env.NEXT_PUBLIC_KINTONE_LOGOUT_URL;

  if (kintoneLogoutUrl) {
    // URLを直接指定して開く（fetchなし＝クリックと同期＝ポップアップブロック回避）
    const popup = window.open(
      kintoneLogoutUrl,
      'kintone_logout',
      'width=1,height=1,left=-9999,top=-9999'
    );
    // Kintoneのログアウト処理が完了するのを待つ
    await new Promise<void>((resolve) => setTimeout(resolve, 2000));
    // メイン画面がまだ遷移していない状態でclose()を呼ぶ
    try {
      popup?.close();
    } catch {
      // ignore
    }
  }

  // Workers側のlogoutはfire-and-forget
  if (token) {
    fetch(`${AUTH_API_ENDPOINT}/logout`, {
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }

  window.location.href = basePath + '/';
}

/**
 * ログインユーザー情報を取得
 */
export async function getUserInfo(): Promise<AuthUser | null> {
  try {
    const token = getToken();

    if (!token) {
      return null;
    }

    const response = await fetch(`${AUTH_API_ENDPOINT}/user`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      return null;
    }

    const user = (await response.json()) as AuthUser;
    return user;
  } catch (error) {
    console.error('[Auth] Failed to get user info:', error);
    return null;
  }
}
