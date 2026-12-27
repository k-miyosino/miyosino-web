'use client';

import BuildingMap from './BuildingMap';
import ChoiceButton from './ChoiceButton';

interface Props {
  /** 選べる号棟（台帳の書き方。ここにない棟は配置図で灰色にして押せなくする） */
  buildings: string[];
  /** 選んでいる号棟 */
  selected: string | null;
  onSelect: (building: string) => void;
  /** 印を付ける号棟（所有の記録が重なっているなど。配置図で赤い枠にする） */
  flagged?: string[];
  /** 「号棟（配置図の棟を押す）・ いま ○号棟」の見出しを出す */
  showLabel?: boolean;
  /** 配置図の押せない棟の読み上げに添えることば（既定は「台帳にない」） */
  unavailableNote?: string;
}

/**
 * 号棟を選ぶ（事務員専用ページ）。団地の配置図で棟を押すか、たたんである号棟の番号の一覧から選ぶ。
 * 住戸と組合員の一覧・駐車場の契約の一覧・号棟と部屋を選ぶ部品（UnitPicker）で使う
 */
export default function BuildingPicker({
  buildings,
  selected,
  onSelect,
  flagged,
  showLabel = false,
  unavailableNote,
}: Readonly<Props>) {
  return (
    <div className="flex flex-col gap-2">
      {showLabel && (
        <span className="text-lg font-medium">
          号棟（配置図の棟を押す）
          {selected && (
            <span className="ml-2 font-bold">・ いま {selected}号棟</span>
          )}
        </span>
      )}
      <BuildingMap
        available={buildings}
        selected={selected}
        flagged={flagged}
        unavailableNote={unavailableNote}
        onSelect={onSelect}
      />
      <details className="text-base">
        <summary className="cursor-pointer text-blue-700 font-medium min-h-11 flex items-center">
          号棟の番号の一覧から選ぶ
        </summary>
        <fieldset className="flex flex-wrap gap-2 mt-2 p-0 border-0 min-w-0">
          <legend className="sr-only">号棟を選ぶ</legend>
          {buildings.map((building) => (
            <ChoiceButton
              key={building}
              selected={building === selected}
              onClick={() => onSelect(building)}
            >
              {building}号棟
            </ChoiceButton>
          ))}
        </fieldset>
      </details>
    </div>
  );
}
