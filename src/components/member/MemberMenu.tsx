'use client';

import Link from 'next/link';

/**
 * 組合員専用ページの中の、役割ごとのページ（事務員専用ページ・広報ページ）で使う部品。
 * トップに「ログイン中」のカードと、やることのメニューのカードを並べ、押すとその画面だけを出す
 */

/**
 * 役割ごとの kintone ユーザーの表示名（例: 「[2026協力] (03-104)則村 篤」）を、区分・部屋・名前に分ける。
 * 形が合わない表示名（ふだんの個人のアカウントなど）は null（そのまま出す）
 */
export function parseDisplayName(
  displayName: string
): { group: string; room: string; name: string } | null {
  const match =
    /^\s*[[［]\s*([^\]］]+?)\s*[\]］]\s*[(（]\s*([^)）]+?)\s*[)）]\s*(.+?)\s*$/.exec(
      displayName
    );
  if (!match) return null;
  return { group: match[1], room: match[2], name: match[3] };
}

/** だれがどの役割でログインしているか。本文の文章と見分けがつくよう、枠で囲んで項目名を付ける */
export function MemberIdentityCard({
  name,
  role,
}: Readonly<{ name: string; role: string }>) {
  const parsed = parseDisplayName(name);
  return (
    <section
      aria-label="ログイン中のアカウント"
      className="flex items-center gap-4 bg-slate-50 border border-slate-300 rounded-2xl px-5 py-4"
    >
      <span
        aria-hidden="true"
        className="flex shrink-0 items-center justify-center w-12 h-12 rounded-full bg-slate-200 text-2xl"
      >
        👤
      </span>
      <dl className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <div className="flex flex-col">
          <dt className="text-sm text-gray-600">ログイン中</dt>
          <dd className="text-lg font-bold text-gray-900">
            {parsed ? parsed.name : name} さん
          </dd>
        </div>
        {parsed && (
          <>
            <div className="flex flex-col">
              <dt className="text-sm text-gray-600">区分</dt>
              <dd className="text-lg text-gray-900">{parsed.group}</dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-sm text-gray-600">部屋</dt>
              <dd className="text-lg text-gray-900">{parsed.room}</dd>
            </div>
          </>
        )}
        <div className="flex flex-col">
          <dt className="text-sm text-gray-600">役割</dt>
          <dd>
            <span className="inline-block rounded-full bg-emerald-100 text-emerald-900 px-3 py-0.5 text-base font-bold">
              {role}
            </span>
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function MenuGroup({
  title,
  children,
}: Readonly<{ title: string; children: React.ReactNode }>) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-bold text-gray-700">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function MenuCard({
  title,
  description,
  onClick,
  status = null,
  disabledReason = null,
}: Readonly<{
  title: string;
  description: string;
  onClick: () => void;
  /** 開かなくても分かる今の状態（今月の件数など）。分からなければ出さない */
  status?: string | null;
  /** 押せないときの理由（押せないカードは灰色にして、理由を出す） */
  disabledReason?: string | null;
}>) {
  const disabled = disabledReason !== null;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`text-left border-2 rounded-2xl p-6 flex flex-col gap-2 min-h-36 transition-colors ${
        disabled
          ? 'bg-gray-50 border-gray-300 cursor-not-allowed'
          : 'bg-white border-blue-700 hover:bg-blue-50'
      }`}
    >
      <span
        className={`text-xl font-bold ${disabled ? 'text-gray-500' : 'text-blue-800'}`}
      >
        {title}
        {disabled ? '' : ' →'}
      </span>
      <span className="text-base text-gray-600">{description}</span>
      {status && !disabled && (
        <span className="self-start text-base font-bold text-gray-800 bg-gray-100 rounded-lg px-3 py-1">
          {status}
        </span>
      )}
      {disabled && (
        <span className="text-base text-gray-700 bg-gray-100 rounded-lg px-3 py-2">
          {disabledReason}
        </span>
      )}
    </button>
  );
}

/** 別のページへ移るカード（見た目は MenuCard と同じ） */
export function MenuLinkCard({
  title,
  description,
  href,
}: Readonly<{ title: string; description: string; href: string }>) {
  return (
    <Link
      href={href}
      className="text-left border-2 rounded-2xl p-6 flex flex-col gap-2 min-h-36 transition-colors bg-white border-blue-700 hover:bg-blue-50"
    >
      <span className="text-xl font-bold text-blue-800">{title} →</span>
      <span className="text-base text-gray-600">{description}</span>
    </Link>
  );
}
