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
    // 鶴ヶ島駅からの時間の目安（乗換案内の検索結果を 5 分単位に丸めたもの。2026年12月に確認）
    toCity: {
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
    // 最寄りの IC から行き先の IC までの、渋滞がないときの目安（2026年12月に確認）。
    // 練馬・河口湖・茅ヶ崎・成田は ATIS の経路検索の「通常時間」。
    // 軽井沢・長野・新潟・仙台は IC 間の距離から時速 80km 前後で計算したもの。
    toArea: {
      nerima: {
        area: '東京（練馬）',
        time: '約20分',
        route: '関越道 練馬ICまで 約30km',
      },
      shonan: {
        area: '湘南（茅ヶ崎）',
        time: '約1時間',
        route: '圏央道 茅ヶ崎海岸ICまで 約80km',
      },
      kawaguchiko: {
        area: '富士山・河口湖',
        time: '約1時間15分',
        route: '圏央道・中央道 河口湖ICまで 約95km',
      },
      karuizawa: {
        area: '軽井沢',
        time: '約1時間15分',
        route: '関越道・上信越道 碓氷軽井沢ICまで 約100km',
      },
      narita: {
        area: '成田',
        time: '約1時間30分',
        route: '関越道・外環道・東関東道など 成田JCTまで 約120km',
      },
      nagano: {
        area: '長野',
        time: '約2時間10分',
        route: '関越道・上信越道 長野ICまで 約175km',
      },
      niigata: {
        area: '新潟',
        time: '約3時間20分',
        route: '関越道・北陸道 新潟西ICまで 約270km',
      },
      sendai: {
        area: '仙台',
        time: '約4時間',
        route: '圏央道・東北道 仙台宮城ICまで 約340km',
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
