import { useEffect, useState } from 'react';
import {
  KohoNotConfiguredError,
  fetchImportLog,
} from '@/repositories/koho/kohoRepository';
import { KohoImportLog } from '@/types/koho';
import { PublishRow } from './publishStatus';

/** 読み込んだもの。data も message もなければ、読み込み中 */
export interface Loaded<T> {
  data: T | null;
  message: string | null;
}

const LOADING = { data: null, message: null };

/** 発信の状況を種類ごとに読む。1 つ読めなくても、ほかは出す。load は毎回同じ関数を渡す */
export function usePublishRows(
  load: () => Promise<PublishRow[]>
): Loaded<PublishRow[]> {
  const [state, setState] = useState<Loaded<PublishRow[]>>(LOADING);
  useEffect(() => {
    let cancelled = false;
    load()
      .then((data) => {
        if (!cancelled) setState({ data, message: null });
      })
      .catch(() => {
        if (!cancelled)
          setState({ data: null, message: '読み込めませんでした' });
      });
    return () => {
      cancelled = true;
    };
  }, [load]);
  return state;
}

/** 自動登録の記録を読む。見られない役割（enabled が false）なら、問い合わせない */
export function useImportLog(enabled: boolean): Loaded<KohoImportLog> {
  const [state, setState] = useState<Loaded<KohoImportLog>>(LOADING);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetchImportLog()
      .then((data) => {
        if (!cancelled) setState({ data, message: null });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setState({
          data: null,
          message:
            e instanceof KohoNotConfiguredError
              ? '結果を表示する準備がまだできていません（システム管理者が kintone の API トークンを設定すると出ます）'
              : '読み込めませんでした。時間をおいて、もう一度開いてください。',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return state;
}
