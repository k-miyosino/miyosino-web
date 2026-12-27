/**
 * 駐車場の区画（A〜N）の中の配置。団地の配置図（2026-11）の番号の並びを写したもので、縮尺は正確ではない（OFFICE.md 0-9-1-3）。
 * 向きは団地の地図（buildingLayout.ts）と同じで、単位は画面のピクセル。
 * 広場（年末年始・お盆だけの臨時駐車場）は図に番号がないので、ここにはない
 */

/** 1 台分のます */
export interface ParkingSlot {
  number: string;
  /** ますの中心 */
  cx: number;
  cy: number;
  width: number;
  height: number;
  /** 時計回りの傾き（度） */
  rotate: number;
}

/** 駐車できない場所や目印 */
export interface ParkingLandmark {
  kind: 'building' | 'entrance' | 'blocked';
  label: string;
  cx: number;
  cy: number;
  width: number;
  height: number;
  rotate: number;
}

export interface ParkingLayout {
  width: number;
  height: number;
  slots: ParkingSlot[];
  landmarks: ParkingLandmark[];
}

/** 1 台の幅。指で押せる大きさ（44px）にする */
const PITCH = 44;
/** 1 台の奥行き */
const DEPTH = 60;
const AISLE = 60;
const GAP = 6;

/** 列に並べるもの。size は 1 台の幅を 1 とした長さ */
type RowItem =
  | { kind: 'slot'; number: string; size: number }
  | { kind: 'space' | 'entrance' | 'blocked'; size: number };

/** 隣の建物。from・to は 1 台の幅を 1 とした位置 */
type Neighbor = [label: string, from: number, to: number];

interface Lot {
  /** 上の建物・上の列・下の列・下の建物（縦に並ぶ区画では、左から順） */
  above?: Neighbor[];
  upper: RowItem[];
  lower?: RowItem[];
  below?: Neighbor[];
  /** 通路の端の出入口 */
  aisleEntrance?: 'start' | 'end';
}

/** from から to まで（大きい方から小さい方へも）の番号のます */
function slots(from: number, to: number, size = 1): RowItem[] {
  const step = from <= to ? 1 : -1;
  return Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => ({
    kind: 'slot',
    number: String(from + i * step),
    size,
  }));
}

const entrance = (size: number): RowItem => ({ kind: 'entrance', size });
const blocked = (size: number): RowItem => ({ kind: 'blocked', size });
const space = (size: number): RowItem => ({ kind: 'space', size });

const rowLength = (items: RowItem[]) =>
  items.reduce((sum, item) => sum + item.size, 0);

/** 横に並ぶ区画（上の列・通路・下の列） */
function horizontal(lot: Lot, bandSize = 32): ParkingLayout {
  const lower = lot.lower ?? [];
  const width = Math.max(rowLength(lot.upper), rowLength(lower)) * PITCH;
  const layout: ParkingLayout = { width, height: 0, slots: [], landmarks: [] };
  let y = 0;

  const addBand = (neighbors: Neighbor[]) => {
    for (const [label, from, to] of neighbors) {
      layout.landmarks.push({
        kind: 'building',
        label,
        cx: ((from + to) / 2) * PITCH,
        cy: y + bandSize / 2,
        width: (to - from) * PITCH,
        height: bandSize,
        rotate: 0,
      });
    }
    y += bandSize;
  };
  const addRow = (items: RowItem[]) => {
    let x = 0;
    for (const item of items) {
      const box = {
        cx: x + (item.size * PITCH) / 2,
        cy: y + DEPTH / 2,
        width: item.size * PITCH,
        height: DEPTH,
        rotate: 0,
      };
      if (item.kind === 'slot') {
        layout.slots.push({ number: item.number, ...box });
      } else if (item.kind !== 'space') {
        const label = item.kind === 'entrance' ? '出入口' : '';
        layout.landmarks.push({ kind: item.kind, label, ...box });
      }
      x += item.size * PITCH;
    }
    y += DEPTH;
  };

  if (lot.above) {
    addBand(lot.above);
    y += GAP;
  }
  addRow(lot.upper);
  if (lot.aisleEntrance) {
    const size = 56;
    layout.landmarks.push({
      kind: 'entrance',
      label: '出入口',
      cx: lot.aisleEntrance === 'start' ? size / 2 : width - size / 2,
      cy: y + AISLE / 2,
      width: size,
      height: AISLE - GAP * 2,
      rotate: 0,
    });
  }
  y += AISLE;
  if (lower.length > 0) addRow(lower);
  if (lot.below) {
    y += GAP;
    addBand(lot.below);
  }
  layout.height = y;
  return layout;
}

/** 縦に並ぶ区画（左の列・通路・右の列）。横に並ぶ区画の縦と横を入れ替える */
function vertical(lot: Lot): ParkingLayout {
  const base = horizontal(lot, 64);
  const swap = <T extends ParkingSlot | ParkingLandmark>(box: T): T => ({
    ...box,
    cx: box.cy,
    cy: box.cx,
    width: box.height,
    height: box.width,
  });
  return {
    width: base.height,
    height: base.width,
    slots: base.slots.map(swap),
    landmarks: base.landmarks.map(swap),
  };
}

/** 斜めの列: 最初と最後のますの中心のあいだに等間隔で並べる */
function diagonal(
  numbers: number[],
  [x1, y1]: [number, number],
  [x2, y2]: [number, number],
  rotate: number,
  length = 84
): ParkingSlot[] {
  return numbers.map((number, i) => {
    const t = i / (numbers.length - 1);
    return {
      number: String(number),
      cx: x1 + (x2 - x1) * t,
      cy: y1 + (y2 - y1) * t,
      width: length,
      height: PITCH - 1,
      rotate,
    };
  });
}

/** F: 37 号棟と 38 号棟のあいだの、斜めに並ぶ区画 */
const F_LAYOUT: ParkingLayout = {
  width: 660,
  height: 540,
  slots: [
    ...diagonal([1, 2, 3, 4], [44, 477], [44, 342], 0),
    ...diagonal([5, 6, 7, 8, 9, 10, 11], [91, 276], [268, 82], 48),
    ...diagonal([12, 13, 14, 15, 16, 17, 18], [389, 178], [587, 347], -49),
    ...diagonal([22, 21, 20, 19, 26], [268, 304], [397, 420], -49),
    ...diagonal([23, 24, 25], [223, 389], [223, 477], 0, 80),
  ],
  landmarks: [
    {
      kind: 'building',
      label: '37号棟',
      cx: 70,
      cy: 110,
      width: 130,
      height: 60,
      rotate: -42,
    },
    {
      kind: 'building',
      label: '38号棟',
      cx: 560,
      cy: 170,
      width: 170,
      height: 60,
      rotate: 41,
    },
    {
      kind: 'blocked',
      label: '',
      cx: 440,
      cy: 458,
      width: 84,
      height: 60,
      rotate: -49,
    },
    {
      kind: 'entrance',
      label: '出入口',
      cx: 134,
      cy: 520,
      width: 84,
      height: 32,
      rotate: 0,
    },
  ],
};

/** M・N: 4 台ずつ向かい合う小さな区画 */
const smallLot = (below?: Neighbor[]): ParkingLayout =>
  horizontal({
    upper: slots(1, 4),
    aisleEntrance: 'start',
    lower: slots(8, 5),
    below,
  });

export const PARKING_LAYOUTS: Readonly<Record<string, ParkingLayout>> = {
  A: horizontal({
    above: [
      ['3号棟', 2.8, 11.6],
      ['4号棟', 12, 19.8],
    ],
    upper: [
      { kind: 'slot', number: 'A', size: 1 },
      { kind: 'slot', number: 'B', size: 1 },
      space(0.8),
      ...slots(1, 17),
    ],
    below: [
      ['6号棟', 0, 7.6],
      ['5号棟', 8.5, 19.8],
    ],
  }),
  B: horizontal({
    above: [
      ['6号棟', 0, 15],
      ['5号棟', 16, 27],
    ],
    upper: slots(1, 27),
    aisleEntrance: 'start',
    below: [
      ['7号棟', 0.5, 16],
      ['8号棟', 17, 27],
    ],
  }),
  C: horizontal({
    above: [
      ['7号棟', 0, 14.8],
      ['8号棟', 15.8, 26],
    ],
    upper: slots(1, 26),
    aisleEntrance: 'start',
    below: [
      ['10号棟', 1.7, 15.2],
      ['9号棟', 16.2, 26],
    ],
  }),
  D: horizontal({
    above: [
      ['10号棟', 0, 8.9],
      ['9号棟', 9.9, 26],
    ],
    upper: slots(1, 26),
    below: [
      ['12号棟', 0, 2.8],
      ['11号棟', 4.2, 20],
      ['ポンプ室', 21.4, 26],
    ],
  }),
  E: horizontal({
    above: [
      ['12号棟', 0.4, 16.3],
      ['11号棟', 17.8, 33.5],
      ['受水槽', 34.5, 39.5],
    ],
    // 30〜40 は道に沿って縦に停める（1 台の幅が広い）
    upper: [
      space(0.5),
      ...slots(30, 35, 2.6),
      blocked(1.2),
      ...slots(36, 40, 2.5),
      space(4.7),
      ...slots(41, 45),
    ],
    aisleEntrance: 'start',
    lower: [...slots(29, 1), entrance(2), space(3.5), ...slots(50, 46)],
  }),
  F: F_LAYOUT,
  G: horizontal({
    above: [
      ['33号棟', 0, 5],
      ['34号棟', 5.3, 14],
    ],
    upper: slots(1, 14),
    lower: [space(11), entrance(3)],
  }),
  H: horizontal({
    above: [
      ['17号棟', 1.6, 13.4],
      ['16号棟', 14.7, 32.5],
      ['15号棟', 34.6, 47.9],
      ['14号棟', 48.5, 61],
      ['13号棟', 61.8, 67],
    ],
    upper: [blocked(2), ...slots(64, 74), blocked(1), ...slots(75, 92)],
    lower: [
      ...slots(63, 48),
      entrance(2),
      ...slots(47, 14),
      entrance(2),
      ...slots(13, 1),
    ],
  }),
  I: vertical({
    upper: [...slots(26, 3), entrance(2), ...slots(2, 1)],
    lower: [...slots(27, 43), blocked(1), ...slots(44, 53)],
    below: [
      ['18号棟', 4, 11.5],
      ['17号棟', 19.9, 27],
    ],
  }),
  J: horizontal({
    above: [['19号棟', 0, 17]],
    upper: slots(17, 1),
    aisleEntrance: 'end',
    below: [['18号棟', 0, 17]],
  }),
  K: horizontal({
    above: [['20号棟', 0, 19]],
    upper: slots(19, 1),
    aisleEntrance: 'end',
    below: [['19号棟', 0, 19]],
  }),
  L: vertical({
    upper: [...slots(50, 40), entrance(2), ...slots(39, 26)],
    lower: [
      ...slots(1, 2),
      blocked(1),
      ...slots(3, 17),
      blocked(1),
      ...slots(18, 25),
    ],
    below: [
      ['21号棟', 5.4, 12.2],
      ['20号棟', 20.4, 27],
    ],
  }),
  M: smallLot([['N 区画', 0, 4]]),
  N: smallLot(),
};
