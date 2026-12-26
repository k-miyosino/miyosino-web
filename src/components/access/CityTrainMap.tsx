import { KuraIcon, mapColors, TrainIcon } from './MapParts';
import { accessData } from './data';

const { toCity } = accessData.train;

// 左の列は乗りかえなしの行き先、右は池袋方面
const stops = [
  { ...toCity.kawagoe, x: 40, y: 66 },
  { ...toCity.shinjukuSanchome, x: 40, y: 268 },
  { ...toCity.shibuya, x: 40, y: 342 },
  { ...toCity.yokohama, x: 40, y: 430 },
  { ...toCity.ikebukuro, x: 236, y: 230 },
  { ...toCity.shinjuku, x: 236, y: 330 },
  { ...toCity.tokyo, x: 236, y: 430 },
];

/** 鶴ヶ島駅から都心・横浜への路線と時間の図 */
export function CityTrainMap({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 -70 400 550"
      className={className}
      role="img"
      aria-label={`鶴ヶ島駅からの時間の目安。${stops
        .map((s) => `${s.destination}まで${s.time}（${s.route}）`)
        .join('、')}`}
    >
      {/* 池袋からの乗りかえ */}
      <path
        d="M236 230 V330 M236 230 H216 Q206 230 206 242 V418 Q206 430 218 430 H236"
        fill="none"
        stroke={mapColors.road}
        strokeWidth={6}
        strokeDasharray="10 6"
      />
      {/* 東武東上線 */}
      <path
        d="M40 -20 V160 L110 230 H236"
        fill="none"
        stroke={mapColors.blue}
        strokeWidth={9}
        strokeLinejoin="round"
      />
      {/* 副都心線・東急東横線への直通 */}
      <path
        d="M40 160 V430"
        fill="none"
        stroke={mapColors.green}
        strokeWidth={9}
      />

      <TrainIcon x={290} y={-12} />
      <KuraIcon x={200} y={86} />
      <text x={236} y={80} fontSize={16} fill={mapColors.sub}>
        小江戸の町並み
      </text>
      <circle
        cx={40}
        cy={-20}
        r={13}
        fill="#ffffff"
        stroke={mapColors.blue}
        strokeWidth={6}
      />
      <text x={64} y={-12} fontSize={24} fontWeight={700} fill={mapColors.ink}>
        鶴ヶ島駅
      </text>
      <text x={56} y={122} fontSize={17} fontWeight={700} fill={mapColors.blue}>
        東武東上線
      </text>
      <circle
        cx={40}
        cy={160}
        r={8}
        fill="#ffffff"
        stroke={mapColors.sub}
        strokeWidth={4}
      />
      <text x={58} y={158} fontSize={17} fill={mapColors.sub}>
        和光市
      </text>
      <text
        x={52}
        y={237}
        fontSize={16}
        fontWeight={700}
        fill={mapColors.green}
      >
        直通
      </text>

      {stops.map((s) => (
        <g key={s.destination}>
          <circle
            cx={s.x}
            cy={s.y}
            r={10}
            fill="#ffffff"
            stroke={mapColors.ink}
            strokeWidth={5}
          />
          <text
            x={s.x + 20}
            y={s.y - 4}
            fontSize={18}
            fontWeight={700}
            fill={mapColors.ink}
          >
            {s.destination}
          </text>
          <text
            x={s.x + 20}
            y={s.y + 20}
            fontSize={22}
            fontWeight={700}
            fill={mapColors.green}
          >
            {s.time}
          </text>
        </g>
      ))}
      <text x={56} y={386} fontSize={16} fill={mapColors.sub}>
        東急東横線へ直通
      </text>
      <text x={256} y={278} fontSize={16} fill={mapColors.sub}>
        池袋で乗りかえ
      </text>
      <text x={256} y={372} fontSize={16} fill={mapColors.sub}>
        JR線
      </text>
      <text x={256} y={472} fontSize={16} fill={mapColors.sub}>
        丸ノ内線
      </text>
    </svg>
  );
}
