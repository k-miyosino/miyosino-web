'use client';

import { Fragment } from 'react';
import { OfficeUnit } from '@/types/office';
import ChoiceButton from './ChoiceButton';
import { roomFloors } from './officeUnits';

/**
 * 部屋のボタン。部屋番号が「階＋横の位置 2 桁」の形なら、建物の形（上の行が上の階、列は横の位置）に並べる。
 * その形でない部屋があれば、受け取った順に流して並べる。
 * 号棟と部屋を選ぶ部品（UnitPicker）と、駐車場の契約の絞り込みで使う
 */
export default function RoomButtons({
  building,
  units,
  value,
  onChange,
  selectable,
}: Readonly<{
  building: string;
  units: OfficeUnit[];
  value: string;
  onChange: (unit: OfficeUnit) => void;
  selectable: (unit: OfficeUnit) => boolean;
}>) {
  const floors = roomFloors(units);
  const button = (unit: OfficeUnit) => (
    <ChoiceButton
      key={unit.id}
      selected={unit.name === value}
      disabled={!selectable(unit)}
      onClick={() => onChange(unit)}
    >
      {unit.room}
    </ChoiceButton>
  );
  if (!floors) {
    return (
      <fieldset className="flex flex-wrap gap-2 m-0 p-0 border-0 min-w-0">
        <legend className="sr-only">{`${building}号棟の部屋を選ぶ`}</legend>
        {units.map(button)}
      </fieldset>
    );
  }
  const width = floors[0].cells.length;
  return (
    <fieldset className="m-0 p-0 border-0 min-w-0 overflow-x-auto">
      <legend className="sr-only">{`${building}号棟の部屋を選ぶ`}</legend>
      <div
        className="grid gap-2 items-center w-max"
        style={{
          gridTemplateColumns: `3rem repeat(${width}, minmax(4.5rem, max-content))`,
        }}
      >
        {floors.map((row) => (
          <Fragment key={row.floor}>
            <span className="text-base font-medium text-gray-600 text-right pr-1">
              {row.floor}階
            </span>
            {row.cells.map((unit, i) =>
              unit ? (
                button(unit)
              ) : (
                <span key={`${row.floor}-${i}`} aria-hidden="true" />
              )
            )}
          </Fragment>
        ))}
      </div>
    </fieldset>
  );
}
