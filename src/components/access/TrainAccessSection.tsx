import { CityTrainMap } from './CityTrainMap';
import { StationRouteMap } from './StationRouteMap';
import { accessData } from './data';

export function TrainAccessSection() {
  return (
    <section id="train" className="bg-white py-16 sm:py-20 scroll-mt-20">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="mx-auto max-w-2xl lg:text-center">
          <h2 className="text-base font-semibold leading-7 text-green-700">
            電車でのアクセス
          </h2>
          <p className="mt-2 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
            東武東上線による鉄道アクセス
          </p>
          <p className="mt-6 text-lg leading-8 text-gray-600">
            鶴ヶ島駅からバスで約7分。川越・池袋・渋谷・横浜へは直通電車があります。
          </p>
        </div>

        {/* 駅から団地まで・都心への図 */}
        <div className="-mx-3 mt-12 grid grid-cols-1 gap-8 sm:mx-auto sm:max-w-xl lg:max-w-none lg:grid-cols-2">
          <div className="flex flex-col justify-center rounded-2xl bg-green-50 p-3 shadow-sm ring-1 ring-green-200 sm:p-6">
            <h3 className="text-center text-xl font-semibold text-gray-900">
              鶴ヶ島駅から団地まで
            </h3>
            <StationRouteMap className="mt-4 w-full" />
            <p className="mt-4 text-center text-base text-gray-700">
              {accessData.train.station.line}
              {accessData.train.station.name} {accessData.train.station.exit}
              から
              {accessData.train.bus.route}で{accessData.train.bus.time}、
              {accessData.train.bus.stop}
            </p>
            {/* バス時刻表リンク */}
            <div className="mt-4">
              <a
                href="https://transfer-cloud.navitime.biz/tobubus/courses/timetables?busstop=00311020&external-destination=011"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center w-full gap-x-2 px-4 py-3 bg-green-700 text-white rounded-lg hover:bg-green-800 transition-colors duration-200 text-sm font-medium"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <span>バス時刻表を見る（東武バス）</span>
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                  />
                </svg>
              </a>
            </div>
          </div>

          <div className="rounded-2xl bg-gray-50 p-3 shadow-sm ring-1 ring-gray-200 sm:p-6">
            <h3 className="text-center text-xl font-semibold text-gray-900">
              鶴ヶ島駅から川越・都心・横浜へ
            </h3>
            <CityTrainMap className="mt-4 w-full" />
            <p className="mt-4 text-sm text-gray-600">
              時間は鶴ヶ島駅からの目安です。電車の種別や時間帯、乗りかえの待ち時間で変わります。渋谷・横浜への直通は、日中のFライナーの場合です。
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
