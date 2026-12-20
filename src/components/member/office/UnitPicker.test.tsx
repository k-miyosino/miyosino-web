// @vitest-environment jsdom
/**
 * 号棟と部屋を選ぶ部品（UnitPicker・BuildingPicker）: 配置図とボタンの形、プルダウンの形、選べる住戸の絞り込み
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OfficeUnit } from '@/types/office';
import BuildingPicker from './BuildingPicker';
import UnitPicker from './UnitPicker';

afterEach(cleanup);

function unit(name: string, owned: boolean): OfficeUnit {
  const [building, room] = name.split('-');
  return {
    id: name,
    name,
    building: String(Number(building)),
    room,
    owner: owned
      ? {
          display: `${name}山田`,
          userCode: `u${name}`,
          startDate: '2020-04-01',
        }
      : null,
    ownerConflict: false,
  } as OfficeUnit;
}

const units = [
  unit('01-101', true),
  unit('01-102', false),
  unit('02-201', false),
  unit('03-301', true),
];

describe('UnitPicker（map の形）', () => {
  it('はじめは最初の号棟の部屋を出し、部屋を押すとその住戸を返す', () => {
    const onChange = vi.fn();
    render(<UnitPicker units={units} value="" onChange={onChange} />);
    expect(screen.getByText('・ いま 1号棟')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '102' }));
    expect(onChange).toHaveBeenCalledWith(units[1]);
  });

  it('配置図で号棟を押すと、その号棟の部屋に替わる', () => {
    render(<UnitPicker units={units} value="" onChange={vi.fn()} />);
    const map = screen.getByRole('group', { name: /団地の配置図/ });
    fireEvent.click(within(map).getByRole('button', { name: '3号棟' }));
    expect(screen.getByRole('button', { name: '301' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '101' })).toBeNull();
  });

  it('選んでいる住戸があれば、その号棟を開き、その部屋を押されたことにする', () => {
    render(<UnitPicker units={units} value="03-301" onChange={vi.fn()} />);
    expect(
      screen.getByRole('button', { name: '301' }).getAttribute('aria-pressed')
    ).toBe('true');
  });

  it('選べない部屋は押せず、選べる部屋のない号棟は配置図で押せない', () => {
    const onChange = vi.fn();
    render(
      <UnitPicker
        units={units}
        value=""
        onChange={onChange}
        selectable={(u) => u.owner !== null}
        roomHint="所有者のいる部屋だけ"
      />
    );
    const vacant = screen.getByRole('button', { name: '102' });
    expect((vacant as HTMLButtonElement).disabled).toBe(true);
    expect(
      screen.getByRole('button', { name: '2号棟（台帳にない）' })
    ).toBeTruthy();
    expect(screen.getByText('所有者のいる部屋だけ')).toBeTruthy();
  });
});

describe('UnitPicker（部屋の並び）', () => {
  it('部屋は階ごとの行に、上の階から並べる', () => {
    const rooms = ['101', '102', '201', '202', '301'].map((r) =>
      unit(`05-${r}`, false)
    );
    render(<UnitPicker units={rooms} value="" onChange={vi.fn()} />);
    const group = screen.getByRole('group', { name: '5号棟の部屋を選ぶ' });
    const order = Array.from(group.querySelectorAll('span, button'))
      .map((e) => e.textContent)
      .filter(Boolean);
    expect(order).toEqual([
      '3階',
      '301',
      '2階',
      '201',
      '202',
      '1階',
      '101',
      '102',
    ]);
  });
});

describe('UnitPicker（select の形）', () => {
  it('号棟を選ぶと部屋を選べるようになり、部屋を選ぶとその住戸を返す', () => {
    const onChange = vi.fn();
    render(
      <UnitPicker layout="select" units={units} value="" onChange={onChange} />
    );
    const room = screen.getByLabelText('部屋') as HTMLSelectElement;
    expect(room.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('号棟'), { target: { value: '1' } });
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(room.disabled).toBe(false);
    fireEvent.change(room, { target: { value: '01-102' } });
    expect(onChange).toHaveBeenLastCalledWith(units[1]);
  });

  it('選べない部屋は選択肢を押せなくする', () => {
    render(
      <UnitPicker
        layout="select"
        units={units}
        value="01-101"
        onChange={vi.fn()}
        selectable={(u) => u.owner !== null}
      />
    );
    expect(
      (screen.getByRole('option', { name: '102号室' }) as HTMLOptionElement)
        .disabled
    ).toBe(true);
    expect((screen.getByLabelText('号棟') as HTMLSelectElement).value).toBe(
      '1'
    );
  });
});

describe('BuildingPicker', () => {
  it('号棟の番号の一覧からも選べる。見出しは showLabel のときだけ', () => {
    const onSelect = vi.fn();
    render(
      <BuildingPicker buildings={['1', '2']} selected="1" onSelect={onSelect} />
    );
    expect(screen.queryByText(/配置図の棟を押す/)).toBeNull();
    const list = screen.getByRole('group', { name: '号棟を選ぶ' });
    fireEvent.click(
      Array.from(list.querySelectorAll('button')).find(
        (b) => b.textContent === '2号棟'
      )!
    );
    expect(onSelect).toHaveBeenCalledWith('2');
  });
});
