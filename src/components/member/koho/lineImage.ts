/**
 * LINE に載せる画像を、ブラウザで縮めて JPEG に作り直す（LINE.md 7 章）。
 *
 * - 元の画像: 長い辺 2048px まで（LINE の上限 10 MB に収まる）
 * - プレビュー: 長い辺 240px まで（LINE の上限 1 MB に収まる）
 * - 作り直すので、写真の位置情報（Exif）は残らない。透明な部分は白にする
 *
 * kintone に付ける添付は、選んだファイルをそのまま送る（ここは LINE の分だけ）
 */

export const MAX_LINE_IMAGES = 4;
const ORIGINAL_SIZE = 2048;
const PREVIEW_SIZE = 240;
const ORIGINAL_MAX_BYTES = 10 * 1024 * 1024;
const PREVIEW_MAX_BYTES = 1024 * 1024;

/** LINE に載せられる画像か（JPEG・PNG） */
export function isLineImageCandidate(file: { name: string; type: string }) {
  return (
    file.type === 'image/jpeg' ||
    file.type === 'image/png' ||
    /\.(jpe?g|png)$/i.test(file.name)
  );
}

export interface LineImage {
  /** 元のファイルの名前（画面に出す） */
  name: string;
  original: Blob;
  preview: Blob;
}

/** 長い辺が max を超えないように縮めた大きさ（大きくはしない） */
export function fitSize(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('画像を作れませんでした')),
      'image/jpeg',
      quality
    )
  );
}

async function draw(
  bitmap: ImageBitmap,
  max: number,
  maxBytes: number
): Promise<Blob> {
  const { width, height } = fitSize(bitmap.width, bitmap.height, max);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('画像を作れませんでした');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  // 上限を超えるときは、画質を下げて作り直す
  for (const quality of [0.85, 0.7, 0.5]) {
    const blob = await toJpeg(canvas, quality);
    if (blob.size <= maxBytes) return blob;
  }
  throw new Error('画像が大きすぎて、LINE に載せられません');
}

/** 1 枚を LINE 用に作り直す（向きは写真の情報どおりにしてから縮める） */
export async function resizeForLine(file: File): Promise<LineImage> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: 'from-image',
  });
  try {
    return {
      name: file.name,
      original: await draw(bitmap, ORIGINAL_SIZE, ORIGINAL_MAX_BYTES),
      preview: await draw(bitmap, PREVIEW_SIZE, PREVIEW_MAX_BYTES),
    };
  } finally {
    bitmap.close();
  }
}
