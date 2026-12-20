// 団地の紹介に添える、犬と猫のイラスト（画像ファイルを使わず SVG で描く）
const buildings = [
  { x: 52, y: 44, width: 84, height: 116, cols: 4, rows: 5 },
  { x: 178, y: 64, width: 92, height: 96, cols: 4, rows: 4 },
];

function BuildingWindows({
  x,
  y,
  width,
  height,
  cols,
  rows,
}: (typeof buildings)[number]) {
  const gapX = width / cols;
  const gapY = (height - 12) / rows;
  return (
    <>
      {Array.from({ length: rows * cols }, (_, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        return (
          <rect
            key={i}
            x={x + col * gapX + gapX / 2 - 5}
            y={y + 10 + row * gapY}
            width={10}
            height={8}
            rx={1.5}
            fill="#ffffff"
          />
        );
      })}
    </>
  );
}

export function PetIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 220"
      className={className}
      role="img"
      aria-label="団地の前でくつろぐ犬と猫のイラスト"
    >
      {/* 背景 */}
      <circle cx="160" cy="118" r="104" fill="#ecfdf5" />

      {/* 建物 */}
      {buildings.map((b) => (
        <g key={b.x}>
          <rect
            x={b.x}
            y={b.y}
            width={b.width}
            height={b.height}
            rx={4}
            fill="#d1fae5"
            stroke="#a7f3d0"
            strokeWidth={2}
          />
          <BuildingWindows {...b} />
        </g>
      ))}

      {/* 木 */}
      <rect x="276" y="140" width="6" height="26" rx="2" fill="#a16207" />
      <circle cx="279" cy="130" r="20" fill="#86efac" />
      <rect x="34" y="146" width="5" height="20" rx="2" fill="#a16207" />
      <circle cx="36" cy="138" r="15" fill="#86efac" />

      {/* 芝生 */}
      <ellipse cx="160" cy="180" rx="148" ry="24" fill="#bbf7d0" />

      {/* 犬 */}
      <path
        d="M138 166 Q158 156 152 138"
        fill="none"
        stroke="#f4c58f"
        strokeWidth={8}
        strokeLinecap="round"
      />
      <ellipse cx="115" cy="160" rx="27" ry="25" fill="#f4c58f" />
      <ellipse cx="115" cy="166" rx="14" ry="15" fill="#fde7c8" />
      <rect x="99" y="168" width="11" height="22" rx="5.5" fill="#f4c58f" />
      <rect x="120" y="168" width="11" height="22" rx="5.5" fill="#f4c58f" />
      <circle cx="115" cy="122" r="23" fill="#f4c58f" />
      <ellipse
        cx="94"
        cy="121"
        rx="8"
        ry="15"
        fill="#c47f3e"
        transform="rotate(20 94 121)"
      />
      <ellipse
        cx="136"
        cy="121"
        rx="8"
        ry="15"
        fill="#c47f3e"
        transform="rotate(-20 136 121)"
      />
      <ellipse cx="115" cy="131" rx="11" ry="8" fill="#fde7c8" />
      <ellipse cx="115" cy="127" rx="4.5" ry="3.2" fill="#3f2a1d" />
      <circle cx="106" cy="116" r="2.8" fill="#3f2a1d" />
      <circle cx="124" cy="116" r="2.8" fill="#3f2a1d" />
      <path
        d="M110 133 Q115 138 120 133"
        fill="none"
        stroke="#3f2a1d"
        strokeWidth={1.8}
        strokeLinecap="round"
      />

      {/* 猫 */}
      <path
        d="M228 176 Q258 172 250 142"
        fill="none"
        stroke="#a8a29e"
        strokeWidth={7}
        strokeLinecap="round"
      />
      <ellipse cx="208" cy="162" rx="23" ry="25" fill="#a8a29e" />
      <ellipse cx="208" cy="168" rx="12" ry="14" fill="#e7e5e4" />
      <rect x="197" y="170" width="9" height="20" rx="4.5" fill="#a8a29e" />
      <rect x="210" y="170" width="9" height="20" rx="4.5" fill="#a8a29e" />
      <polygon points="190,122 193,98 206,112" fill="#a8a29e" />
      <polygon points="226,122 223,98 210,112" fill="#a8a29e" />
      <polygon points="194,116 195,104 202,111" fill="#fbcfe8" />
      <polygon points="222,116 221,104 214,111" fill="#fbcfe8" />
      <circle cx="208" cy="126" r="20" fill="#a8a29e" />
      <ellipse cx="201" cy="124" rx="2.4" ry="3.4" fill="#292524" />
      <ellipse cx="215" cy="124" rx="2.4" ry="3.4" fill="#292524" />
      <polygon points="205.5,131 210.5,131 208,134" fill="#f472b6" />
      <g stroke="#57534e" strokeWidth={1.2} strokeLinecap="round">
        <line x1="198" y1="133" x2="186" y2="131" />
        <line x1="198" y1="136" x2="187" y2="138" />
        <line x1="218" y1="133" x2="230" y2="131" />
        <line x1="218" y1="136" x2="229" y2="138" />
      </g>

      {/* ハート */}
      <path
        d="M161 102 C150 94 150 82 161 87 C172 82 172 94 161 102 Z"
        fill="#f87171"
      />

      {/* 足あと */}
      <g fill="#86efac">
        <circle cx="158" cy="196" r="4" />
        <circle cx="153" cy="190" r="1.8" />
        <circle cx="158" cy="188" r="1.8" />
        <circle cx="163" cy="190" r="1.8" />
        <circle cx="176" cy="204" r="4" />
        <circle cx="171" cy="198" r="1.8" />
        <circle cx="176" cy="196" r="1.8" />
        <circle cx="181" cy="198" r="1.8" />
      </g>
    </svg>
  );
}
