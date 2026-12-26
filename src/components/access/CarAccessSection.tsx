import { HighwayMap } from './HighwayMap';
import { InterchangeRouteMap } from './InterchangeRouteMap';
import { accessData } from './data';

export function CarAccessSection() {
  return (
    <section id="car" className="bg-gray-50 py-16 sm:py-20 scroll-mt-20">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="mx-auto max-w-2xl lg:text-center">
          <h2 className="text-base font-semibold leading-7 text-green-700">
            車でのアクセス
          </h2>
          <p className="mt-2 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
            高速道路による車アクセス
          </p>
          <p className="mt-6 text-lg leading-8 text-gray-600">
            圏央道と関越道、2つの高速道路のインターチェンジまで車で約5〜10分。敷地内に住民用の駐車場もあります。見学などでお越しの際は、来客用駐車場（届出制）をご利用ください。
          </p>
        </div>

        {/* インターチェンジから団地まで・各地への図 */}
        <div className="-mx-3 mt-12 grid grid-cols-1 gap-8 sm:mx-auto sm:max-w-xl lg:max-w-none lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
          <div className="rounded-2xl bg-green-50 p-3 shadow-sm ring-1 ring-green-200 sm:p-6">
            <h3 className="text-center text-xl font-semibold text-gray-900">
              インターチェンジから団地まで
            </h3>
            <InterchangeRouteMap className="mt-4 w-full" />
            <p className="mt-4 text-center text-base text-gray-700">
              {accessData.car.description}
            </p>
          </div>

          <div className="flex flex-col justify-center rounded-2xl bg-white p-3 shadow-sm ring-1 ring-gray-200 sm:p-6 lg:row-span-2">
            <h3 className="text-center text-xl font-semibold text-gray-900">
              団地から各地へ
            </h3>
            <p className="mt-1 text-center text-base text-gray-700">
              道路が空いているときの車の時間です
            </p>
            <HighwayMap className="mt-4 w-full" />
            <p className="mt-4 text-base font-medium text-gray-900">
              圏央道と関越道の両方が使えるので、海にも山にも、都心を通らずに出かけられます。東京方面は渋滞が多く、時間帯によっては図の時間より大幅に長くかかります。都心への通勤・通学には、電車も便利です。
            </p>
            <p className="mt-2 text-sm text-gray-600">
              団地から目的地に着くまでの目安で、一般道の時間を含み、休憩は含みません。
            </p>
          </div>

          {/* 各地への経路と距離 */}
          <ul className="grid grid-cols-1 content-start gap-3 sm:grid-cols-2">
            {Object.values(accessData.car.toArea).map((dest) => (
              <li
                key={dest.area}
                className="rounded-lg bg-white p-4 ring-1 ring-gray-200"
              >
                <p className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-gray-900">
                    {dest.area}
                  </span>
                  <span className="font-bold text-green-700">{dest.time}</span>
                </p>
                <p className="mt-1 text-sm text-gray-600">
                  {dest.route} {dest.distance}
                </p>
              </li>
            ))}
          </ul>
        </div>

        {/* 駐車場情報 */}
        <div className="mx-auto mt-16 max-w-5xl">
          <div className="rounded-2xl bg-white p-8 shadow-sm border-2 border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900 mb-8 text-center">
              駐車場・駐輪場完備
            </h3>

            {/* 駐車場概要 */}
            <div className="mb-8">
              <h4 className="text-base font-semibold text-gray-900 mb-4 text-center">
                駐車場概要
              </h4>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="text-center p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-600">住民用共用駐車場</p>
                  <p className="text-lg font-semibold text-gray-900">
                    428台（月極有料）
                  </p>
                </div>
                <div className="text-center p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-600">テラスハウス専用庭内</p>
                  <p className="text-lg font-semibold text-gray-900">
                    42台（無料）
                  </p>
                </div>
                <div className="text-center p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-600">来客駐車場(届出制)</p>
                  <p className="text-lg font-semibold text-gray-900">
                    31台（夜間有料）
                  </p>
                </div>
                <div className="text-center p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-600">
                    臨時来客駐車場(届出制)
                  </p>
                  <p className="text-lg font-semibold text-gray-900">
                    都度調整（一部有料）
                  </p>
                </div>
              </div>
            </div>

            {/* 料金詳細 */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="bg-gray-50 rounded-lg p-6">
                <h4 className="text-base font-semibold text-gray-900 mb-4">
                  駐車場料金
                </h4>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">
                      住民用共用駐車場
                    </span>
                    <span className="text-lg font-semibold text-gray-900">
                      {accessData.car.parking.residentFee}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">
                      宿泊用来客駐車場
                    </span>
                    <span className="text-lg font-semibold text-gray-900">
                      {accessData.car.parking.nightVisitorFee}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-gray-200">
                    <p className="text-xs text-gray-500">
                      来客用駐車場は届出制です。日中用来客駐車場は無料です。
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-gray-50 rounded-lg p-6">
                <h4 className="text-base font-semibold text-gray-900 mb-4">
                  駐輪場料金
                </h4>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">自転車</span>
                    <span className="text-lg font-semibold text-gray-900">
                      500円/年
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">
                      オートバイ（50CC未満）
                    </span>
                    <span className="text-lg font-semibold text-gray-900">
                      1,000円/年
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">
                      オートバイ（50CC以上）
                    </span>
                    <span className="text-lg font-semibold text-gray-900">
                      2,000円/年
                    </span>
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
