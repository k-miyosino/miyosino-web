/**
 * LINE に載せる画像の判定と、縮める大きさ（lineImage.ts。LINE.md 7 章）。
 * canvas を使う作り直しそのものは jsdom では動かないので、ブラウザ（練習用サーバー）で確かめる
 */
import { describe, expect, it } from 'vitest';
import { fitSize, isLineImageCandidate } from './lineImage';

describe('LINE に載せる画像', () => {
  it('JPG・PNG だけを候補にする（PDF・GIF などは載せない）', () => {
    expect(isLineImageCandidate({ name: 'a.jpg', type: 'image/jpeg' })).toBe(
      true
    );
    expect(isLineImageCandidate({ name: 'a.JPEG', type: '' })).toBe(true);
    expect(isLineImageCandidate({ name: 'a.png', type: 'image/png' })).toBe(
      true
    );
    expect(
      isLineImageCandidate({ name: 'a.pdf', type: 'application/pdf' })
    ).toBe(false);
    expect(isLineImageCandidate({ name: 'a.gif', type: 'image/gif' })).toBe(
      false
    );
  });

  it('長い辺を上限まで縮め、縦横の比は変えない。小さい画像は大きくしない', () => {
    expect(fitSize(4000, 3000, 2048)).toEqual({ width: 2048, height: 1536 });
    expect(fitSize(3000, 4000, 240)).toEqual({ width: 180, height: 240 });
    expect(fitSize(800, 600, 2048)).toEqual({ width: 800, height: 600 });
  });
});
