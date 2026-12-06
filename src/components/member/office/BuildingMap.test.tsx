// @vitest-environment jsdom
/**
 * 団地の配置図で号棟を選ぶ（BuildingMap・buildingLayout）
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BuildingMap from './BuildingMap';
import {
  BUILDING_SHAPES,
  MAP_HEIGHT,
  MAP_WIDTH,
  RING_NE_OFFSET,
  buildingKey,
} from './buildingLayout';

afterEach(cleanup);

describe('buildingLayout', () => {
  it('1〜47 号棟がちょうど 1 つずつある', () => {
    const names = BUILDING_SHAPES.map((s) => s.building);
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort((a, b) => Number(a) - Number(b))).toEqual(
      Array.from({ length: 47 }, (_, i) => String(i + 1))
    );
  });

  it('どの棟も図の中に収まり、押せる大きさがある', () => {
    for (const s of BUILDING_SHAPES) {
      const cx = s.x + s.width / 2;
      const cy = s.y + s.height / 2;
      expect(cx).toBeGreaterThan(0);
      expect(cx).toBeLessThan(MAP_WIDTH);
      expect(cy).toBeGreaterThan(0);
      expect(cy).toBeLessThan(MAP_HEIGHT);
      expect(Math.min(s.width, s.height)).toBeGreaterThanOrEqual(28);
    }
  });
});

describe('BuildingMap', () => {
  it('台帳にある棟を押すと選ぶ。台帳にない棟は押しても選ばない', () => {
    const onSelect = vi.fn();
    render(
      <BuildingMap available={['1', '2']} selected="1" onSelect={onSelect} />
    );
    fireEvent.click(screen.getByRole('button', { name: '2号棟' }));
    expect(onSelect).toHaveBeenCalledWith('2');
    fireEvent.click(
      screen.getByRole('button', { name: '3号棟（台帳にない）' })
    );
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('選んでいる棟は押された状態になる。キーボード（Enter）でも選べる', () => {
    const onSelect = vi.fn();
    render(
      <BuildingMap available={['1', '5']} selected="1" onSelect={onSelect} />
    );
    expect(
      screen.getByRole('button', { name: '1号棟' }).getAttribute('aria-pressed')
    ).toBe('true');
    fireEvent.keyDown(screen.getByRole('button', { name: '5号棟' }), {
      key: 'Enter',
    });
    expect(onSelect).toHaveBeenCalledWith('5');
  });
});

describe('buildingLayout の斜めの棟', () => {
  /** 斜めの棟の、軸に沿った区間（中心からの距離）と、軸に直角の位置 */
  function axis(s: (typeof BUILDING_SHAPES)[number]) {
    const cx = s.x + s.width / 2;
    const cy = s.y + s.height / 2;
    return {
      along: (cx + cy) / Math.SQRT2,
      across: (cx - cy) / Math.SQRT2,
      half: s.width / 2,
      thick: s.height,
    };
  }

  it('同じ並びの斜めの棟どうしは重ならない', () => {
    const diagonals = BUILDING_SHAPES.filter((s) => s.rotate).map(axis);
    for (let i = 0; i < diagonals.length; i++) {
      for (let j = i + 1; j < diagonals.length; j++) {
        const a = diagonals[i];
        const b = diagonals[j];
        const sameLine = Math.abs(a.across - b.across) < a.thick;
        if (sameLine) {
          expect(Math.abs(a.along - b.along)).toBeGreaterThan(a.half + b.half);
        }
      }
    }
  });
});

describe('号棟の書き方の違い', () => {
  it('buildingKey は 0 を付けた号棟（01）と付けない号棟（1）をそろえる', () => {
    expect(buildingKey('01')).toBe('1');
    expect(buildingKey(' 9 ')).toBe('9');
    expect(buildingKey('10')).toBe('10');
    expect(buildingKey('A棟')).toBe('A棟');
  });

  it('台帳の号棟が 01 の形でも押せ、選んだときは台帳の書き方（01）で返す', () => {
    const onSelect = vi.fn();
    render(
      <BuildingMap
        available={['01', '09', '10']}
        selected="09"
        flagged={['01']}
        onSelect={onSelect}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: '1号棟' }));
    expect(onSelect).toHaveBeenCalledWith('01');
    expect(
      screen.getByRole('button', { name: '9号棟' }).getAttribute('aria-pressed')
    ).toBe('true');
    expect(
      screen.getByRole('button', { name: '2号棟（台帳にない）' })
    ).toBeTruthy();
  });
});

describe('輪の道の右上の斜め', () => {
  /** 棟の、斜めの道からの距離（正なら外側＝右上、負なら内側）。道の半分の幅と棟の半分の太さを引いたもの */
  function gap(building: string): number {
    const s = BUILDING_SHAPES.find((b) => b.building === building);
    if (!s) throw new Error(building);
    const cx = s.x + s.width / 2;
    const cy = s.y + s.height / 2;
    return (cx - cy - RING_NE_OFFSET) / Math.SQRT2;
  }

  it('43・44 号棟は道の外側、40・41・42 号棟は道の内側にあり、道と重ならない', () => {
    const roadHalf = 7;
    for (const b of ['43', '44']) expect(gap(b)).toBeGreaterThan(roadHalf + 17);
    for (const b of ['40', '41', '42']) {
      expect(gap(b)).toBeLessThan(-(roadHalf + 17));
    }
  });
});
