'use client';

import { ReactNode, useCallback, useEffect, useState } from 'react';
import {
  KohoNotConfiguredError,
  KohoRequestError,
  createKohoRequest,
  fetchKohoRequests,
} from '@/repositories/koho/kohoRepository';
import { KohoRequests } from '@/types/koho';
import KohoRequestList from './KohoRequestList';

export const MIN_BODY = 10;
export const MAX_BODY = 1000;

/** 送る前の確かめ（画面に出すエラー）。最後は koho Worker の確認が正 */
export function validateRequest(page: string, body: string): string[] {
  const errors: string[] = [];
  if (!page) errors.push('直すページを選んでください');
  const text = body.trim();
  if (text.length < MIN_BODY) {
    errors.push(`どこを、どう直すかを ${MIN_BODY} 文字以上で書いてください`);
  } else if (text.length > MAX_BODY) {
    errors.push(
      `依頼は ${MAX_BODY} 文字までです。いくつかに分けて頼んでください`
    );
  }
  return errors;
}

/**
 * 「言葉で頼む」（広報ページの段階 2。KOHO.md 5 章）。
 * 依頼を書いて送ると、GitHub Actions の Claude がソースを直して PR を作る。マージはシステム管理者が行う
 */
export default function KohoRequestSection() {
  const [data, setData] = useState<KohoRequests | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState('');
  const [body, setBody] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [sentId, setSentId] = useState<number | null>(null);

  const load = useCallback(() => {
    fetchKohoRequests()
      .then((d) => {
        setData(d);
        setLoadError(null);
      })
      .catch((e: unknown) =>
        setLoadError(
          e instanceof KohoNotConfiguredError
            ? 'ページの文章を言葉で頼むしくみは、まだ準備中です。いまはシステム管理者に頼んでください。'
            : '依頼の一覧を読み込めませんでした。時間をおいて、もう一度開いてください。'
        )
      );
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const remaining = data ? Math.max(data.limit - data.used, 0) : 0;
  const pageName = data?.pages.find((p) => p.key === page)?.name ?? '';

  const toConfirm = () => {
    const found = validateRequest(page, body);
    setErrors(found);
    if (found.length === 0) setConfirming(true);
  };

  const send = async () => {
    setSending(true);
    setErrors([]);
    try {
      const result = await createKohoRequest({ page, body: body.trim() });
      setSentId(result.id);
      setConfirming(false);
      setPage('');
      setBody('');
      load();
    } catch (e) {
      setErrors(
        e instanceof KohoRequestError
          ? e.messages
          : ['送れませんでした。時間をおいて、もう一度押してください。']
      );
    } finally {
      setSending(false);
    }
  };

  // 読み込めなかったときと読み込み中は、フォームの代わりにこの一文を出す
  let notice: ReactNode = null;
  if (loadError) {
    notice = (
      <p className="bg-gray-100 rounded-2xl p-6 text-base text-gray-700">
        {loadError}
      </p>
    );
  } else if (!data) {
    notice = <p className="text-lg text-gray-600">読み込み中...</p>;
  }

  return (
    <section className="flex flex-col gap-4" aria-labelledby="koho-request">
      <div className="flex flex-col gap-1">
        <h2 id="koho-request" className="text-2xl font-bold">
          ページの文章を言葉で頼む
        </h2>
        <p className="text-base text-gray-600">
          アクセスの説明や団地の紹介など、ページの文章そのものを直したいときは、ここに書いて頼みます。AI（Claude）が直して、システム管理者が確かめてから公開します。
        </p>
      </div>

      {notice ??
        (data && (
          <>
            <div className="bg-white border border-gray-300 rounded-2xl p-6 flex flex-col gap-5">
              <p className="text-base text-gray-700">
                今月の依頼: {data.used} / {data.limit} 件（あと {remaining} 件）
              </p>
              <ul className="text-base text-amber-900 bg-amber-50 rounded-lg px-4 py-3 list-disc pl-8 flex flex-col gap-1">
                <li>
                  依頼の文章は GitHub
                  には載せませんが、直した結果はホームページでだれでも見られます。個人の名前・電話番号などは書かないでください
                </li>
                <li>
                  画像の差し替えは、まだできません。システム管理者に頼んでください
                </li>
                <li>
                  お知らせ・イベントなど kintone や microCMS
                  で書くものは、上のリンクから直してください
                </li>
              </ul>

              {sentId !== null && (
                <output className="block bg-green-50 border border-green-300 text-green-900 rounded-lg p-4 text-lg">
                  依頼番号 {sentId} で受け付けました。数分で PR
                  ができ、下の一覧に出ます。
                </output>
              )}

              {confirming ? (
                <div className="flex flex-col gap-4">
                  <h3 className="text-xl font-bold">
                    この内容で頼みます（確認）
                  </h3>
                  <p className="text-lg">ページ: {pageName}</p>
                  <p className="text-lg whitespace-pre-wrap bg-gray-50 rounded-lg p-4">
                    {body.trim()}
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={send}
                      disabled={sending}
                      className="min-h-12 px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-lg font-bold disabled:opacity-50"
                    >
                      {sending ? '送っています...' : '頼む'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirming(false)}
                      disabled={sending}
                      className="min-h-12 px-6 rounded-xl border-2 border-gray-500 bg-white text-lg font-bold"
                    >
                      ← 直す
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  <label className="flex flex-col gap-2 text-lg font-medium">
                    <span>直すページ</span>
                    <select
                      value={page}
                      onChange={(e) => setPage(e.target.value)}
                      className="min-h-12 rounded-xl border-2 border-gray-400 px-3 text-lg bg-white"
                    >
                      <option value="">選んでください</option>
                      {data.pages.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-2 text-lg font-medium">
                    <span>どこを、どう直すか</span>
                    <textarea
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      rows={5}
                      maxLength={MAX_BODY}
                      placeholder="例: 「アクセス」のページの、バス停の名前を「三芳野団地入口」から「三芳野団地」に直してください"
                      className="rounded-xl border-2 border-gray-400 p-3 text-lg"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={toConfirm}
                    disabled={remaining === 0}
                    className="self-start min-h-12 px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-lg font-bold disabled:opacity-50"
                  >
                    {remaining === 0 ? '今月はここまで' : '確認へ →'}
                  </button>
                </div>
              )}

              {errors.length > 0 && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-300 text-red-900 rounded-lg p-4 text-lg"
                >
                  {errors.map((m) => (
                    <p key={m}>{m}</p>
                  ))}
                </div>
              )}
            </div>

            <KohoRequestList requests={data.requests} />
          </>
        ))}
    </section>
  );
}
