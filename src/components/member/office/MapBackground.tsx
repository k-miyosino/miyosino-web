import { RING_PATH, ROAD_PATH, WALKWAYS } from './buildingLayout';

/**
 * 団地の配置図の下地（外まわり・歩道・輪の道・外へ出る道）。
 * 号棟を選ぶ地図（BuildingMap）と、駐車場の区画を選ぶ地図（ParkingSectionMap）で使う
 */
export default function MapBackground() {
  return (
    <g aria-hidden="true">
      {/* 団地の外まわりと、真ん中の輪の道（位置の目安）。
          輪の右上の斜めの道は、斜めの棟と同じ 45 度で、42・41・40 号棟（内側）と 43・44 号棟（外側）のあいだを通る */}
      <rect
        x={62}
        y={78}
        width={772}
        height={530}
        rx={18}
        className="fill-green-100 stroke-gray-400"
        strokeWidth={2}
      />
      {/* 歩道・通路（全体図の黒い道）。目立たないよう、車の道の下にグレーで細く描く */}
      {WALKWAYS.map((points) => (
        <polyline
          key={points.join(',')}
          points={points.join(' ')}
          className="fill-none stroke-gray-400"
          strokeWidth={5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      <path
        d={RING_PATH}
        className="fill-none stroke-amber-200"
        strokeWidth={14}
        strokeLinejoin="round"
      />
      <path
        d={ROAD_PATH}
        className="fill-none stroke-amber-200"
        strokeWidth={12}
      />
    </g>
  );
}
