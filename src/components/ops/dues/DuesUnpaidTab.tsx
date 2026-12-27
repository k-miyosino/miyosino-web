import { useState } from 'react';
import {
  ChartBarIcon,
  CheckCircleIcon,
  ClockIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import { GroupTitle } from '@/components/member/MemberMenu';
import {
  personName,
  splitPropertyName,
} from '@/components/member/office/officeUnits';
import { DuesStatus, UnpaidTrend, UnpaidUnit } from '@/types/office';
import {
  LEVELS,
  UnpaidLevel,
  formatAmount,
  guidelineStep,
  latestResultMonth,
  longMonth,
  monthsInProgress,
  shortMonth,
  unpaidLevel,
  unpaidMonthsLabel,
} from './duesView';

/** 未入金: 住戸ごとの一覧（月数で絞り込める）と、住戸の数の動き */
export default function DuesUnpaidTab({
  dues,
}: Readonly<{ dues: DuesStatus }>) {
  const [level, setLevel] = useState<UnpaidLevel | null>(null);
  const shown = dues.unpaid.filter(
    (unit) => level === null || unpaidLevel(unit) === level
  );
  return (
    <div className="flex flex-col gap-8">
      <ResultNote dues={dues} />
      <section className="flex flex-col gap-4">
        <GroupTitle icon={ExclamationTriangleIcon}>未入金の住戸</GroupTitle>
        {dues.unpaid.length === 0 ? (
          <p className="flex items-center gap-2 rounded-2xl border border-green-300 bg-green-50 p-4 text-base text-green-900">
            <CheckCircleIcon className="w-6 h-6 shrink-0" aria-hidden="true" />
            未入金の住戸はありません
          </p>
        ) : (
          <>
            <LevelFilter
              units={dues.unpaid}
              level={level}
              onChange={setLevel}
            />
            <UnpaidList units={shown} currentMonth={dues.currentMonth} />
            <p className="text-base text-gray-600">
              「国の目安」は、
              <a
                href="https://www.mlit.go.jp/jutakukentiku/house/content/002048165.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="text-ops-strong underline"
              >
                マンション標準管理規約
              </a>
              の督促の順番です。実際の対応は、組合の決まりに合わせてください。
            </p>
          </>
        )}
      </section>
      {dues.trend.length > 0 && (
        <section className="flex flex-col gap-4">
          <GroupTitle icon={ChartBarIcon}>未入金の住戸数の動き</GroupTitle>
          <TrendChart trend={dues.trend} />
          <p className="text-base text-gray-600">
            それぞれの月の引落が終わった時点の数です。そのあと入金があった住戸は、上の一覧には出ません。
          </p>
        </section>
      )}
    </div>
  );
}

function ResultNote({ dues }: Readonly<{ dues: DuesStatus }>) {
  const latest = latestResultMonth(dues.months);
  const waiting = monthsInProgress(dues.months, dues.currentMonth).filter(
    (m) => m.count > 0 && !m.hasResult
  );
  return (
    <p className="flex items-start gap-2 rounded-2xl border border-slate-300 bg-white p-4 text-base">
      <ClockIcon className="w-6 h-6 shrink-0 text-ops" aria-hidden="true" />
      <span>
        {latest
          ? `${longMonth(latest.month)}の引落の結果まで入っています。`
          : '引落の結果は、まだ入っていません。'}
        {waiting.length > 0 &&
          `${waiting.map((m) => shortMonth(m.month)).join('・')}分は結果待ちなので、未入金に数えていません。`}
      </span>
    </p>
  );
}

function LevelFilter({
  units,
  level,
  onChange,
}: Readonly<{
  units: readonly UnpaidUnit[];
  level: UnpaidLevel | null;
  onChange: (level: UnpaidLevel | null) => void;
}>) {
  const options = [{ level: null, label: 'すべて', color: null }, ...LEVELS];
  return (
    <div
      role="group"
      aria-label="未入金の月数で絞り込む"
      className="grid grid-cols-2 lg:grid-cols-4 gap-3"
    >
      {options.map((option) => {
        const list = units.filter(
          (u) => option.level === null || unpaidLevel(u) === option.level
        );
        return (
          <button
            key={option.label}
            type="button"
            aria-pressed={level === option.level}
            onClick={() => onChange(option.level)}
            className={`text-left rounded-2xl border-2 bg-white p-4 ${
              level === option.level
                ? 'border-ops'
                : 'border-slate-200 hover:border-slate-400'
            }`}
          >
            <span className="flex items-center gap-2 text-base text-gray-700">
              {option.color && <Swatch color={option.color} />}
              {option.label}
            </span>
            <span className="block text-2xl font-bold">{list.length}戸</span>
            <span className="block text-base text-gray-600">
              {formatAmount(list.reduce((sum, u) => sum + u.amount, 0))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

const BADGE: Record<UnpaidLevel, string> = {
  1: 'bg-slate-100 border-slate-300',
  2: 'bg-amber-50 text-amber-900 border-amber-400',
  3: 'bg-red-50 text-red-800 border-red-300',
};
const COLUMNS = 'md:grid-cols-[1.5fr_1.3fr_1fr_1fr_1.4fr]';

/** 未入金の住戸の一覧。パソコンでは表の形、スマホでは 1 戸ずつの枠にする */
function UnpaidList({
  units,
  currentMonth,
}: Readonly<{ units: readonly UnpaidUnit[]; currentMonth: string }>) {
  if (units.length === 0) {
    return (
      <p className="rounded-2xl border border-slate-300 bg-white p-4 text-base">
        この月数の住戸はありません
      </p>
    );
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white">
      <div
        aria-hidden="true"
        className={`hidden md:grid ${COLUMNS} gap-4 bg-slate-50 border-b border-slate-200 px-5 py-3 text-base font-bold text-gray-700`}
      >
        <span>住戸</span>
        <span>未入金の月</span>
        <span className="text-right">金額</span>
        <span>前回の結果</span>
        <span>国の目安</span>
      </div>
      <ul className="divide-y divide-slate-200">
        {units.map((unit) => (
          <li
            key={unit.key}
            className={`grid grid-cols-2 ${COLUMNS} gap-x-4 gap-y-1 px-4 md:px-5 py-4 text-base md:items-center`}
          >
            <span>
              <span className="block text-lg font-bold leading-snug">
                {unitLabel(unit.propertyName)}
              </span>
              <span className="text-gray-600">
                {personName(unit.member, unit.propertyName, unit.fullName)}
              </span>
            </span>
            <span className="text-right md:text-left">
              <span
                className={`inline-block rounded-lg border px-2 py-0.5 font-bold ${BADGE[unpaidLevel(unit)]}`}
              >
                {unit.months.length}か月分
              </span>
              <span className="block text-gray-600">
                {unpaidMonthsLabel(unit.months, currentMonth)}
              </span>
            </span>
            <span className="md:text-right text-lg font-bold tabular-nums">
              {formatAmount(unit.amount)}
            </span>
            <span className="text-right md:text-left">
              {unit.result || '振替の記録なし'}
            </span>
            <span className="col-span-2 md:col-span-1 text-gray-700">
              <span className="md:sr-only">国の目安: </span>
              {guidelineStep(unit.months.length)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function unitLabel(propertyName: string): string {
  const { building, room } = splitPropertyName(propertyName);
  return building ? `${building}号棟 ${room}号室` : '住戸が分かりません';
}

function Swatch({ color }: Readonly<{ color: string }>) {
  return (
    <span
      aria-hidden="true"
      className="w-3 h-3 rounded-sm shrink-0"
      style={{ background: color }}
    />
  );
}

const BAR_AREA = 160;

function TrendChart({ trend }: Readonly<{ trend: readonly UnpaidTrend[] }>) {
  const total = (t: UnpaidTrend) => t.one + t.two + t.threeOrMore;
  const max = Math.max(1, ...trend.map(total));
  const counts = (t: UnpaidTrend) => [t.one, t.two, t.threeOrMore];
  return (
    <div className="max-w-2xl rounded-2xl border border-slate-300 bg-white p-4 sm:p-5">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 mb-4 text-base text-gray-700">
        {LEVELS.map(({ label, color }) => (
          <li key={label} className="flex items-center gap-2">
            <Swatch color={color} />
            {label}
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto [direction:rtl]">
        <ol
          className="flex [direction:ltr]"
          style={{ minWidth: `${trend.length * 2.75}rem` }}
        >
          {trend.map((t) => {
            const detail = LEVELS.map(
              ({ label }, i) => `${label} ${counts(t)[i]}戸`
            ).join('・');
            return (
              <li
                key={t.month}
                title={`${longMonth(t.month)}: ${detail}`}
                className="flex-1 min-w-0 flex flex-col items-center"
              >
                <span className="w-full h-52 flex flex-col items-center justify-end border-b border-slate-300">
                  <span className="text-base font-bold mb-1">{total(t)}戸</span>
                  <span className="sr-only">（{detail}）</span>
                  <span
                    aria-hidden="true"
                    className="w-7 flex flex-col gap-0.5 rounded-t overflow-hidden"
                  >
                    {LEVELS.map(({ level, color }, i) =>
                      counts(t)[i] > 0 ? (
                        <span
                          key={level}
                          style={{
                            height: (counts(t)[i] / max) * BAR_AREA,
                            background: color,
                          }}
                        />
                      ) : null
                    )}
                  </span>
                </span>
                <span className="pt-1 text-sm text-gray-600">
                  {shortMonth(t.month)}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
