import { featuresSections } from './data';

const HAZARD_MAP_URL =
  'https://www.city.kawagoe.saitama.jp/kurashi/anshin/1001545/1001576/index.html';

type HazardLevel = 'none' | 'caution';

const hazardLevelStyles: Record<
  HazardLevel,
  { badge: string; border: string }
> = {
  none: {
    badge: 'bg-green-100 text-green-800 ring-green-200',
    border: 'border-green-500',
  },
  caution: {
    badge: 'bg-amber-100 text-amber-800 ring-amber-200',
    border: 'border-amber-400',
  },
};

interface HazardRisk {
  type: string;
  level: HazardLevel;
  result: string;
  description: string;
  premise?: string;
}

// 団地の場所での想定（川越市のハザードマップで確かめた結果）。
// 地図は更新されるので画像は載せない。見直したら、記述と checkedAt を一緒に直す
const checkedAt = '2026年12月';

const hazardRisks: HazardRisk[] = [
  {
    type: '洪水（川の氾濫）',
    level: 'none',
    result: '想定区域外',
    description:
      '団地は河川から離れた高台にあり、洪水の浸水想定区域に含まれていません。',
    premise: '想定最大規模の大雨で川があふれた場合の想定です。',
  },
  {
    type: '内水（大雨で排水しきれない浸水）',
    level: 'caution',
    result: '敷地の端と周辺の一部で浸水想定',
    description:
      '団地の建物の場所には、20cm以上の浸水は想定されていません。敷地の南側・東側の道路沿いの一部では20cm以上、南側の道路や笠幡公園の一部では50cm以上の浸水が想定されています。大雨のときは近づかないようにしてください。',
    premise: '想定最大規模（1時間に153mm）の大雨の場合の想定です。',
  },
  {
    type: '土砂災害',
    level: 'none',
    result: '想定区域外',
    description:
      '団地は土砂災害警戒区域に含まれていません。川越市で指定されているのは本庁地区だけです。',
  },
  {
    type: '地震による建物の倒壊',
    level: 'none',
    result: '危険度1%未満（最も低い区分）',
    description:
      '倒壊する可能性のある建物の割合が1%未満の、4段階で最も低い区分の地域です。',
    premise: '「関東平野北西縁断層帯地震」が起きた場合の想定です。',
  },
  {
    type: '地震による液状化',
    level: 'none',
    result: '危険度「低い」〜「極めて低い」',
    description:
      '団地の中に、危険度が「高い」「やや高い」とされている場所はありません。',
    premise: '「関東平野北西縁断層帯地震」が起きた場合の想定です。',
  },
  {
    type: '高潮・津波',
    level: 'none',
    result: '想定区域外',
    description:
      '川越市は海に面していないため、高潮・津波のハザードマップはありません。',
  },
];

export function HazardMapSection() {
  const sectionMeta = featuresSections.find((s) => s.id === 'hazard-map');

  if (!sectionMeta) {
    return null;
  }

  return (
    <section
      id={sectionMeta.id}
      className="bg-white py-24 sm:py-32 scroll-mt-20"
    >
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="mb-12">
          <div className="bg-green-50 border-l-4 border-green-700 rounded-lg p-6 shadow-sm">
            <h2 className="text-3xl font-bold text-gray-900 flex items-center justify-start gap-3">
              <span className="text-4xl">{sectionMeta.icon}</span>
              <span>{sectionMeta.title}</span>
            </h2>
            <p className="mt-4 text-lg leading-8 text-gray-600">
              {checkedAt}
              時点の川越市のハザードマップでは、かわつる三芳野団地は洪水・土砂災害の想定区域に含まれていません。大雨で排水しきれない「内水」では、敷地の端と周辺の一部で浸水が想定されています。
            </p>
            <p className="mt-3 text-base leading-7 text-gray-600">
              ハザードマップは更新されることがあります。最新の情報は
              <a
                href={HAZARD_MAP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-green-700 underline hover:text-green-800"
              >
                川越市のハザードマップ
                <span className="sr-only">（新しいタブで開きます）</span>
              </a>
              でご確認ください。地図では「川鶴地区（かわつる三芳野）」をご覧ください。
            </p>
          </div>
        </div>

        <div className="mx-auto mt-16 max-w-6xl">
          <h3 className="mb-6 text-xl font-bold text-gray-900">
            団地の場所での想定
          </h3>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {hazardRisks.map((risk) => {
              const style = hazardLevelStyles[risk.level];
              return (
                <div
                  key={risk.type}
                  className={`rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200 border-l-4 ${style.border}`}
                >
                  <h4 className="text-lg font-semibold leading-8 tracking-tight text-gray-900">
                    {risk.type}
                  </h4>
                  <p
                    className={`mt-2 inline-block rounded-full px-3 py-1 text-sm font-bold ring-1 ${style.badge}`}
                  >
                    {risk.result}
                  </p>
                  <p className="mt-4 text-sm leading-6 text-gray-700">
                    {risk.description}
                  </p>
                  {risk.premise && (
                    <p className="mt-2 text-xs leading-5 text-gray-500">
                      {risk.premise}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <p className="mt-6 text-sm leading-6 text-gray-600">
            ハザードマップは一定の条件での想定です。実際の災害では、想定と異なることがあります。
          </p>

          {/* 防災への取り組み */}
          <div className="mt-8">
            <div className="rounded-2xl bg-white p-8 shadow-sm ring-1 ring-gray-200">
              <div className="bg-gray-50 rounded-lg p-6">
                <div className="flex items-start gap-3">
                  <div>
                    <h4 className="text-base font-semibold text-gray-900 mb-2">
                      防災への取り組み
                    </h4>
                    <p className="text-sm leading-6 text-gray-700">
                      かわつる三芳野団地では、自主防災会として防災活動を積極的に実施しています。防災に対する知識の普及、災害等の予防、防災計画の作成、防災訓練の実施、災害等発生時の体制整備、災害後の生活保全、防災用資材の整備など、地域の安全と安心を守るための取り組みを行っています。住民の皆さんと協力し、いざという時に備えた防災体制を構築しています。
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
