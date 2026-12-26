import Image from 'next/image';
import { SITE_CONFIG } from '@/shared/constants';
import { featuresSections } from './data';

// 川越市の「小江戸川越マップ」で、団地を中心にした地図を開く URL（mid が地図の種類、mps が縮尺）
const getKawagoeMapUrl = (mapId: number, scale: number) => {
  const params = new URLSearchParams({
    mid: String(mapId),
    mpx: '139.4092435240158',
    mpy: '35.92198826343119',
    mps: String(scale),
    mtp: 'dm',
    gprj: '3',
  });
  return `https://www2.wagmap.jp/kawagoe/Map?${params.toString()}`;
};

const EARTHQUAKE_MAP_LINK = {
  label: '川越市の地震ハザードマップのページを開く',
  url: 'https://www.city.kawagoe.saitama.jp/kurashi/anshin/1001545/1001576/1001577.html',
};
const HAZARD_MAP_LIST_URL =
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

interface HazardMap {
  type: string;
  level: HazardLevel;
  result: string;
  description: string;
  premise: string;
  imageFile: string;
  imageWidth: number;
  imageHeight: number;
  imageAlt: string;
  legend: [color: string, label: string][];
  link: { label: string; url: string };
}

// 地図の画像は「小江戸川越マップ」で団地の周辺を保存したもの（public/hazard-map/）。
// 団地の場所での想定は、その地図を見て確かめた結果。地図が変わったら、画像・記述・checkedAt を一緒に直す
const checkedAt = '2026年12月';

const hazardMaps: HazardMap[] = [
  {
    type: '洪水（川の氾濫）',
    level: 'none',
    result: '浸水想定区域の外',
    description:
      '団地の敷地は、川があふれたときの浸水想定区域に入っていません。団地の東側を流れる小畔川の周辺では、浸水が想定されています。',
    premise: '想定し得る最大規模の大雨で、川があふれた場合の想定です。',
    imageFile: 'flood.png',
    imageWidth: 1330,
    imageHeight: 843,
    imageAlt:
      '川越市の洪水ハザードマップ。団地の敷地に浸水の色は付いておらず、東側の小畔川の周辺に色が付いている',
    legend: [
      ['#f7f5ab', '0.5m未満'],
      ['#ffd8c0', '0.5〜3m未満'],
      ['#e60012', '家屋倒壊等氾濫想定区域（赤い斜線）'],
    ],
    link: {
      label: '川越市の洪水ハザードマップを開く',
      url: getKawagoeMapUrl(301, 5000),
    },
  },
  {
    type: '内水（大雨で排水しきれない浸水）',
    level: 'caution',
    result: '敷地の端の一部で浸水想定',
    description:
      '1〜47号棟の建物の場所では、20cm以上の浸水は想定されていません。ただし、敷地の南側と東側の道路沿いの一部では、20cm以上の浸水が想定されています。南側の道路や笠幡公園には50cm〜1m未満、公園の南西の交差点には1m〜2m未満の所があります。大雨のときは、これらの場所に近づかないようにしてください。',
    premise:
      '1時間に153mmの大雨（想定最大規模）で、下水道や水路の排水が追いつかない場合の想定です。20cm未満の浸水は、地図に表示されていません。',
    imageFile: 'inland-flood.png',
    imageWidth: 1330,
    imageHeight: 843,
    imageAlt:
      '川越市の内水ハザードマップ。団地の建物に色は付いておらず、敷地の南側と東側の道路沿い、笠幡公園に浸水の色が付いている',
    legend: [
      ['#f7f5ab', '20cm〜50cm未満'],
      ['#ffd8c0', '50cm〜1m未満'],
      ['#ffbcbc', '1m〜2m未満'],
    ],
    link: {
      label: '川越市の内水ハザードマップを開く',
      url: getKawagoeMapUrl(302, 2500),
    },
  },
  {
    type: '地震による建物の倒壊',
    level: 'none',
    result: '危険度1%未満（最も低い区分）',
    description:
      '団地の場所は、倒壊する可能性のある建物の割合が1%未満の、4段階で最も低い区分です。この割合は、地域の建物の建築年数や構造などから推計されたものです。',
    premise:
      '川越市に最も影響がある「関東平野北西縁断層帯地震」が起きた場合の想定です。',
    imageFile: 'earthquake.png',
    imageWidth: 1050,
    imageHeight: 630,
    imageAlt:
      '川越市の地域の危険度マップ。団地とその周辺に色は付いておらず、危険度は1%未満',
    legend: [
      ['#ffffff', '1%未満'],
      ['#c7e0a9', '1〜5%'],
      ['#ebec2d', '5〜10%'],
      ['#f78e6e', '10%以上'],
    ],
    link: EARTHQUAKE_MAP_LINK,
  },
  {
    type: '地震による液状化',
    level: 'none',
    result: '危険度「低い」〜「極めて低い」',
    description:
      '団地の中ほどを東西に通る一帯と北側の一部が「低い」、そのほかは「極めて低い」です。「高い」「やや高い」の区分に入る場所はありません。',
    premise:
      '「関東平野北西縁断層帯地震」が起きた場合に、地盤が一時的に液体のようになる危険度の予測です。',
    imageFile: 'liquefaction.png',
    imageWidth: 1050,
    imageHeight: 630,
    imageAlt:
      '川越市の液状化危険度マップ。団地の中ほどと北側の一部が「低い」、そのほかは「極めて低い」',
    legend: [
      ['#ffffff', '極めて低い'],
      ['#c7e0a9', '低い'],
      ['#f4f4ac', 'やや高い'],
      ['#f69282', '高い'],
    ],
    link: EARTHQUAKE_MAP_LINK,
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
              川越市が公開しているハザードマップをもとに、かわつる三芳野団地の場所での想定をまとめました（
              {checkedAt}
              に確認）。団地は洪水の浸水想定区域に入っていません。大雨で排水しきれない「内水」では、敷地の端の一部で浸水が想定されています。
            </p>
          </div>
        </div>

        <div className="mx-auto mt-16 max-w-6xl">
          <p className="mb-6 text-sm text-gray-600">
            地図の「かわつる三芳野」と書かれた所が団地です。地図を押すと、大きく表示します。
          </p>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            {hazardMaps.map((hazard) => {
              const style = hazardLevelStyles[hazard.level];
              const imageUrl = `${SITE_CONFIG.basePath}/hazard-map/${hazard.imageFile}`;
              return (
                <div
                  key={hazard.type}
                  className={`flex flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200 border-l-4 ${style.border}`}
                >
                  <h3 className="text-lg font-semibold leading-8 tracking-tight text-gray-900">
                    {hazard.type}
                  </h3>
                  <p
                    className={`mt-2 self-start rounded-full px-3 py-1 text-sm font-bold ring-1 ${style.badge}`}
                  >
                    {hazard.result}
                  </p>
                  <a
                    href={imageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 block"
                  >
                    <Image
                      src={imageUrl}
                      alt={hazard.imageAlt}
                      width={hazard.imageWidth}
                      height={hazard.imageHeight}
                      className="h-auto w-full rounded-lg ring-1 ring-gray-200"
                      unoptimized
                    />
                    <span className="sr-only">
                      （新しいタブで大きく表示します）
                    </span>
                  </a>
                  <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
                    {hazard.legend.map(([color, label]) => (
                      <li key={label} className="flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="inline-block h-3.5 w-3.5 rounded-sm ring-1 ring-gray-300"
                          style={{ backgroundColor: color }}
                        />
                        {label}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-sm leading-6 text-gray-700">
                    {hazard.description}
                  </p>
                  <p className="mt-2 text-xs leading-5 text-gray-500">
                    {hazard.premise}
                  </p>
                  <a
                    href={hazard.link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-auto pt-4 text-sm font-semibold text-green-700 underline hover:text-green-800"
                  >
                    {hazard.link.label}
                    <span className="sr-only">（新しいタブで開きます）</span>
                  </a>
                </div>
              );
            })}
          </div>

          <div className="mt-8 space-y-2 text-sm leading-6 text-gray-600">
            <p>
              土砂災害：川越市の土砂災害警戒区域は本庁地区にだけ指定されていて、団地は区域に入っていません。
            </p>
            <p>
              出典：川越市「小江戸川越マップ」（地図は団地の周辺を掲載）。ハザードマップは一定の条件での想定で、実際の災害では想定と異なることがあります。また、見直されることがあるため、最新の情報は
              <a
                href={HAZARD_MAP_LIST_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-green-700 underline hover:text-green-800"
              >
                川越市のハザードマップのページ
                <span className="sr-only">（新しいタブで開きます）</span>
              </a>
              でご確認ください。
            </p>
          </div>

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
