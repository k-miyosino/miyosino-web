// @vitest-environment jsdom
/**
 * 駐車場を選ぶ部品（ParkingSpacePicker）: 地図の区画を押すと番号が出ること、地図にない区画は一覧から選べること、
 * 選んだ駐車場を返すこと
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ParkingSection } from '@/types/office';
import ParkingSpacePicker from './ParkingSpacePicker';

const sections: ParkingSection[] = [
  {
    section: 'A',
    order: 1,
    map: { x: 10, y: 10, width: 50, height: 20 },
    note: '',
  },
  {
    section: 'B',
    order: 2,
    map: { x: 100, y: 10, width: 50, height: 20 },
    note: '',
  },
  {
    section: 'C',
    order: 3,
    map: { x: 200, y: 10, width: 50, height: 20 },
    note: '',
  },
  { section: '広場', order: 4, map: null, note: '' },
];

const spaces = [
  { id: '1', section: 'A', number: '1', usage: '契約' },
  { id: '2', section: 'A', number: '2', usage: '来客用' },
  { id: '3', section: '広場', number: '1', usage: '臨時' },
];

afterEach(() => {
  cleanup();
});

describe('駐車場を選ぶ部品', () => {
  it('地図の区画を押すと、その区画の番号が出て、押すと駐車場を返す', () => {
    const onChange = vi.fn();
    render(
      <ParkingSpacePicker
        sections={sections}
        spaces={spaces}
        value=""
        onChange={onChange}
        detail={(s) => (s.usage === '来客用' ? '来客用' : '')}
      />
    );
    expect(screen.getByText('地図の区画を押してください。')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '区画 A' }));
    expect(screen.getByText('区画 A の番号を選ぶ')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '2 来客用' }));
    expect(onChange).toHaveBeenCalledWith(spaces[1]);
  });

  it('駐車場のない区画は押せない。地図にない区画は一覧から選べる', () => {
    const onChange = vi.fn();
    render(
      <ParkingSpacePicker
        sections={sections}
        spaces={spaces}
        value=""
        onChange={onChange}
      />
    );
    const c = screen.getByRole('button', {
      name: '区画 C（選べる駐車場がない）',
    });
    expect(c.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: '広場' }));
    fireEvent.click(screen.getByRole('button', { name: '1' }));
    expect(onChange).toHaveBeenCalledWith(spaces[2]);
  });

  it('選んでいる駐車場があれば、その区画を開いて押された状態で出す', () => {
    render(
      <ParkingSpacePicker
        sections={sections}
        spaces={spaces}
        value="2"
        onChange={() => {}}
      />
    );
    expect(
      screen.getByRole('button', { name: '2' }).getAttribute('aria-pressed')
    ).toBe('true');
  });

  it('配置図では、選べない駐車場は押せない。図にない番号は下のボタンで選べる', () => {
    const onChange = vi.fn();
    const extra = { id: '9', section: 'A', number: '99', usage: '契約' };
    render(
      <ParkingSpacePicker
        sections={sections}
        spaces={[...spaces, extra]}
        value=""
        onChange={onChange}
        mark={(s) => (s.usage === '来客用' ? '来客' : '')}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: '区画 A' }));
    const none = screen.getByRole<HTMLButtonElement>('button', {
      name: '17（選べません）',
    });
    expect(none.disabled).toBe(true);
    expect(screen.getByText('来客')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '99' }));
    expect(onChange).toHaveBeenCalledWith(extra);
  });
});
