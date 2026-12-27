'use client';

import { ReactNode, useId, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircleIcon,
  PaperClipIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import KintoneFallback from '@/components/ops/KintoneFallback';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/components/ops/opsButtons';
import type { OpsIcon } from '@/components/ops/opsMenu';
import { fileProblem, sizeLabel } from './registerDraft';
import type { LoadState } from './useRegister';

export const FORM_CARD =
  'max-w-3xl bg-white border border-slate-300 rounded-2xl p-4 sm:p-6 flex flex-col gap-6';

/** 登録画面の外側: 戻るリンク・見出し・読み込みの状態 */
export function RegisterPage({
  title,
  icon: Icon,
  appKey,
  state,
  onRetry,
  children,
}: Readonly<{
  title: string;
  icon: OpsIcon;
  /** 準備ができていないときに開く kintone のアプリ */
  appKey: string;
  state: LoadState;
  onRetry: () => void;
  children: ReactNode;
}>) {
  return (
    <div className="flex flex-col gap-5 text-gray-900">
      <Link
        href="/ops/publish"
        className="self-start inline-flex items-center text-lg font-medium text-ops hover:text-ops-strong min-h-11"
      >
        ← 組合員への発信に戻る
      </Link>
      <h1 className="flex items-center gap-3 text-2xl font-bold">
        <span
          aria-hidden="true"
          className="flex shrink-0 items-center justify-center w-12 h-12 rounded-xl bg-ops text-white"
        >
          <Icon className="w-7 h-7" />
        </span>
        {title}
      </h1>
      {state === 'loading' && (
        <p className="text-lg text-gray-600">読み込み中...</p>
      )}
      {state === 'failed' && (
        <div className="bg-yellow-50 border border-yellow-300 rounded-2xl p-5 flex flex-col items-start gap-3">
          <p className="text-lg text-yellow-900">
            読み込めませんでした。時間をおいて、もう一度試してください。
          </p>
          <button type="button" className={SECONDARY_BUTTON} onClick={onRetry}>
            もう一度読み込む
          </button>
        </div>
      )}
      {state === 'notConfigured' && (
        <KintoneFallback appKey={appKey}>
          画面から登録する準備がまだできていません
        </KintoneFallback>
      )}
      {children}
    </div>
  );
}

/** 登録できたときの知らせ */
export function DoneNotice({
  message,
  href,
  linkLabel,
}: Readonly<{ message: string | null; href: string; linkLabel: string }>) {
  return (
    <output className="block empty:hidden">
      {message && (
        <span className="max-w-3xl flex flex-wrap items-center gap-x-3 gap-y-2 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-2xl p-4 text-lg">
          <CheckCircleIcon className="w-7 h-7 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 font-bold wrap-anywhere">
            {message}
          </span>
          <Link href={href} target="_blank" className="underline text-base">
            {linkLabel}
          </Link>
        </span>
      )}
    </output>
  );
}

/** 送るファイルを選ぶ欄。選べないファイルは、理由を出して入れない */
export function FileField({
  label,
  hint,
  accept,
  files,
  multiple = false,
  required = false,
  onChange,
}: Readonly<{
  label: string;
  hint?: string;
  /** 選べる拡張子（registerDraft.ts の DOCUMENT_TYPES など） */
  accept: string;
  files: File[];
  multiple?: boolean;
  required?: boolean;
  onChange: (files: File[]) => void;
}>) {
  const id = useId();
  const [problems, setProblems] = useState<string[]>([]);

  const add = (picked: File[]) => {
    if (picked.length === 0) return;
    const found = picked.map((file) => fileProblem(file, accept));
    setProblems(found.filter((problem) => problem !== null));
    const ok = picked.filter((_, i) => found[i] === null);
    if (ok.length > 0) onChange(multiple ? [...files, ...ok] : ok.slice(0, 1));
  };

  return (
    <div role="group" aria-labelledby={`${id}-label`} className="min-w-0">
      <p id={`${id}-label`} className="text-base font-bold">
        {label}
        {required && (
          <span className="ml-2 text-sm font-bold text-red-700">必須</span>
        )}
      </p>
      {hint && <p className="text-base text-gray-600 mt-1">{hint}</p>}
      {files.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${file.lastModified}-${file.size}`}
              className="flex items-center gap-3 min-h-12 py-1 rounded-xl border border-slate-300 bg-slate-50 pl-3"
            >
              <PaperClipIcon
                className="w-6 h-6 shrink-0 text-ops"
                aria-hidden="true"
              />
              <span className="flex-1 min-w-0 text-base wrap-anywhere">
                {file.name}
                <span className="text-gray-600">
                  （{sizeLabel(file.size)}）
                </span>
              </span>
              <button
                type="button"
                className="shrink-0 w-12 h-12 flex items-center justify-center rounded-xl hover:bg-slate-200"
                onClick={() => onChange(files.filter((_, i) => i !== index))}
              >
                <XMarkIcon className="w-6 h-6" aria-hidden="true" />
                <span className="sr-only">「{file.name}」を外す</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {(multiple || files.length === 0) && (
        <label
          className={`${SECONDARY_BUTTON} mt-2 cursor-pointer focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-ops`}
        >
          {files.length > 0 ? 'ファイルを足す' : 'ファイルを選ぶ'}
          <input
            type="file"
            aria-label={`${label}のファイルを選ぶ`}
            className="sr-only"
            accept={accept}
            multiple={multiple}
            onChange={(e) => {
              add([...(e.target.files ?? [])]);
              // 外したファイルを、もう一度選べるようにする
              e.target.value = '';
            }}
          />
        </label>
      )}
      {problems.map((problem) => (
        <p
          key={problem}
          role="alert"
          className="mt-2 text-base text-red-900 bg-red-50 rounded-lg px-3 py-2 wrap-anywhere"
        >
          {problem}
        </p>
      ))}
    </div>
  );
}

/** 登録のボタンと、送っている途中の知らせ */
export function SubmitArea({
  progress,
  note,
}: Readonly<{ progress: string | null; note: string }>) {
  return (
    <div className="flex flex-col gap-3">
      <button
        type="submit"
        disabled={progress !== null}
        className={`self-start ${PRIMARY_BUTTON} disabled:opacity-60`}
      >
        この内容で登録する
      </button>
      <output className="block text-lg font-bold empty:hidden wrap-anywhere">
        {progress}
      </output>
      <p className="text-base text-gray-600">{note}</p>
    </div>
  );
}
