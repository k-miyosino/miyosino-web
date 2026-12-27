'use client';

import {
  BUILDING_SHAPES,
  MAP_HEIGHT,
  MAP_WIDTH,
  buildingKey,
} from './buildingLayout';
import MapBackground from './MapBackground';

interface Props {
  /** 台帳にある号棟（ここにない棟は灰色にして押せなくする。'01' と '1' は同じ号棟とみなす） */
  available: string[];
  /** 選んでいる号棟 */
  selected: string | null;
  onSelect: (building: string) => void;
  /** 印を付ける号棟（所有の記録が重なっているなど。赤い枠にする） */
  flagged?: string[];
  /** 押せない棟の読み上げに添えることば */
  unavailableNote?: string;
}

/**
 * 団地の配置図で号棟を選ぶ（事務員専用ページ）。棟を押すと選ぶ。
 * 棟の位置は団地の配置図（全体図）に合わせたもの（buildingLayout.ts）。
 * 各棟はボタンなので、キーボード（Tab・Enter）でも選べる
 */
export default function BuildingMap({
  available,
  selected,
  onSelect,
  flagged = [],
  unavailableNote = '台帳にない',
}: Readonly<Props>) {
  // 配置図の号棟（'1'）から、台帳の号棟の書き方（'01' など）を引けるようにする。選んだときは台帳の書き方で返す
  const availableByKey = new Map(available.map((b) => [buildingKey(b), b]));
  const flaggedSet = new Set(flagged.map(buildingKey));
  const selectedKey = selected === null ? null : buildingKey(selected);

  return (
    <svg
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      className="w-full h-auto bg-green-50 border border-gray-300 rounded-2xl"
      role="group"
      aria-label="団地の配置図。棟を押して号棟を選ぶ"
    >
      <MapBackground />

      {BUILDING_SHAPES.map((shape) => {
        const original = availableByKey.get(shape.building);
        const enabled = original !== undefined;
        const active = shape.building === selectedKey;
        const cx = shape.x + shape.width / 2;
        const cy = shape.y + shape.height / 2;
        const fill = active
          ? 'fill-blue-700'
          : enabled
            ? 'fill-white group-hover:fill-blue-100'
            : 'fill-gray-200';
        const stroke = flaggedSet.has(shape.building)
          ? 'stroke-red-600'
          : active
            ? 'stroke-blue-900'
            : 'stroke-gray-500';
        const select = () => {
          if (original !== undefined) onSelect(original);
        };
        return (
          <g
            key={shape.building}
            role="button"
            tabIndex={enabled ? 0 : -1}
            aria-label={`${shape.building}号棟${enabled ? '' : `（${unavailableNote}）`}`}
            aria-pressed={active}
            aria-disabled={!enabled}
            onClick={select}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                select();
              }
            }}
            className={`group outline-none focus-visible:[&>rect]:stroke-blue-500 ${
              enabled ? 'cursor-pointer' : 'cursor-not-allowed'
            }`}
            transform={
              shape.rotate ? `rotate(${shape.rotate} ${cx} ${cy})` : undefined
            }
          >
            <rect
              x={shape.x}
              y={shape.y}
              width={shape.width}
              height={shape.height}
              rx={4}
              className={`${fill} ${stroke}`}
              strokeWidth={flaggedSet.has(shape.building) || active ? 3 : 1.5}
            />
            <text
              x={cx}
              y={cy}
              textAnchor="middle"
              dominantBaseline="central"
              transform={
                shape.rotate
                  ? `rotate(${-shape.rotate} ${cx} ${cy})`
                  : undefined
              }
              className={`text-[20px] font-bold select-none pointer-events-none ${
                active
                  ? 'fill-white'
                  : enabled
                    ? 'fill-gray-900'
                    : 'fill-gray-400'
              }`}
            >
              {shape.building}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
