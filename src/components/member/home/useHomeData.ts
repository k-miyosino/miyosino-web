import { useEffect, useState } from 'react';
import { redirectToLogin } from '@/shared/utils/auth';

/** 読み込んだもの。data も failed もなければ、読み込み中 */
export interface HomeData<T> {
  data: T | null;
  failed: boolean;
}

/**
 * ログインの期限が切れていて、読み込みの途中でトークンを更新したとき、repository はこのエラーを投げる。
 * もう一度読めば、新しいトークンで読める
 */
const REFRESHED = 'AUTH_REFRESH_NEEDED';

const messageOf = (e: unknown) => (e instanceof Error ? e.message : '');

/** ホームのカード 1 つ分を読む。1 つ読めなくても、ほかのカードは出す。load は毎回同じ関数を渡す */
export function useHomeData<T>(load: () => Promise<T>): HomeData<T> {
  const [state, setState] = useState<HomeData<T>>({
    data: null,
    failed: false,
  });

  useEffect(() => {
    let cancelled = false;
    load()
      .catch((e: unknown) => {
        if (messageOf(e) === REFRESHED) return load();
        throw e;
      })
      .then((data) => {
        if (!cancelled) setState({ data, failed: false });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (messageOf(e).includes('認証')) {
          redirectToLogin();
          return;
        }
        setState({ data: null, failed: true });
      });
    return () => {
      cancelled = true;
    };
  }, [load]);

  return state;
}
