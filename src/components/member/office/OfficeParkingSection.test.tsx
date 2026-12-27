// @vitest-environment jsdom
/**
 * 駐車場の契約の一覧（OfficeParkingSection）: 配置図・部屋のボタン・氏名での絞り込み
 */

import { useState } from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OfficeParking, OfficeUnit } from '@/types/office';
import OfficeParkingSection from './OfficeParkingSection';
import { INITIAL_PARKING_LIST } from './officeUnits';

function unit(name: string): OfficeUnit {
  const [building, room] = name.split('-');
  return {
    id: name,
    name,
    building: String(Number(building)),
    room,
    owner: null,
    ownerConflict: false,
  };
}

function parking(
  propertyName: string,
  name: string,
  current = true
): OfficeParking {
  return {
    id: `${propertyName}${name}`,
    member: `${propertyName}${name}`,
    propertyName,
    userCode: 'u',
    startDate: '2020-04-01',
    endDate: current ? null : '2021-03-31',
    fee: 5500,
    status: '有効',
    current,
  };
}

vi.mock('@/repositories/office/officeRepository', () => ({
  officeLoadErrorMessage: (_: unknown, text: string) => text,
  fetchOfficeUnits: () =>
    Promise.resolve({
      date: '2026-12-27',
      units: ['01-101', '01-102', '01-201', '02-101', '03-101'].map(unit),
    }),
  fetchOfficeParking: () =>
    Promise.resolve({
      date: '2026-12-27',
      available: true,
      parkings: [
        parking('01-101', '田中'),
        parking('01-201', '山田'),
        parking('02-101', '田中'),
        parking('03-101', '鈴木', false),
      ],
    }),
}));

afterEach(cleanup);

function Wrapper() {
  const [list, setList] = useState(INITIAL_PARKING_LIST);
  return (
    <OfficeParkingSection
      onOpenUnit={vi.fn()}
      list={list}
      onListChange={setList}
    />
  );
}

/** 表に出ている住戸 */
const listed = () =>
  within(screen.getByRole('table'))
    .getAllByRole('button')
    .map((b) => b.textContent);

const pressBuilding = (name: string) =>
  fireEvent.click(
    within(screen.getByRole('group', { name: /団地の配置図/ })).getByRole(
      'button',
      { name }
    )
  );

async function open() {
  render(<Wrapper />);
  await screen.findByRole('table');
}

describe('OfficeParkingSection', () => {
  it('はじめは絞り込まず、契約中のものをすべて出す', async () => {
    await open();
    expect(listed()).toEqual(['01-101', '01-201', '02-101']);
    expect(screen.queryByRole('button', { name: '101' })).toBeNull();
  });

  it('棟を押すとその号棟、部屋を押すとその部屋に絞り、もう一度押すと外れる', async () => {
    await open();
    pressBuilding('1号棟');
    expect(listed()).toEqual(['01-101', '01-201']);
    fireEvent.click(screen.getByRole('button', { name: '201' }));
    expect(listed()).toEqual(['01-201']);
    fireEvent.click(screen.getByRole('button', { name: '201' }));
    expect(listed()).toEqual(['01-101', '01-201']);
    pressBuilding('1号棟');
    expect(listed()).toHaveLength(3);
  });

  it('号棟を替えると、部屋の選びは外れる', async () => {
    await open();
    pressBuilding('1号棟');
    fireEvent.click(screen.getByRole('button', { name: '201' }));
    pressBuilding('2号棟');
    expect(listed()).toEqual(['02-101']);
  });

  it('契約のない部屋・棟は押せない。終わった契約も出すと押せる', async () => {
    await open();
    pressBuilding('1号棟');
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: '102' }).disabled
    ).toBe(true);
    pressBuilding('3号棟（契約がない）');
    expect(listed()).toEqual(['01-101', '01-201']);
    fireEvent.click(screen.getByRole('button', { name: '終わった契約も出す' }));
    pressBuilding('3号棟');
    expect(listed()).toEqual(['03-101']);
  });

  it('氏名を号棟と重ねて絞り、「絞り込みをやめる」で全部に戻す', async () => {
    await open();
    fireEvent.change(screen.getByLabelText('契約者の氏名'), {
      target: { value: '田中' },
    });
    expect(listed()).toEqual(['01-101', '02-101']);
    pressBuilding('2号棟');
    expect(listed()).toEqual(['02-101']);
    fireEvent.click(screen.getByRole('button', { name: '絞り込みをやめる' }));
    expect(listed()).toHaveLength(3);
  });
});
