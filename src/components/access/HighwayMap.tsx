import { DanchiIcon, mapColors } from './MapParts';
import { accessData } from './data';

const { toArea } = accessData.car;

// 行き先の札（x, y は札の中央）と、道路の端の点
const areas = [
  { ...toArea.nagano, x: 62, y: 60, dot: [62, 92] },
  { ...toArea.niigata, x: 194, y: 36, dot: [194, 68] },
  { ...toArea.sendai, x: 334, y: 60, dot: [334, 92] },
  { ...toArea.karuizawa, x: 62, y: 190, dot: [100, 158] },
  { ...toArea.tokyo, x: 270, y: 372, dot: [250, 340] },
  { ...toArea.narita, x: 334, y: 264, dot: [334, 296] },
  { ...toArea.kawaguchiko, x: 66, y: 400, dot: [66, 368] },
  { ...toArea.enoshima, x: 170, y: 476, dot: [150, 444] },
];

const roadNames = [
  { name: '関越道', x: 200, y: 128, color: mapColors.green },
  { name: '上信越道', x: 108, y: 128, color: mapColors.sub },
  { name: '東北道', x: 344, y: 150, color: mapColors.sub },
  { name: '圏央道', x: 262, y: 212, color: mapColors.blue },
  { name: '中央道', x: 74, y: 340, color: mapColors.sub },
  { name: '外環道', x: 256, y: 331, color: mapColors.sub },
];

/** 高速道路を使った各地への時間の図 */
export function HighwayMap({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 510"
      className={className}
      role="img"
      aria-label={`団地から車での、道路が空いているときの時間の目安。${areas
        .map((a) => `${a.area}まで${a.time}`)
        .join('、')}`}
    >
      <g fill="none" strokeWidth={7} strokeLinejoin="round">
        {/* 圏央道・関越道から先の高速道路 */}
        <g stroke={mapColors.road}>
          <path d="M194 158 H100 L62 120 V92" />
          <path d="M334 222 V92" />
          <path d="M136 340 L108 368 H66" />
          <path d="M250 340 H334 V296" />
        </g>
        <path
          d="M194 68 V222 L250 296 V340"
          stroke={mapColors.green}
          strokeWidth={9}
        />
        <path
          d="M334 222 H194 L136 290 V430 L150 444"
          stroke={mapColors.blue}
          strokeWidth={9}
        />
      </g>

      {roadNames.map((r) => (
        <text
          key={r.name}
          x={r.x}
          y={r.y}
          fontSize={16}
          fontWeight={700}
          fill={r.color}
        >
          {r.name}
        </text>
      ))}

      {/* 団地 */}
      <circle cx={194} cy={236} r={44} fill="#dcfce7" />
      <DanchiIcon x={194} y={250} />
      <text
        x={194}
        y={269}
        textAnchor="middle"
        fontSize={16}
        fontWeight={700}
        fill={mapColors.green}
      >
        団地
      </text>

      {areas.map((a) => (
        <g key={a.area}>
          <rect
            x={a.x - 60}
            y={a.y - 25}
            width={120}
            height={50}
            rx={8}
            fill="#ffffff"
            stroke="#86efac"
            strokeWidth={2}
          />
          <text
            x={a.x}
            y={a.y - 5}
            textAnchor="middle"
            fontSize={15}
            fontWeight={700}
            fill={mapColors.ink}
          >
            {a.area}
          </text>
          <text
            x={a.x}
            y={a.y + 17}
            textAnchor="middle"
            fontSize={18}
            fontWeight={700}
            fill={mapColors.green}
          >
            {a.time}
          </text>
          <circle
            cx={a.dot[0]}
            cy={a.dot[1]}
            r={7}
            fill="#ffffff"
            stroke={mapColors.ink}
            strokeWidth={4}
          />
        </g>
      ))}
    </svg>
  );
}
