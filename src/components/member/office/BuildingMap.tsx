'use client';

import { BUILDING_SHAPES, MAP_HEIGHT, MAP_WIDTH } from './buildingLayout';

interface Props {
  /** 台帳にある号棟（ここにない棟は灰色にして押せなくする） */
  available: string[];
  /** 選んでいる号棟 */
  selected: string | null;
  onSelect: (building: string) => void;
  /** 印を付ける号棟（所有の記録が重なっているなど。赤い枠にする） */
  flagged?: string[];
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
}: Readonly<Props>) {
  const availableSet = new Set(available);
  const flaggedSet = new Set(flagged);

  return (
    <svg
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      className="w-full h-auto bg-green-50 border border-gray-300 rounded-2xl"
      role="group"
      aria-label="団地の配置図。棟を押して号棟を選ぶ"
    >
      {/* 団地の外まわりと、真ん中の輪の道（位置の目安） */}
      <rect
        x={62}
        y={78}
        width={772}
        height={530}
        rx={18}
        className="fill-green-100 stroke-gray-400"
        strokeWidth={2}
      />
      <path
        d="M 300 172 L 540 172 L 612 244 L 612 430 L 556 500 L 300 500 Q 266 500 266 466 L 266 206 Q 266 172 300 172 Z"
        className="fill-none stroke-amber-200"
        strokeWidth={14}
        strokeLinejoin="round"
      />
      <path
        d="M 412 86 L 412 172 M 266 284 L 62 284 M 266 380 L 120 380 M 612 318 L 834 318 M 612 404 L 834 404 M 572 500 L 572 608"
        className="fill-none stroke-amber-200"
        strokeWidth={12}
      />

      {BUILDING_SHAPES.map((shape) => {
        const enabled = availableSet.has(shape.building);
        const active = shape.building === selected;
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
          if (enabled) onSelect(shape.building);
        };
        return (
          <g
            key={shape.building}
            role="button"
            tabIndex={enabled ? 0 : -1}
            aria-label={`${shape.building}号棟${enabled ? '' : '（台帳にない）'}`}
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
