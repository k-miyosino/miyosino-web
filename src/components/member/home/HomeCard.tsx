import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronRightIcon } from '@heroicons/react/24/outline';
import type { MenuIcon } from '@/components/layout/menuItem';
import type { HomeRow } from './homeView';
import type { HomeData } from './useHomeData';

/** ホームのカード。見出しと、そのページへのリンクを出す */
export function HomeCard({
  title,
  icon: Icon,
  href,
  linkLabel,
  children,
}: Readonly<{
  title: string;
  icon: MenuIcon;
  href: string;
  linkLabel: string;
  children: ReactNode;
}>) {
  return (
    <section
      aria-label={title}
      className="bg-white border border-slate-300 rounded-2xl p-4"
    >
      <div className="flex items-center gap-2 min-h-12">
        <Icon className="w-6 h-6 shrink-0 text-blue-700" aria-hidden="true" />
        <h2 className="flex-1 text-xl font-bold text-gray-900">{title}</h2>
        <Link
          href={href}
          className="flex shrink-0 items-center min-h-12 text-base font-bold text-blue-700 hover:underline"
        >
          {linkLabel}
          <span className="sr-only">（{title}）</span>
          <ChevronRightIcon className="w-5 h-5" aria-hidden="true" />
        </Link>
      </div>
      {children}
    </section>
  );
}

/** 読み込み中・読めないとき・空のときの文を出し、あるときだけ中身を出す */
export function HomeCardBody<T>({
  state,
  empty,
  children,
}: Readonly<{
  state: HomeData<readonly T[]>;
  empty: string;
  children: (items: readonly T[]) => ReactNode;
}>) {
  if (state.data && state.data.length > 0) return children(state.data);
  let message = '読み込み中...';
  if (state.failed)
    message = '読み込めませんでした。時間をおいて、もう一度開いてください。';
  else if (state.data) message = empty;
  return <p className="py-2 text-base text-gray-600">{message}</p>;
}

/** 日付・札・題名の 1 行の中身 */
export function RowContent({ row }: Readonly<{ row: HomeRow }>) {
  return (
    <>
      <span className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
        {row.date}
        {row.note && (
          <span className="rounded bg-slate-100 px-2 text-slate-700">
            {row.note}
          </span>
        )}
        {row.isNew && (
          <span className="rounded bg-rose-100 px-2 font-bold text-rose-800">
            新着
          </span>
        )}
      </span>
      <span className="block text-base text-gray-900 break-words">
        {row.title}
      </span>
    </>
  );
}

export const ROW_CLASS = 'block w-full text-left py-2.5 hover:bg-blue-50';

/** 押すと、そのページの一覧を開く行 */
export function LinkRows({
  rows,
  href,
}: Readonly<{ rows: readonly HomeRow[]; href: string }>) {
  return (
    <ul className="divide-y divide-slate-200">
      {rows.map((row) => (
        <li key={row.id}>
          <Link href={href} className={ROW_CLASS}>
            <RowContent row={row} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
