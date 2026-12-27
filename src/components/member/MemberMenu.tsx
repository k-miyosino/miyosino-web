'use client';

import { ChevronRightIcon, UserCircleIcon } from '@heroicons/react/24/outline';
import type { OpsIcon } from '@/components/ops/opsMenu';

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
        className="flex shrink-0 items-center justify-center w-12 h-12 rounded-full bg-slate-200 text-slate-600"
      >
        <UserCircleIcon className="w-9 h-9" />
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

/** アイコンを仕事の色の四角で囲んだもの */
export function IconTile({ icon: Icon }: Readonly<{ icon: OpsIcon }>) {
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center w-12 h-12 rounded-xl bg-ops-soft text-ops"
    >
      <Icon className="w-7 h-7" />
    </span>
  );
}

/** アイコンの付いた、まとまりの見出し */
export function GroupTitle({
  icon: Icon,
  children,
}: Readonly<{ icon: OpsIcon; children: React.ReactNode }>) {
  return (
    <h2 className="flex items-center gap-2 text-xl font-bold text-gray-800">
      <Icon className="w-6 h-6 shrink-0 text-ops" aria-hidden="true" />
      {children}
    </h2>
  );
}

/**
 * 見出しと、その中のカード。list は MenuCard を並べるとき（スマホでは 1 つの枠の中の行、パソコンでは 2 列のカード）、
 * cards は枠を自分で持つカードを並べるとき
 */
export function MenuGroup({
  title,
  icon,
  layout = 'list',
  children,
}: Readonly<{
  title: string;
  icon: OpsIcon;
  layout?: 'list' | 'cards';
  children: React.ReactNode;
}>) {
  return (
    <section className="flex flex-col gap-3">
      <GroupTitle icon={icon}>{title}</GroupTitle>
      <div
        className={
          layout === 'cards'
            ? 'grid gap-4 lg:grid-cols-2'
            : 'overflow-hidden rounded-2xl border border-slate-300 divide-y divide-slate-200 lg:grid lg:grid-cols-2 lg:gap-4 lg:overflow-visible lg:rounded-none lg:border-0 lg:divide-y-0'
        }
      >
        {children}
      </div>
    </section>
  );
}

/** やること 1 つ（MenuGroup の list の中に置く）。アイコン・名前・短い説明・件数を 1 行に出す */
export function MenuCard({
  icon,
  title,
  description,
  onClick,
  badge = null,
  disabledReason = null,
}: Readonly<{
  icon: OpsIcon;
  title: string;
  /** 1 行に収まるくらいの短い説明。詳しい説明は、開いた先の画面に書く */
  description: string;
  onClick: () => void;
  /** 開かなくても分かる今の数（8 戸・0 件など）。分からなければ出さない */
  badge?: string | null;
  /** 押せないときの理由（押せないカードは灰色にして、説明の代わりに理由を出す） */
  disabledReason?: string | null;
}>) {
  const disabled = disabledReason !== null;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex w-full items-center gap-3 px-3 py-4 sm:gap-4 sm:px-4 min-h-20 text-left transition-colors lg:rounded-2xl lg:border lg:border-slate-300 ${
        disabled
          ? 'bg-gray-50 cursor-not-allowed'
          : 'bg-white hover:bg-ops-soft/50 lg:hover:border-ops'
      }`}
    >
      <span className={disabled ? 'opacity-40 grayscale' : ''}>
        <IconTile icon={icon} />
      </span>
      <span className="flex-1 min-w-0">
        <span
          className={`block text-lg leading-snug font-bold ${disabled ? 'text-gray-500' : 'text-gray-900'}`}
        >
          {title}
        </span>
        <span className="block text-base leading-snug text-gray-600 mt-0.5">
          {disabledReason ?? description}
        </span>
      </span>
      {badge && !disabled && (
        <span className="shrink-0 rounded-full bg-ops-soft text-ops-strong px-3 py-0.5 text-base font-bold">
          {badge}
        </span>
      )}
      {!disabled && (
        <ChevronRightIcon
          className="w-6 h-6 shrink-0 text-slate-400"
          aria-hidden="true"
        />
      )}
    </button>
  );
}
