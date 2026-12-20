'use client';

import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  KohoNotConfiguredError,
  KohoRequestError,
  createAnnouncement,
  fetchAnnouncementNotices,
  previewAnnouncement,
  sendNoticeLine,
  testSendLine,
} from '@/repositories/koho/kohoRepository';
import {
  KohoAnnouncementInput,
  KohoAnnouncementPreview,
  KohoNotice,
} from '@/types/koho';
import { LINE_NOTICE_ENABLED } from '@/shared/constants/features';
import KohoNoticeList from './KohoNoticeList';
import {
  LineImage,
  MAX_LINE_IMAGES,
  isLineImageCandidate,
  resizeForLine,
} from './lineImage';

/** 確認画面に出す、LINE 用に作り直した画像（url は画面に出すための一時的な URL） */
type ResizedImage = LineImage & { url: string };

export const IMPORTANCES = ['必須', '推奨', '任意'] as const;
export const MAX_TITLE = 80;
export const MAX_BODY = 5000;
export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** ファイルの大きさを「1.2 MB」「340 KB」の形にする */
export function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** 「LINE でも知らせる」の初めの状態（LINE.md 4 章。Worker の defaultNotifyLine と同じ） */
export function defaultNotifyLine(importance: string): boolean {
  return importance === '必須' || importance === '推奨';
}

/** 送る前の確かめ（画面に出すエラー）。最後は koho Worker の確認が正 */
export function validateAnnouncement(
  input: KohoAnnouncementInput,
  files: { name: string; size: number }[]
): string[] {
  const errors: string[] = [];
  const title = input.title.trim();
  if (!title) errors.push('タイトルを書いてください');
  else if (title.length > MAX_TITLE)
    errors.push(`タイトルは ${MAX_TITLE} 文字までです`);
  if (/[\r\n]/.test(title)) errors.push('タイトルは 1 行で書いてください');
  const body = input.body.trim();
  if (!body) errors.push('本文を書いてください');
  else if (body.length > MAX_BODY)
    errors.push(`本文は ${MAX_BODY} 文字までです`);
  if (!(IMPORTANCES as readonly string[]).includes(input.importance))
    errors.push('重要度を選んでください');
  if (files.length > MAX_FILES) errors.push(`添付は ${MAX_FILES} つまでです`);
  for (const file of files) {
    if (file.size > MAX_FILE_BYTES)
      errors.push(`「${file.name}」が大きすぎます（1 つ 10 MB まで）`);
  }
  return errors;
}

/** 確認画面で、LINE で送れない理由（送れるなら null） */
export function lineProblem(preview: KohoAnnouncementPreview): string | null {
  if (!preview.line) {
    return 'LINE の状態を確かめられませんでした。時間をおいて、もう一度確認へ進んでください';
  }
  if (!preview.line.configured) {
    return 'LINE で送るしくみは、まだ準備中です。「LINE でも知らせる」を外して出してください';
  }
  if (preview.line.blocked) {
    return '今月 LINE で送れる通数が足りません。「LINE でも知らせる」を外して出してください';
  }
  return null;
}

function errorMessages(e: unknown, fallback: string): string[] {
  return e instanceof KohoRequestError ? e.messages : [fallback];
}

const BUTTON = 'min-h-12 px-6 rounded-xl text-lg font-bold disabled:opacity-50';
const PRIMARY = `${BUTTON} bg-emerald-700 hover:bg-emerald-800 text-white`;
const SECONDARY = `${BUTTON} border-2 border-gray-500 bg-white`;

/**
 * 「お知らせを出す」（LINE.md）。
 * kintone のお知らせ（53）に「公開」で登録し（組合員には kintone の通知が届く）、
 * 「LINE でも知らせる」なら LINE公式アカウントの友だちにタイトルとリンクを送る。
 * lineEnabled が false なら、LINE に関わる表示をすべて隠し、kintone に出すだけにする（LINE.md 11 章）
 */
export default function KohoAnnouncementSection({
  lineEnabled = LINE_NOTICE_ENABLED,
}: {
  /** LINE で知らせる機能を出すか。既定は shared/constants/features.ts のフラグ（テストで切り替える） */
  lineEnabled?: boolean;
} = {}) {
  const [notices, setNotices] = useState<KohoNotice[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [importance, setImportance] = useState('');
  const [notifyLine, setNotifyLine] = useState(false);
  // 投稿する人が自分で付け外ししたら、重要度を変えてもチェックを変えない（LINE.md 4 章）
  const [notifyTouched, setNotifyTouched] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  // LINE にも載せる画像（添付のうち、チェックを付けたものの名前。LINE.md 7 章）
  const [lineImageNames, setLineImageNames] = useState<string[]>([]);
  const [lineImages, setLineImages] = useState<ResizedImage[]>([]);
  const [preview, setPreview] = useState<KohoAnnouncementPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const [testDone, setTestDone] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchAnnouncementNotices()
      .then((n) => {
        setNotices(n);
        setLoadError(null);
      })
      .catch((e: unknown) =>
        setLoadError(
          e instanceof KohoNotConfiguredError
            ? 'お知らせを出すしくみは、まだ準備中です。いまはメニューの「kintone・microCMS を開く」から、kintone のお知らせに書いてください。'
            : 'お知らせの一覧を読み込めませんでした。時間をおいて、もう一度開いてください。'
        )
      );
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const input: KohoAnnouncementInput = {
    title: title.trim(),
    body: body.trim(),
    importance,
    // LINE を隠しているときは、何があっても LINE では送らない
    notifyLine: lineEnabled && notifyLine,
  };

  // 「LINE でも知らせる」を外したら、画像も載せない
  const chosenImages = input.notifyLine
    ? files.filter((f) => lineImageNames.includes(f.name))
    : [];

  const clearLineImages = () => {
    setLineImages((prev) => {
      prev.forEach((image) => URL.revokeObjectURL(image.url));
      return [];
    });
  };

  const removeFile = (name: string) => {
    setFiles((prev) => prev.filter((x) => x.name !== name));
    setLineImageNames((prev) => prev.filter((n) => n !== name));
  };

  const toggleLineImage = (name: string, checked: boolean) => {
    setLineImageNames((prev) =>
      checked
        ? [...prev.filter((n) => n !== name), name]
        : prev.filter((n) => n !== name)
    );
  };

  const changeImportance = (value: string) => {
    setImportance(value);
    if (lineEnabled && !notifyTouched) setNotifyLine(defaultNotifyLine(value));
  };

  const toConfirm = async () => {
    const found = validateAnnouncement(input, files);
    setErrors(found);
    setDone(null);
    if (found.length > 0) return;
    setBusy(true);
    try {
      const resized: ResizedImage[] = [];
      for (const file of chosenImages) {
        try {
          const image = await resizeForLine(file);
          resized.push({ ...image, url: URL.createObjectURL(image.preview) });
        } catch {
          resized.forEach((r) => URL.revokeObjectURL(r.url));
          setErrors([
            `「${file.name}」を LINE 用に作り直せませんでした。「LINE にも載せる」を外すか、別の画像にしてください。`,
          ]);
          return;
        }
      }
      const result = await previewAnnouncement(input);
      clearLineImages();
      setLineImages(resized);
      setPreview(result);
      setTestDone(null);
    } catch (e) {
      setErrors(
        errorMessages(
          e,
          '確かめられませんでした。時間をおいて、もう一度押してください。'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    setBusy(true);
    setErrors([]);
    try {
      const result = await createAnnouncement(
        input,
        files,
        input.notifyLine ? lineImages : []
      );
      const line = result.notice;
      let message =
        'kintone に登録しました。組合員専用ページの「お知らせ」に出ています。';
      if (line.status === 'sent') {
        const images = line.imageCount ? `、画像 ${line.imageCount} 枚` : '';
        message += ` LINE でも送りました（約 ${line.recipients ?? '?'} 人${images}）。`;
      } else if (line.status !== 'skipped') {
        message += ` ただし LINE は送れませんでした（${line.error ?? '理由が分かりません'}）。下の一覧から送り直せます。`;
      }
      setDone(message);
      setPreview(null);
      setTitle('');
      setBody('');
      setImportance('');
      setNotifyLine(false);
      setNotifyTouched(false);
      setFiles([]);
      setLineImageNames([]);
      clearLineImages();
      load();
    } catch (e) {
      setErrors(
        errorMessages(
          e,
          '送れませんでした。時間をおいて、もう一度押してください。'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const testSend = async () => {
    setBusy(true);
    setErrors([]);
    try {
      const result = await testSendLine(input, lineImages);
      setTestDone(
        `運営の LINE（${result.sentTo} 人）にだけ送りました。届いた文面とリンク、画像を確かめてください。`
      );
    } catch (e) {
      setErrors(errorMessages(e, 'テスト送信できませんでした。'));
    } finally {
      setBusy(false);
    }
  };

  const resend = async (id: number) => {
    setErrors([]);
    try {
      await sendNoticeLine(id);
    } catch (e) {
      setErrors(
        errorMessages(
          e,
          'LINE で送れませんでした。時間をおいて、もう一度押してください。'
        )
      );
    }
    load();
  };

  let notice: ReactNode = null;
  if (loadError) {
    notice = (
      <p className="bg-gray-100 rounded-2xl p-6 text-base text-gray-700">
        {loadError}
      </p>
    );
  } else if (!notices) {
    notice = <p className="text-lg text-gray-600">読み込み中...</p>;
  }

  const problem = preview && input.notifyLine ? lineProblem(preview) : null;

  return (
    <section
      className="flex flex-col gap-4"
      aria-labelledby="koho-announcement"
    >
      <div className="flex flex-col gap-1">
        <h2 id="koho-announcement" className="text-2xl font-bold">
          お知らせを出す
        </h2>
        <p className="text-base text-gray-600">
          ここで出したお知らせは、組合員専用ページの「お知らせ」にすぐ出て、組合員の
          kintone にも通知が届きます。
          {lineEnabled &&
            '「LINE でも知らせる」を付けると、LINE 公式アカウントの友だちにもタイトルとリンクを送ります。'}
        </p>
      </div>

      {notice ??
        (notices && (
          <>
            <div className="bg-white border border-gray-300 rounded-2xl p-6 flex flex-col gap-5">
              {lineEnabled && (
                <ul className="text-base text-amber-900 bg-amber-50 rounded-lg px-4 py-3 list-disc pl-8 flex flex-col gap-1">
                  <li>
                    LINE
                    には本文は送りません。タイトルとお知らせのページへのリンクだけを送ります
                  </li>
                  <li>
                    タイトルには、部屋番号・名前・金額などを書かないでください（LINE
                    にも出ます）
                  </li>
                  <li>LINE で送ったものは、取り消せません</li>
                  <li>
                    LINE
                    に載せる画像は、だれでも見られるものとして扱います。名前・部屋番号・顔・車のナンバーなどが写っていないか確かめてください
                  </li>
                </ul>
              )}

              {done && (
                <output className="block bg-green-50 border border-green-300 text-green-900 rounded-lg p-4 text-lg">
                  {done}
                </output>
              )}

              {preview ? (
                <div className="flex flex-col gap-4">
                  <h3 className="text-xl font-bold">
                    この内容で出します（確認）
                  </h3>
                  <dl className="grid gap-2 text-lg sm:grid-cols-[8rem_1fr]">
                    <dt className="font-bold">タイトル</dt>
                    <dd>{input.title}</dd>
                    <dt className="font-bold">重要度</dt>
                    <dd>{input.importance}</dd>
                    <dt className="font-bold">添付</dt>
                    <dd>
                      {files.length > 0
                        ? files.map((f) => f.name).join('、')
                        : 'なし'}
                    </dd>
                  </dl>
                  <p className="text-lg whitespace-pre-wrap bg-gray-50 rounded-lg p-4">
                    {input.body}
                  </p>

                  {!lineEnabled ? null : input.notifyLine ? (
                    <div className="flex flex-col gap-2 border-2 border-green-600 rounded-xl p-4">
                      <p className="text-lg font-bold">
                        LINE でも知らせます
                        {preview.line?.recipients != null &&
                          `（友だち 約 ${preview.line.recipients} 人）`}
                      </p>
                      {preview.line?.remaining != null && (
                        <p className="text-base text-gray-700">
                          今月の残りの通数: {preview.line.remaining} 通
                        </p>
                      )}
                      <p className="text-base text-gray-700">届く文面:</p>
                      <pre className="whitespace-pre-wrap break-all bg-green-50 rounded-lg p-3 text-base font-sans">
                        {preview.lineText}
                      </pre>
                      {lineImages.length > 0 && (
                        <>
                          <p className="text-base text-gray-700">
                            続けて届く画像（{lineImages.length} 枚）:
                          </p>
                          <ul className="flex flex-wrap gap-3">
                            {lineImages.map((image) => (
                              <li key={image.name}>
                                {/* eslint-disable-next-line @next/next/no-img-element -- ブラウザで作った一時的な画像 */}
                                <img
                                  src={image.url}
                                  alt={`LINE に載せる画像: ${image.name}`}
                                  className="h-32 w-32 rounded-lg border border-gray-300 object-cover"
                                />
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                      <p className="text-base font-bold text-red-800">
                        送ったあとは取り消せません。
                      </p>
                      {problem ? (
                        <p className="text-base text-red-800">{problem}</p>
                      ) : (
                        <button
                          type="button"
                          onClick={testSend}
                          disabled={busy}
                          className={`self-start ${SECONDARY}`}
                        >
                          運営の LINE にだけテスト送信
                        </button>
                      )}
                      {testDone && (
                        <output className="block text-base text-green-900">
                          {testDone}
                        </output>
                      )}
                    </div>
                  ) : (
                    <p className="text-lg text-gray-700">
                      LINE では送りません（kintone に登録し、組合員の kintone
                      に通知するだけです）。
                    </p>
                  )}

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={send}
                      disabled={busy || problem !== null}
                      className={PRIMARY}
                    >
                      {busy
                        ? '送っています...'
                        : input.notifyLine
                          ? '出して、LINE でも送る'
                          : '出す'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPreview(null);
                        clearLineImages();
                      }}
                      disabled={busy}
                      className={SECONDARY}
                    >
                      ← 直す
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  <label className="flex flex-col gap-2 text-lg font-medium">
                    <span>タイトル</span>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      maxLength={MAX_TITLE}
                      placeholder="例: 12 月 20 日の断水のお知らせ"
                      className="min-h-12 rounded-xl border-2 border-gray-400 px-3 text-lg"
                    />
                  </label>
                  <label className="flex flex-col gap-2 text-lg font-medium">
                    <span>本文</span>
                    <textarea
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      rows={8}
                      maxLength={MAX_BODY}
                      className="rounded-xl border-2 border-gray-400 p-3 text-lg"
                    />
                  </label>
                  <label className="flex flex-col gap-2 text-lg font-medium">
                    <span>重要度</span>
                    <select
                      value={importance}
                      onChange={(e) => changeImportance(e.target.value)}
                      className="min-h-12 rounded-xl border-2 border-gray-400 px-3 text-lg bg-white"
                    >
                      <option value="">選んでください</option>
                      {IMPORTANCES.map((i) => (
                        <option key={i} value={i}>
                          {i}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex flex-col gap-2 text-lg font-medium">
                    <span id="koho-attach-label">
                      添付（任意。1 つ 10 MB まで、5 つまで）
                    </span>
                    <input
                      ref={fileInput}
                      type="file"
                      multiple
                      aria-labelledby="koho-attach-label"
                      onChange={(e) => {
                        const picked = Array.from(e.target.files ?? []);
                        // 選び直すたびに足していく（同じ名前のものは入れ替える）
                        setFiles((prev) => [
                          ...prev.filter(
                            (f) => !picked.some((p) => p.name === f.name)
                          ),
                          ...picked,
                        ]);
                        // 同じファイルをもう一度選んでも onChange が起きるように空にする
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                    {files.length > 0 && (
                      <ul className="flex flex-col gap-2">
                        {files.map((f) => (
                          <li
                            key={f.name}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-gray-300 bg-gray-50 px-3 py-2 text-base"
                          >
                            <span className="break-all">
                              📎 {f.name}
                              <span className="ml-2 text-gray-600">
                                （{formatSize(f.size)}）
                              </span>
                            </span>
                            {input.notifyLine && isLineImageCandidate(f) && (
                              <label className="ml-auto flex items-center gap-2 font-bold text-green-900">
                                <input
                                  type="checkbox"
                                  checked={lineImageNames.includes(f.name)}
                                  disabled={
                                    !lineImageNames.includes(f.name) &&
                                    chosenImages.length >= MAX_LINE_IMAGES
                                  }
                                  onChange={(e) =>
                                    toggleLineImage(f.name, e.target.checked)
                                  }
                                  aria-label={`${f.name} を LINE にも載せる`}
                                  className="w-6 h-6"
                                />
                                LINE にも載せる
                              </label>
                            )}
                            <button
                              type="button"
                              onClick={() => removeFile(f.name)}
                              className="shrink-0 min-h-10 rounded-lg border-2 border-gray-400 bg-white px-3 font-bold"
                            >
                              外す
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {files.length < MAX_FILES && (
                      <button
                        type="button"
                        onClick={() => fileInput.current?.click()}
                        className="self-start min-h-12 rounded-xl border-2 border-dashed border-green-700 bg-white px-4 font-bold text-green-800"
                      >
                        ＋{' '}
                        {files.length > 0 ? 'ファイルを足す' : 'ファイルを選ぶ'}
                      </button>
                    )}
                    <span className="text-base font-normal text-gray-600">
                      PDF・Word・Excel・写真（JPG・PNG）など、どのファイルでも
                      kintone のお知らせに付きます。
                      {lineEnabled && (
                        <>
                          LINE には、「LINE にも載せる」を付けた写真（JPG・PNG。
                          {MAX_LINE_IMAGES} 枚まで）だけを載せます。PDF
                          などは、お知らせへのリンクから開いてもらいます。
                        </>
                      )}
                    </span>
                  </div>
                  {lineEnabled && (
                    <>
                      <label className="flex items-center gap-3 text-lg font-medium">
                        <input
                          type="checkbox"
                          checked={notifyLine}
                          onChange={(e) => {
                            setNotifyLine(e.target.checked);
                            setNotifyTouched(true);
                          }}
                          className="w-6 h-6"
                        />
                        <span>LINE でも知らせる</span>
                      </label>
                      <p className="text-base text-gray-600 -mt-2">
                        重要度が「必須」「推奨」なら初めから付いています。細かいお知らせまで送ると、LINE
                        をブロックされやすくなります。
                      </p>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={toConfirm}
                    disabled={busy}
                    className={`self-start ${PRIMARY}`}
                  >
                    {busy ? '確かめています...' : '確認へ →'}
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

            <KohoNoticeList
              notices={notices}
              onSendLine={resend}
              lineEnabled={lineEnabled}
            />
          </>
        ))}
    </section>
  );
}
