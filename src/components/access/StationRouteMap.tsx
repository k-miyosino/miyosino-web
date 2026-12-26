import {
  BusIcon,
  DanchiIcon,
  mapColors,
  TimeBadge,
  TrainIcon,
} from './MapParts';
import { accessData } from './data';

/** 鶴ヶ島駅からバスで団地に着くまでの図 */
export function StationRouteMap({ className }: { className?: string }) {
  const { station, bus } = accessData.train;
  return (
    <svg
      viewBox="0 0 400 300"
      className={className}
      role="img"
      aria-label={`${station.line}${station.name}の${station.exit}からバスで${bus.time}、川鶴センターで降りると団地に着くことを表した図`}
    >
      {/* 線路と駅 */}
      <line
        x1={0}
        y1={64}
        x2={400}
        y2={64}
        stroke={mapColors.blue}
        strokeWidth={6}
      />
      <line
        x1={0}
        y1={64}
        x2={400}
        y2={64}
        stroke="#ffffff"
        strokeWidth={2}
        strokeDasharray="10 10"
      />
      <TrainIcon x={90} y={61} />
      <text x={12} y={90} fontSize={17} fill={mapColors.blue} fontWeight={700}>
        {station.line}
      </text>
      <rect
        x={218}
        y={42}
        width={150}
        height={44}
        rx={8}
        fill="#ffffff"
        stroke={mapColors.blue}
        strokeWidth={3}
      />
      <text
        x={293}
        y={71}
        textAnchor="middle"
        fontSize={20}
        fontWeight={700}
        fill={mapColors.ink}
      >
        {station.name}
      </text>
      <text x={308} y={108} fontSize={17} fill={mapColors.sub}>
        {station.exit}
      </text>

      {/* バスの道 */}
      <path
        d="M293 88 V150 Q293 174 269 174 H150 Q126 174 126 198 V214"
        fill="none"
        stroke="#cbd5e1"
        strokeWidth={14}
      />
      <path
        d="M293 88 V150 Q293 174 269 174 H150 Q126 174 126 198 V214"
        fill="none"
        stroke="#ffffff"
        strokeWidth={2}
        strokeDasharray="8 7"
      />
      <BusIcon x={210} y={173} />
      <TimeBadge x={210} y={118} label={bus.time} />
      <text x={294} y={178} fontSize={17} fontWeight={700} fill={mapColors.ink}>
        <tspan x={294}>「川鶴団地」</tspan>
        <tspan x={302} dy={19}>
          行きバス
        </tspan>
      </text>

      {/* バス停と団地 */}
      <circle
        cx={126}
        cy={216}
        r={9}
        fill="#ffffff"
        stroke="#d97706"
        strokeWidth={5}
      />
      <text x={4} y={204} fontSize={17} fontWeight={700} fill={mapColors.ink}>
        川鶴センター
      </text>
      <text x={4} y={223} fontSize={16} fill={mapColors.sub}>
        で下車
      </text>
      <DanchiIcon x={210} y={268} />
      <text
        x={210}
        y={291}
        textAnchor="middle"
        fontSize={19}
        fontWeight={700}
        fill={mapColors.green}
      >
        かわつる三芳野団地
      </text>
    </svg>
  );
}
