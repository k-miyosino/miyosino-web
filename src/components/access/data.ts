export const accessData = {
  train: {
    title: '電車の場合',
    description: '東武東上線鶴ヶ島駅西口からバスでアクセス',
    station: {
      name: '鶴ヶ島駅',
      line: '東武東上線',
      exit: '西口',
    },
    bus: {
      route: '「川鶴団地」行きバス',
      time: '約7分',
      stop: '川鶴センター下車',
    },
    // 鶴ヶ島駅からの時間の目安（乗換案内の検索結果を 5 分単位に丸めたもの。川越は 7〜9 分なので約8分とした。2026年12月に確認）
    toCity: {
      kawagoe: {
        destination: '川越',
        time: '約8分',
        route: '東武東上線で直通',
      },
      ikebukuro: {
        destination: '池袋',
        time: '約45分',
        route: '東武東上線で直通',
      },
      shinjukuSanchome: {
        destination: '新宿三丁目',
        time: '約50分',
        route: '副都心線直通',
      },
      shibuya: { destination: '渋谷', time: '約55分', route: '副都心線直通' },
      yokohama: {
        destination: '横浜',
        time: '約80分',
        route: '副都心線・東急東横線直通',
      },
      shinjuku: {
        destination: '新宿',
        time: '約55分',
        route: '池袋でJR線に乗りかえ',
      },
      tokyo: {
        destination: '東京',
        time: '約70分',
        route: '池袋で丸ノ内線に乗りかえ',
      },
    },
  },
  car: {
    title: '車の場合',
    description:
      '圏央道と関越道、2つの高速道路のインターチェンジが近くにあります',
    interchanges: {
      kenO: { name: '圏央鶴ヶ島IC', road: '圏央道', time: '約5分' },
      kanetsu: { name: '鶴ヶ島IC', road: '関越道', time: '約10分' },
    },
    // 団地から目的地に着くまで（一般道を含む）の、空いているときの時間の目安（2026年12月に確認）。
    // 渋滞で大きく延びるので、必ず「〜」を付けて言い切らない。
    // OSRM の経路計算（渋滞なし）に、東京・江の島・河口湖・成田・軽井沢は 2 割、ほかは 1 割を足して丸めた。
    // 2 割は、川越から練馬までの Google マップの時間（空いているとき 39 分）との差に合わせたもの。休憩は含まない。
    toArea: {
      tokyo: {
        area: '東京駅',
        time: '1時間10分〜',
        route: '関越道・首都高など',
        distance: '約55km',
      },
      enoshima: {
        area: '江の島',
        time: '2時間〜',
        route: '圏央道・新湘南バイパスなど',
        distance: '約90km',
      },
      kawaguchiko: {
        area: '富士山・河口湖',
        time: '2時間〜',
        route: '圏央道・中央道',
        distance: '約100km',
      },
      karuizawa: {
        area: '軽井沢',
        time: '2時間〜',
        route: '関越道・上信越道',
        distance: '約120km',
      },
      narita: {
        area: '成田空港',
        time: '2時間15分〜',
        route: '関越道・外環道・東関東道など',
        distance: '約120km',
      },
      nagano: {
        area: '長野駅',
        time: '3時間〜',
        route: '関越道・上信越道',
        distance: '約190km',
      },
      niigata: {
        area: '新潟駅',
        time: '4時間15分〜',
        route: '関越道・北陸道',
        distance: '約280km',
      },
      sendai: {
        area: '仙台駅',
        time: '5時間〜',
        route: '圏央道・東北道',
        distance: '約350km',
      },
    },
    parking: {
      resident: '住民用共用駐車場：387台（有料）',
      dayVisitor: '日中用来客駐車場：5台（無料・届出制）',
      nightVisitor: '宿泊用来客駐車場：5台（有料・届出制）',
      residentFee: '4,500円/月',
      nightVisitorFee: '300円/日',
    },
  },
};
