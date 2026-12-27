import { DuesMonth, UnpaidUnit } from '@/types/office';

/** 引落の状況（/ops/dues/）の、画面に出すことばと数の計算 */

/** 未入金の月数の区分。3 は 3 か月分以上 */
export type UnpaidLevel = 1 | 2 | 3;

export const LEVELS: readonly {
  level: UnpaidLevel;
  label: string;
  /** グラフの色。多いほど濃い */
  color: string;
}[] = [
  { level: 1, label: '1か月分', color: '#7cb0f5' },
  { level: 2, label: '2か月分', color: '#2f6fdb' },
  { level: 3, label: '3か月分以上', color: '#173a86' },
];

export function unpaidLevel(unit: UnpaidUnit): UnpaidLevel {
  if (unit.months.length >= 3) return 3;
  return unit.months.length === 2 ? 2 : 1;
}

/**
 * 国のマンション標準管理規約（単棟型）別添3 の、督促の順番。5 か月目の内容証明まで載っている。
 * そのあとは同じ規約の第 60 条（理事会の決議で訴訟などができる）に沿って、理事会の相談を出す
 */
const GUIDELINE = [
  '電話・お知らせ文',
  '電話・請求書',
  '電話・催告書',
  '電話・書面・訪問',
  '内容証明郵便',
];

export function guidelineStep(monthCount: number): string {
  return GUIDELINE[monthCount - 1] ?? '法的な対応を理事会で相談';
}

export function formatAmount(value: number): string {
  return `${value.toLocaleString('ja-JP')}円`;
}

/** 「2027-06」を「6月」に */
export function shortMonth(month: string): string {
  return `${Number(month.slice(5, 7))}月`;
}

/** 「2027-06」を「2027年6月分」に */
export function longMonth(month: string): string {
  return `${month.slice(0, 4)}年${shortMonth(month)}分`;
}

/** 「2027-06-30」を「6月30日」に */
export function shortDate(date: string): string {
  return `${shortMonth(date)}${Number(date.slice(8, 10))}日`;
}

const monthNumber = (month: string): number =>
  Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7));

/**
 * 未入金の月のことば。続いていれば「2月〜6月分」、とびとびなら「2月・5月分」。
 * 今年でない月には年を付ける
 */
export function unpaidMonthsLabel(
  months: readonly string[],
  currentMonth: string
): string {
  const name = (month: string) =>
    month.slice(0, 4) === currentMonth.slice(0, 4)
      ? shortMonth(month)
      : `${month.slice(0, 4)}年${shortMonth(month)}`;
  const first = months[0];
  const last = months[months.length - 1];
  if (!first || !last) return '';
  const continuous =
    monthNumber(last) - monthNumber(first) === months.length - 1;
  if (months.length >= 2 && continuous)
    return `${name(first)}〜${name(last)}分`;
  return `${months.map(name).join('・')}分`;
}

/** 入金の割合（%。小数 1 桁）。1 円でも足りなければ 100 にしない */
export function paidRate(month: DuesMonth): number {
  if (month.billed <= 0) return 0;
  const rate = Math.floor((month.paid / month.billed) * 1000) / 10;
  return Math.min(rate, 100);
}

/** 進み具合を出す月: 今月と、請求したのに引落の結果がまだの月 */
export function monthsInProgress(
  months: readonly DuesMonth[],
  currentMonth: string
): DuesMonth[] {
  const latest = latestResultMonth(months);
  return months.filter(
    (m) =>
      m.month === currentMonth ||
      (m.count > 0 && !m.hasResult && (!latest || m.month > latest.month))
  );
}

/** 引落の結果が入っている、いちばん新しい月 */
export function latestResultMonth(
  months: readonly DuesMonth[]
): DuesMonth | undefined {
  return months.filter((m) => m.hasResult).at(-1);
}

/** グラフの棒の上の数（万円）。大きい額は 1 万円単位、小さい額は 1,000 円単位 */
export function inManYen(value: number): string {
  return (value / 10000).toLocaleString('ja-JP', {
    maximumFractionDigits: value >= 1000000 ? 0 : 1,
  });
}
