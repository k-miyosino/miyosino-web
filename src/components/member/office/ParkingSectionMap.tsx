'use client';

import { ParkingSection } from '@/types/office';
import { BUILDING_SHAPES, MAP_HEIGHT, MAP_WIDTH } from './buildingLayout';
import MapBackground from './MapBackground';

interface Props {
  /** M_駐車区画（地図の位置がないものは描かない） */
  sections: ParkingSection[];
  /** 予約できる駐車場がある区画（ここにない区画は灰色にして押せなくする） */
  available: string[];
  /** 選んでいる区画（null ならすべて） */
  selected: string | null;
  onSelect: (section: string) => void;
  /** 押せない区画の読み上げに添えることば（既定は予約の画面向け） */
  unavailableNote?: string;
}

/**
 * 団地の配置図で駐車場の区画を選ぶ（来客用・臨時駐車場の予約。OFFICE.md 0-9-4）。
 * 棟は位置の目安として灰色で描き、区画を押せるようにする。各区画はボタンなので、キーボード（Tab・Enter）でも選べる
 */
export default function ParkingSectionMap({
  sections,
  available,
  selected,
  onSelect,
  unavailableNote = '予約できる駐車場がない',
}: Readonly<Props>) {
  const availableSet = new Set(available);
  return (
    <fieldset className="m-0 p-0 border-0 min-w-0">
      <legend className="sr-only">
        団地の配置図。駐車場の区画を押して選ぶ
      </legend>
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        className="w-full h-auto bg-green-50 border border-gray-300 rounded-2xl"
      >
        <MapBackground />

        {/* 棟（位置の目安。押せない） */}
        <g aria-hidden="true">
          {BUILDING_SHAPES.map((shape) => {
            const cx = shape.x + shape.width / 2;
            const cy = shape.y + shape.height / 2;
            return (
              <g
                key={shape.building}
                transform={
                  shape.rotate
                    ? `rotate(${shape.rotate} ${cx} ${cy})`
                    : undefined
                }
              >
                <rect
                  x={shape.x}
                  y={shape.y}
                  width={shape.width}
                  height={shape.height}
                  rx={4}
                  className="fill-gray-100 stroke-gray-300"
                  strokeWidth={1}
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
                  className="text-[13px] fill-gray-400 select-none"
                >
                  {shape.building}
                </text>
              </g>
            );
          })}
        </g>

        {sections.map((section) => {
          if (!section.map) return null;
          const { x, y, width, height } = section.map;
          const enabled = availableSet.has(section.section);
          const active = section.section === selected;
          const style = sectionStyle(active, enabled);
          const select = () => {
            if (enabled) onSelect(section.section);
          };
          // 区画の名前は、細長い区画でも読めるよう、区画の中心に枠付きの札で出す
          const cx = x + width / 2;
          const cy = y + height / 2;
          const labelWidth = Math.max(26, section.section.length * 20 + 10);
          const note = enabled ? '' : '（' + unavailableNote + '）';
          return (
            <g
              key={section.section}
              role="button"
              tabIndex={enabled ? 0 : -1}
              aria-label={`区画 ${section.section}${note}`}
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
            >
              <rect
                x={x}
                y={y}
                width={width}
                height={height}
                rx={3}
                className={`${style.fill} ${active ? 'stroke-orange-900' : 'stroke-orange-700'}`}
                strokeWidth={active ? 3 : 1.5}
              />
              <rect
                x={cx - labelWidth / 2}
                y={cy - 13}
                width={labelWidth}
                height={26}
                rx={6}
                className={style.label}
                strokeWidth={1.5}
              />
              <text
                x={cx}
                y={cy}
                textAnchor="middle"
                dominantBaseline="central"
                className={`text-[18px] font-bold select-none pointer-events-none ${style.text}`}
              >
                {section.section}
              </text>
            </g>
          );
        })}
      </svg>
    </fieldset>
  );
}

/** 区画の色（選んでいる・押せる・押せない） */
function sectionStyle(
  active: boolean,
  enabled: boolean
): { fill: string; label: string; text: string } {
  if (active) {
    return {
      fill: 'fill-orange-600',
      label: 'fill-orange-800',
      text: 'fill-white',
    };
  }
  if (enabled) {
    return {
      fill: 'fill-orange-200 group-hover:fill-orange-300',
      label: 'fill-white stroke-orange-700',
      text: 'fill-gray-900',
    };
  }
  return {
    fill: 'fill-gray-200',
    label: 'fill-white stroke-gray-400',
    text: 'fill-gray-400',
  };
}
