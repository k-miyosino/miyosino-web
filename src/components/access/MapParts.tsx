// アクセスの図（SVG）で共通に使う部品。画像ファイルを使わず SVG で描く

/** 図の中の色 */
export const mapColors = {
  ink: '#111827',
  sub: '#4b5563',
  green: '#15803d',
  blue: '#1d4ed8',
  road: '#94a3b8',
};

type PartProps = { x: number; y: number };

/** 団地の建物と木（基準は下辺の中央） */
export function DanchiIcon({ x, y }: PartProps) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx={-46} cy={-16} r={13} fill="#86efac" />
      <rect x={-48} y={-8} width={4} height={8} fill="#a16207" />
      <circle cx={47} cy={-14} r={11} fill="#86efac" />
      <rect x={45} y={-7} width={4} height={7} fill="#a16207" />
      {[
        { bx: -34, h: 46 },
        { bx: 2, h: 36 },
      ].map(({ bx, h }) => (
        <g key={bx}>
          <rect
            x={bx}
            y={-h}
            width={32}
            height={h}
            rx={2}
            fill="#ffffff"
            stroke={mapColors.green}
            strokeWidth={2}
          />
          {Array.from({ length: h > 40 ? 9 : 6 }, (_, i) => (
            <rect
              key={i}
              x={bx + 5 + (i % 3) * 8}
              y={-h + 7 + Math.floor(i / 3) * 12}
              width={6}
              height={6}
              fill="#bbf7d0"
            />
          ))}
        </g>
      ))}
    </g>
  );
}

/** 横から見た電車（基準は下辺の中央） */
export function TrainIcon({ x, y }: PartProps) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        x={-42}
        y={-34}
        width={84}
        height={28}
        rx={7}
        fill="#ffffff"
        stroke={mapColors.blue}
        strokeWidth={2.5}
      />
      <rect x={-41} y={-16} width={82} height={5} fill={mapColors.blue} />
      {[-34, -16, 2, 20].map((wx) => (
        <rect
          key={wx}
          x={wx}
          y={-29}
          width={13}
          height={9}
          rx={2}
          fill="#bfdbfe"
        />
      ))}
      {[-28, -14, 14, 28].map((cx) => (
        <circle key={cx} cx={cx} cy={-4} r={4} fill={mapColors.sub} />
      ))}
    </g>
  );
}

/** 横から見たバス（基準は下辺の中央） */
export function BusIcon({ x, y }: PartProps) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-27} y={-32} width={54} height={27} rx={5} fill="#f59e0b" />
      {[-22, -9, 4].map((wx) => (
        <rect
          key={wx}
          x={wx}
          y={-27}
          width={10}
          height={10}
          rx={1.5}
          fill="#ffffff"
        />
      ))}
      <rect x={17} y={-27} width={7} height={18} rx={1.5} fill="#ffffff" />
      <circle cx={-14} cy={-5} r={5} fill={mapColors.ink} />
      <circle cx={13} cy={-5} r={5} fill={mapColors.ink} />
    </g>
  );
}

/** 横から見た乗用車（基準は下辺の中央） */
export function CarIcon({ x, y }: PartProps) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M-24 -6 v-8 q0 -4 5 -4 l5 0 l7 -9 h14 l8 9 l5 1 q4 1 4 5 v6 z"
        fill="#dc2626"
      />
      <path d="M-9 -18 l5 -6 h5 v6 z M4 -18 v-6 h2 l5 6 z" fill="#ffffff" />
      <circle cx={-13} cy={-5} r={5} fill={mapColors.ink} />
      <circle cx={12} cy={-5} r={5} fill={mapColors.ink} />
    </g>
  );
}

/** 所要時間を目立たせる札（基準は中央） */
export function TimeBadge({
  x,
  y,
  label,
  width = 84,
}: PartProps & { label: string; width?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        x={-width / 2}
        y={-15}
        width={width}
        height={30}
        rx={15}
        fill={mapColors.green}
      />
      <text
        y={7}
        textAnchor="middle"
        fontSize={19}
        fontWeight={700}
        fill="#ffffff"
      >
        {label}
      </text>
    </g>
  );
}

/** 川越の蔵造りの建物（基準は下辺の中央） */
export function KuraIcon({ x, y }: PartProps) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-20} y={-32} width={40} height={32} fill="#374151" />
      <path d="M-27 -31 L-16 -46 H16 L27 -31 z" fill={mapColors.ink} />
      <rect x={-17} y={-49} width={34} height={4} rx={2} fill="#6b7280" />
      {[-13, 3].map((wx) => (
        <rect key={wx} x={wx} y={-27} width={10} height={8} fill="#fef3c7" />
      ))}
      <rect x={-24} y={-16} width={48} height={4} fill="#6b7280" />
      <rect x={-13} y={-10} width={26} height={10} fill="#fef3c7" />
    </g>
  );
}
