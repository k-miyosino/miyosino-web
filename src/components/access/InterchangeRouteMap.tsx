import { CarIcon, DanchiIcon, mapColors, TimeBadge } from './MapParts';
import { accessData } from './data';

/** 最寄りの 2 つのインターチェンジと団地の位置関係の図 */
export function InterchangeRouteMap({ className }: { className?: string }) {
  const { kenO, kanetsu } = accessData.car.interchanges;
  return (
    <svg
      viewBox="0 0 400 320"
      className={className}
      role="img"
      aria-label={`団地まで、${kenO.road}の${kenO.name}から車で${kenO.time}、${kanetsu.road}の${kanetsu.name}から車で${kanetsu.time}であることを表した図`}
    >
      {/* 一般道 */}
      {[
        'M96 122 V226 Q96 250 120 250 H160',
        'M318 74 H372 V226 Q372 250 348 250 H250',
      ].map((d) => (
        <g key={d} fill="none">
          <path d={d} stroke="#cbd5e1" strokeWidth={14} />
          <path d={d} stroke="#ffffff" strokeWidth={2} strokeDasharray="8 7" />
        </g>
      ))}

      {/* 高速道路 */}
      <path d="M0 122 H400" stroke={mapColors.blue} strokeWidth={12} />
      <path d="M300 0 V206" stroke={mapColors.green} strokeWidth={12} />
      <text x={8} y={110} fontSize={16} fontWeight={700} fill={mapColors.blue}>
        {kenO.road}
      </text>
      <text
        x={238}
        y={200}
        fontSize={16}
        fontWeight={700}
        fill={mapColors.green}
      >
        {kanetsu.road}
      </text>

      {/* インターチェンジ */}
      <circle
        cx={96}
        cy={122}
        r={12}
        fill="#ffffff"
        stroke={mapColors.blue}
        strokeWidth={6}
      />
      <text x={74} y={98} fontSize={18} fontWeight={700} fill={mapColors.ink}>
        {kenO.name}
      </text>
      <circle
        cx={300}
        cy={74}
        r={12}
        fill="#ffffff"
        stroke={mapColors.green}
        strokeWidth={6}
      />
      <text
        x={280}
        y={56}
        textAnchor="end"
        fontSize={18}
        fontWeight={700}
        fill={mapColors.ink}
      >
        {kanetsu.name}
      </text>

      <TimeBadge x={96} y={176} label={kenO.time} />
      <TimeBadge x={354} y={176} label={kanetsu.time} />
      <CarIcon x={124} y={249} />
      <CarIcon x={318} y={249} />

      <DanchiIcon x={205} y={274} />
      <text
        x={205}
        y={300}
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
