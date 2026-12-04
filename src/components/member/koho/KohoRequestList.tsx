'use client';

import { useState } from 'react';
import { KohoRequest } from '@/types/koho';

/** 本文はこの文字数・行数を超えたら折りたたむ */
export const BODY_PREVIEW_CHARS = 80;
export const BODY_PREVIEW_LINES = 2;
/** 済んだ依頼は、この件数ずつ出す */
export const DONE_PAGE_SIZE = 10;

type Tone = 'gray' | 'blue' | 'green' | 'amber';

/** 依頼の状態を、広報委員に見せることばにする */
export function statusLabel(request: KohoRequest): {
  text: string;
  tone: Tone;
} {
  switch (request.status) {
    case 'pr_open':
      return {
        text: '直しました（システム管理者の確認待ち）',
        tone: 'blue',
      };
    case 'merged':
      return {
        text: '確認済み（ホームページへの反映を待っています）',
        tone: 'green',
      };
    case 'closed':
      return {
        text: '取りやめ（システム管理者が取り下げました）',
        tone: 'gray',
      };
    case 'failed':
      return { text: '送れませんでした（数えていません）', tone: 'amber' };
    default:
      return request.stalled
        ? {
            text: 'まだ直せていません。システム管理者に確かめてもらってください',
            tone: 'amber',
          }
        : {
            text: '受付（AI が直しています。数分かかります）',
            tone: 'gray',
          };
  }
}

const TONE_CLASS: Record<Tone, string> = {
  gray: 'bg-gray-100 text-gray-800',
  blue: 'bg-blue-100 text-blue-900',
  green: 'bg-green-100 text-green-900',
  amber: 'bg-amber-100 text-amber-900',
};

/** もう動かない依頼（マージ済み・取りやめ・送れなかった）。workers/api/_koho-requests.ts の isFinal と合わせる */
export function isDone(request: KohoRequest): boolean {
  return ['merged', 'closed', 'failed'].includes(request.status);
}

/** 本文を折りたたんだときに出す部分。折りたたむ必要がなければ null */
export function bodyPreview(body: string): string | null {
  const lines = body.split('\n');
  if (lines.length <= BODY_PREVIEW_LINES && body.length <= BODY_PREVIEW_CHARS) {
    return null;
  }
  const head = lines.slice(0, BODY_PREVIEW_LINES).join('\n');
  return `${head.slice(0, BODY_PREVIEW_CHARS).trimEnd()}…`;
}

function RequestItem({ request }: { request: KohoRequest }) {
  const [open, setOpen] = useState(false);
  const label = statusLabel(request);
  const preview = bodyPreview(request.body);
  return (
    <li className="bg-white border border-gray-300 rounded-2xl p-5 flex flex-col gap-2">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-lg font-bold">
          依頼番号 {request.id}・{request.page}
        </span>
        <span
          className={`rounded-md px-2 py-0.5 text-sm font-bold ${TONE_CLASS[label.tone]}`}
        >
          {label.text}
        </span>
      </span>
      <span className="text-base whitespace-pre-wrap">
        {preview && !open ? preview : request.body}
      </span>
      {preview && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="self-start text-base text-blue-700 underline"
        >
          {open ? 'たたむ' : '続きを見る'}
        </button>
      )}
      <span className="text-sm text-gray-600">
        {request.requestedBy} ・ {request.createdAt.slice(0, 10)}
        {request.prUrl && (
          <>
            {' ・ '}
            <a
              href={request.prUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-700 underline"
            >
              直した内容を見る
            </a>
          </>
        )}
      </span>
    </li>
  );
}

function Items({ requests }: { requests: KohoRequest[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {requests.map((r) => (
        <RequestItem key={r.id} request={r} />
      ))}
    </ul>
  );
}

/**
 * これまでの依頼。動いている依頼（受付・PR ができた）を上に出し、
 * 済んだ依頼（マージ済み・取りやめ・送れなかった）はたたんで、10 件ずつ出す
 */
export default function KohoRequestList({
  requests,
}: {
  requests: KohoRequest[];
}) {
  const [shown, setShown] = useState(DONE_PAGE_SIZE);
  const active = requests.filter((r) => !isDone(r));
  const done = requests.filter(isDone);
  const rest = done.length - shown;

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xl font-bold">これまでの依頼</h3>
      {requests.length === 0 && (
        <p className="text-base text-gray-600">まだ依頼はありません。</p>
      )}
      {requests.length > 0 && active.length === 0 && (
        <p className="text-base text-gray-600">
          いま動いている依頼はありません。
        </p>
      )}
      {active.length > 0 && <Items requests={active} />}
      {done.length > 0 && (
        <details className="flex flex-col gap-3">
          <summary className="cursor-pointer text-lg font-bold text-gray-700 min-h-12 flex items-center">
            済んだ依頼（{done.length} 件）
          </summary>
          <div className="flex flex-col gap-3 pt-3">
            <Items requests={done.slice(0, shown)} />
            {rest > 0 && (
              <button
                type="button"
                onClick={() => setShown(shown + DONE_PAGE_SIZE)}
                className="self-start min-h-12 px-6 rounded-xl border-2 border-gray-500 bg-white text-lg font-bold"
              >
                もっと見る（あと {rest} 件）
              </button>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
