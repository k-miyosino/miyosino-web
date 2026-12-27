import { useCallback, useEffect, useRef, useState } from 'react';
import {
  KohoNotConfiguredError,
  KohoRequestError,
  uploadKohoFile,
} from '@/repositories/koho/kohoRepository';

export type LoadState = 'loading' | 'ready' | 'notConfigured' | 'failed';

/** 登録画面のデータを読む。登録したあとは load で読み直す */
export function useRegisterData<T>(fetcher: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const load = useCallback(async () => {
    try {
      setData(await fetcher());
      setState('ready');
    } catch (error) {
      setState(
        error instanceof KohoNotConfiguredError ? 'notConfigured' : 'failed'
      );
    }
  }, [fetcher]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 結果が届いてから state を変える
    load();
  }, [load]);
  return { data, state, load };
}

export type Upload = (file: File) => Promise<string>;

/**
 * ファイルを送ってから登録する流れ。送っている間は progress に進みぐあいが入る。
 * 登録を断られて押し直したときに、大きな音声を送り直さないよう、送ったファイルは覚えておく（kintone には 3 日残る）
 */
export function useSubmit(app: 'circulars' | 'minutes') {
  const [errors, setErrors] = useState<string[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const sent = useRef(new WeakMap<File, string>());
  const saving = progress !== null;

  // 送っている途中でページを閉じようとしたら、ブラウザに確かめてもらう
  useEffect(() => {
    if (!saving) return;
    const confirmLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', confirmLeave);
    return () => window.removeEventListener('beforeunload', confirmLeave);
  }, [saving]);

  const upload: Upload = async (file) => {
    const known = sent.current.get(file);
    if (known) return known;
    const show = (ratio: number) =>
      setProgress(
        `「${file.name}」を送っています... ${Math.floor(ratio * 100)}%`
      );
    show(0);
    const fileKey = await uploadKohoFile(app, file, show);
    sent.current.set(file, fileKey);
    return fileKey;
  };

  /** 登録できたら true */
  const submit = async (
    found: string[],
    register: (upload: Upload) => Promise<void>
  ): Promise<boolean> => {
    setErrors(found);
    if (found.length > 0) return false;
    setProgress('登録しています...');
    try {
      await register(async (file) => {
        const fileKey = await upload(file);
        setProgress('登録しています...');
        return fileKey;
      });
      return true;
    } catch (error) {
      setErrors(
        error instanceof KohoRequestError
          ? error.messages
          : ['登録できませんでした。時間をおいて、もう一度押してください']
      );
      return false;
    } finally {
      setProgress(null);
    }
  };

  return { errors, progress, saving, submit };
}
