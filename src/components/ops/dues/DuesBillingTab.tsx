import {
  BanknotesIcon,
  ChartBarIcon,
  CheckCircleIcon,
  ClockIcon,
} from '@heroicons/react/24/outline';
import { GroupTitle } from '@/components/member/MemberMenu';
import { DuesMonth, DuesStatus } from '@/types/office';
import {
  formatAmount,
  inManYen,
  latestResultMonth,
  longMonth,
  monthsInProgress,
  paidRate,
  shortDate,
  shortMonth,
} from './duesView';

/** 請求・入金: 今月の進み具合、引落の結果が入っている新しい月の入金、これまでの推移 */
export default function DuesBillingTab({
  dues,
  onOpenUnpaid,
}: Readonly<{ dues: DuesStatus; onOpenUnpaid: () => void }>) {
  const latest = latestResultMonth(dues.months);
  return (
    <div className="flex flex-col gap-8">
      {monthsInProgress(dues.months, dues.currentMonth)
        .toReversed()
        .map((month) => (
          <section key={month.month} className="flex flex-col gap-4">
            <GroupTitle icon={ClockIcon}>
              {month.month === dues.currentMonth
                ? `今月（${longMonth(month.month)}）`
                : longMonth(month.month)}
            </GroupTitle>
            <Progress month={month} />
          </section>
        ))}

      {latest && (
        <section className="flex flex-col gap-4">
          <GroupTitle icon={BanknotesIcon}>
            {longMonth(latest.month)}の入金
          </GroupTitle>
          <Payment month={latest} onOpenUnpaid={onOpenUnpaid} />
        </section>
      )}

      {dues.months.some((m) => m.count > 0) && (
        <section className="flex flex-col gap-4">
          <GroupTitle icon={ChartBarIcon}>これまでの推移</GroupTitle>
          <div className="grid gap-4">
            <MonthBars
              title="入金額（請求した月ごと）"
              months={dues.months}
              value={(m) => m.paid}
            />
            <MonthBars
              title="まだ入金がない額（請求した月ごと）"
              months={dues.months}
              value={(m) => m.unpaid}
            />
          </div>
          <p className="text-base text-gray-600">
            あとから入金があると、その請求の月の入金額に足されます。
          </p>
        </section>
      )}
    </div>
  );
}

/** 請求データを作ったか・引落の結果が入ったか */
function Progress({ month }: Readonly<{ month: DuesMonth }>) {
  const created = month.count > 0;
  return (
    <ol className="grid gap-3 lg:grid-cols-2">
      {created ? (
        <Step done title="請求データを作りました">
          {month.createdOn && `${shortDate(month.createdOn)}・`}
          {month.count.toLocaleString('ja-JP')}件
          <br />
          請求額 {formatAmount(month.billed)}
        </Step>
      ) : (
        <Step title="請求データは、まだありません">
          請求アプリで締め処理をすると、件数と請求額がここに出ます
        </Step>
      )}
      {month.hasResult ? (
        <Step done title="引落の結果が入りました">
          {month.transferDate && `${shortDate(month.transferDate)}の引落・`}
          入金額 {formatAmount(month.paid)}
        </Step>
      ) : (
        <Step
          title={
            created
              ? '引落の結果を待っています'
              : '引落の結果は、まだありません'
          }
        >
          銀行の結果を請求アプリに取り込むと、入金額がここに出ます
        </Step>
      )}
    </ol>
  );
}

function Step({
  done = false,
  title,
  children,
}: Readonly<{ done?: boolean; title: string; children: React.ReactNode }>) {
  const Icon = done ? CheckCircleIcon : ClockIcon;
  return (
    <li
      className={`flex gap-3 rounded-2xl border p-4 ${
        done ? 'border-green-300 bg-green-50' : 'border-amber-400 bg-amber-50'
      }`}
    >
      <Icon
        className={`w-8 h-8 shrink-0 ${done ? 'text-green-700' : 'text-amber-700'}`}
        aria-hidden="true"
      />
      <div>
        <p className="text-lg font-bold leading-snug">{title}</p>
        <p className="text-base text-gray-700">{children}</p>
      </div>
    </li>
  );
}

function Payment({
  month,
  onOpenUnpaid,
}: Readonly<{ month: DuesMonth; onOpenUnpaid: () => void }>) {
  const rate = paidRate(month);
  return (
    <div className="grid gap-5 rounded-2xl border border-slate-300 bg-white p-5 text-base lg:grid-cols-2 lg:gap-10">
      <div>
        <p className="text-gray-700">入金額 / 請求額</p>
        <p className="text-2xl font-bold">{formatAmount(month.paid)}</p>
        <p className="text-gray-700">
          / {formatAmount(month.billed)}（{rate}%）
        </p>
        <div
          aria-hidden="true"
          className="mt-3 h-3 rounded-full bg-ops-soft overflow-hidden"
        >
          <div className="h-full bg-ops" style={{ width: `${rate}%` }} />
        </div>
        {month.transferDate && (
          <p className="mt-3 text-gray-600">
            {shortDate(month.transferDate)}の引落の結果です
          </p>
        )}
      </div>
      <dl className="grid grid-cols-[1fr_auto] content-center items-center gap-y-3">
        <dt>口座振替で入金</dt>
        <dd className="text-right font-bold">{month.transferCount}戸</dd>
        <dt>窓口で入金</dt>
        <dd className="text-right font-bold">{month.counterCount}戸</dd>
        <dt>まだ入金がない</dt>
        <dd className="text-right font-bold">
          {month.unpaidCount > 0 ? (
            <button
              type="button"
              onClick={onOpenUnpaid}
              className="min-h-12 text-ops-strong underline"
            >
              {month.unpaidCount}戸・{formatAmount(month.unpaid)}
            </button>
          ) : (
            '0戸'
          )}
        </dd>
      </dl>
    </div>
  );
}

const BAR_AREA = 170;

/** 月ごとの棒グラフ。引落の結果がまだの月は、棒の代わりに「結果待ち」と出す */
function MonthBars({
  title,
  months,
  value,
}: Readonly<{
  title: string;
  months: readonly DuesMonth[];
  value: (month: DuesMonth) => number;
}>) {
  const max = Math.max(1, ...months.filter((m) => m.hasResult).map(value));
  const label = (m: DuesMonth) => {
    if (m.hasResult) return inManYen(value(m));
    return m.count > 0 ? '結果待ち' : '請求前';
  };
  return (
    <div className="min-w-0 rounded-2xl border border-slate-300 bg-white p-4 sm:p-5">
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="text-sm text-gray-600 mb-3">
        単位: 万円
        {months.length > 7 && (
          <span className="md:hidden">（横に動かすと、前の月が見えます）</span>
        )}
      </p>
      {/* 月が多いと、スマホでは数字が重なるので、枠の中だけ横に動かす。新しい月が先に見えるよう右端から始める */}
      <div className="overflow-x-auto [direction:rtl]">
        <ol
          className="flex [direction:ltr]"
          style={{ minWidth: `${months.length * 2.75}rem` }}
        >
          {months.map((m) => (
            <li
              key={m.month}
              className="flex-1 min-w-0 flex flex-col items-center"
              title={`${longMonth(m.month)}: ${m.hasResult ? formatAmount(value(m)) : label(m)}`}
            >
              <span className="w-full h-52 flex flex-col items-center justify-end border-b border-slate-300">
                <span
                  className={`text-sm mb-1 text-center text-gray-700 ${m.hasResult ? 'whitespace-nowrap' : 'w-9'}`}
                >
                  {label(m)}
                </span>
                {m.hasResult && (
                  <span
                    aria-hidden="true"
                    className="w-6 rounded-t bg-ops"
                    style={{ height: (value(m) / max) * BAR_AREA }}
                  />
                )}
              </span>
              <span className="pt-1 text-sm text-gray-600">
                {shortMonth(m.month)}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
