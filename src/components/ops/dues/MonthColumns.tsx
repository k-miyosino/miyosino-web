import { shortMonth } from './duesView';

/**
 * 月ごとの棒グラフの枠。棒とその上の数は content に渡す。
 * 月が多いと、スマホでは数字が重なるので、枠の中だけ横に動かす。新しい月が先に見えるよう右端から始める
 */
export default function MonthColumns({
  items,
}: Readonly<{
  items: readonly { month: string; title: string; content: React.ReactNode }[];
}>) {
  return (
    <div className="overflow-x-auto [direction:rtl]">
      <ol
        className="flex [direction:ltr]"
        style={{ minWidth: `${items.length * 2.75}rem` }}
      >
        {items.map(({ month, title, content }) => (
          <li
            key={month}
            title={title}
            className="flex-1 min-w-0 flex flex-col items-center"
          >
            <span className="w-full h-52 flex flex-col items-center justify-end border-b border-slate-300">
              {content}
            </span>
            <span className="pt-1 text-sm text-gray-600">
              {shortMonth(month)}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
