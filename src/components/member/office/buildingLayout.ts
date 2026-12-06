/**
 * 団地の棟の配置図（事務員専用ページで号棟を選ぶときの地図）。
 * 団地の配置図（全体図）を、横 870・縦 612 の座標に写したもの。位置と大きさはおおよそで、選びやすさのためのもの。
 * 斜めの棟（37〜43）は、中心を軸に 45 度回す
 */

export interface BuildingShape {
  /** 号棟（M_物件の「号棟」と同じ。'1'〜'47'） */
  building: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** 回す角度（度。中心を軸に時計回り） */
  rotate?: number;
}

/**
 * 号棟の書き方をそろえる（'01'・'1'・' 1 ' を同じ '1' にする）。
 * 台帳（M_物件）の号棟は、1 桁の号棟を '01' のように 0 を付けて持っていることがあるため
 */
export function buildingKey(building: string): string {
  const trimmed = building.trim();
  return /^\d+$/.test(trimmed) ? String(Number(trimmed)) : trimmed;
}

/**
 * 真ん中の輪の道の、右上の斜めの部分（y = x - RING_NE_OFFSET の線）。
 * 斜めの棟と同じ 45 度で、42・41・40 号棟（内側）と 43・44 号棟（外側）のあいだを通る
 */
export const RING_NE_OFFSET = 270;

/** 真ん中の輪の道（位置の目安） */
export const RING_PATH = `M 300 172 L ${172 + RING_NE_OFFSET} 172 L 612 ${612 - RING_NE_OFFSET} L 612 430 L 556 500 L 300 500 Q 266 500 266 466 L 266 206 Q 266 172 300 172 Z`;

/** 輪から外へ出る主な道（位置の目安） */
export const ROAD_PATH =
  'M 412 86 L 412 172 M 266 284 L 62 284 M 266 380 L 120 380 M 588 318 L 834 318 M 612 404 L 834 404 M 572 500 L 572 608';

export const MAP_WIDTH = 870;
export const MAP_HEIGHT = 612;

/** 斜めの棟（中心と長さ・幅から作る） */
function diagonal(
  building: string,
  cx: number,
  cy: number,
  length: number
): BuildingShape {
  const height = 34;
  return {
    building,
    x: cx - length / 2,
    y: cy - height / 2,
    width: length,
    height,
    rotate: 45,
  };
}

export const BUILDING_SHAPES: BuildingShape[] = [
  // 右上（管理事務所の右）
  { building: '1', x: 765, y: 103, width: 55, height: 45 },
  { building: '2', x: 695, y: 95, width: 68, height: 42 },
  { building: '3', x: 695, y: 163, width: 58, height: 45 },
  { building: '4', x: 757, y: 163, width: 62, height: 45 },
  // 右の列（上から）
  { building: '5', x: 725, y: 245, width: 93, height: 50 },
  { building: '6', x: 630, y: 245, width: 90, height: 50 },
  { building: '7', x: 627, y: 325, width: 92, height: 50 },
  { building: '8', x: 722, y: 325, width: 95, height: 50 },
  { building: '9', x: 722, y: 412, width: 95, height: 50 },
  { building: '10', x: 637, y: 412, width: 82, height: 50 },
  // 下の列（右から）
  { building: '11', x: 685, y: 513, width: 95, height: 45 },
  { building: '12', x: 583, y: 513, width: 95, height: 45 },
  { building: '13', x: 468, y: 515, width: 80, height: 45 },
  { building: '14', x: 388, y: 515, width: 78, height: 45 },
  { building: '15', x: 305, y: 515, width: 78, height: 45 },
  { building: '16', x: 190, y: 505, width: 100, height: 50 },
  // 左の列（下から）
  { building: '17', x: 113, y: 495, width: 72, height: 48 },
  { building: '18', x: 113, y: 398, width: 122, height: 54 },
  { building: '19', x: 113, y: 292, width: 140, height: 50 },
  { building: '20', x: 113, y: 205, width: 140, height: 50 },
  { building: '21', x: 113, y: 118, width: 92, height: 48 },
  { building: '22', x: 215, y: 103, width: 180, height: 55 },
  // 輪の中（上から）
  { building: '23', x: 280, y: 182, width: 95, height: 46 },
  { building: '24', x: 386, y: 188, width: 42, height: 40 },
  { building: '25', x: 384, y: 247, width: 30, height: 34 },
  { building: '26', x: 345, y: 247, width: 34, height: 34 },
  { building: '27', x: 285, y: 247, width: 34, height: 34 },
  { building: '28', x: 280, y: 294, width: 95, height: 42 },
  { building: '29', x: 384, y: 294, width: 95, height: 42 },
  { building: '30', x: 398, y: 354, width: 38, height: 40 },
  { building: '31', x: 338, y: 354, width: 48, height: 44 },
  { building: '32', x: 288, y: 354, width: 47, height: 44 },
  { building: '33', x: 283, y: 413, width: 50, height: 44 },
  { building: '34', x: 335, y: 413, width: 50, height: 44 },
  { building: '35', x: 398, y: 403, width: 28, height: 42 },
  { building: '36', x: 400, y: 455, width: 76, height: 40 },
  // 輪の中の斜めの棟
  diagonal('37', 482, 412, 96),
  diagonal('38', 568, 421, 52),
  diagonal('39', 524, 375, 52),
  diagonal('40', 572, 342, 76),
  diagonal('41', 507, 281, 62),
  diagonal('42', 460, 233, 62),
  diagonal('43', 494, 180, 86),
  // 上の列（輪の右上）
  { building: '44', x: 538, y: 195, width: 66, height: 42 },
  { building: '45', x: 556, y: 140, width: 52, height: 46 },
  { building: '46', x: 458, y: 90, width: 68, height: 42 },
  { building: '47', x: 528, y: 90, width: 80, height: 42 },
];
