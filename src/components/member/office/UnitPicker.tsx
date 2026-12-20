'use client';

import { Fragment, useMemo, useState } from 'react';
import { OfficeUnit } from '@/types/office';
import BuildingPicker from './BuildingPicker';
import ChoiceButton from './ChoiceButton';
import { groupUnitsByBuilding, roomFloors } from './officeUnits';

interface Props {
  /** 台帳の住戸（office Worker の /office/units） */
  units: OfficeUnit[];
  /** 選んでいる住戸の物件名（'01-101'。選んでいなければ空） */
  value: string;
  /** 住戸を選んだとき。select の形で号棟を選び直したときは null（部屋を選び直してもらう） */
  onChange: (unit: OfficeUnit | null) => void;
  /**
   * 表示の形。
   * - map: 団地の配置図（と号棟の番号の一覧）で号棟を選び、部屋のボタンを押す（広く使える画面向け）
   * - select: 号棟と部屋のプルダウン（入力欄が並ぶ狭いところ向け）
   */
  layout?: 'map' | 'select';
  /** 選べる住戸（既定はすべて）。選べない部屋は押せない。map の形では、選べる部屋のない号棟も押せない */
  selectable?: (unit: OfficeUnit) => boolean;
  /** 部屋のボタンの下に出す説明（map の形だけ） */
  roomHint?: React.ReactNode;
}

const ALL = () => true;

const selectClass =
  'min-h-12 rounded-lg border-2 border-gray-300 px-3 text-lg bg-white focus:border-blue-700 outline-none';
const labelClass = 'flex flex-col gap-1 text-base font-medium text-gray-800';

/**
 * 号棟と部屋を選ぶ（事務員専用ページ）。値は物件名（'01-101'）で受け渡す。
 * 台帳の更新（所有者の登録・名義変更）と駐車場の予約で使う
 */
export default function UnitPicker({
  units,
  value,
  onChange,
  layout = 'map',
  selectable = ALL,
  roomHint,
}: Readonly<Props>) {
  const allGroups = useMemo(() => groupUnitsByBuilding(units), [units]);
  const selectedUnit = units.find((u) => u.name === value);
  return layout === 'select' ? (
    <UnitSelects
      groups={allGroups}
      selectedUnit={selectedUnit}
      value={value}
      onChange={onChange}
      selectable={selectable}
    />
  ) : (
    <UnitMap
      groups={allGroups.filter((g) => g.units.some(selectable))}
      selectedUnit={selectedUnit}
      value={value}
      onChange={onChange}
      selectable={selectable}
      roomHint={roomHint}
    />
  );
}

type Groups = ReturnType<typeof groupUnitsByBuilding>;

interface PartProps {
  groups: Groups;
  selectedUnit: OfficeUnit | undefined;
  value: string;
  onChange: (unit: OfficeUnit | null) => void;
  selectable: (unit: OfficeUnit) => boolean;
}

function UnitMap({
  groups,
  selectedUnit,
  value,
  onChange,
  selectable,
  roomHint,
}: Readonly<PartProps & { roomHint?: React.ReactNode }>) {
  const [building, setBuilding] = useState<string | null>(null);
  const currentBuilding =
    building ?? selectedUnit?.building ?? groups[0]?.building ?? null;
  const current = groups.find((g) => g.building === currentBuilding);
  return (
    <div className="flex flex-col gap-5">
      <BuildingPicker
        buildings={groups.map((g) => g.building)}
        selected={currentBuilding}
        onSelect={setBuilding}
        showLabel
      />
      {current && (
        <div className="flex flex-col gap-2">
          <span className="text-lg font-medium">部屋番号</span>
          <RoomButtons
            building={current.building}
            units={current.units}
            value={value}
            onChange={onChange}
            selectable={selectable}
          />
          {roomHint && <p className="text-base text-gray-600">{roomHint}</p>}
        </div>
      )}
    </div>
  );
}

/**
 * 部屋のボタン。部屋番号が「階＋横の位置 2 桁」の形なら、建物の形（上の行が上の階、列は横の位置）に並べる。
 * その形でない部屋があれば、受け取った順に流して並べる
 */
function RoomButtons({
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

function UnitSelects({
  groups,
  selectedUnit,
  value,
  onChange,
  selectable,
}: Readonly<PartProps>) {
  const [building, setBuilding] = useState(selectedUnit?.building ?? '');
  const rooms = groups.find((g) => g.building === building)?.units ?? [];
  return (
    <div className="flex flex-wrap items-end gap-4">
      <label className={labelClass}>
        <span>号棟</span>
        <select
          className={selectClass}
          value={building}
          onChange={(e) => {
            setBuilding(e.target.value);
            onChange(null);
          }}
        >
          <option value="">選ぶ</option>
          {groups.map((g) => (
            <option key={g.building} value={g.building}>
              {g.building}号棟
            </option>
          ))}
        </select>
      </label>
      <label className={labelClass}>
        <span>部屋</span>
        <select
          className={selectClass}
          value={value}
          disabled={!building}
          onChange={(e) =>
            onChange(rooms.find((u) => u.name === e.target.value) ?? null)
          }
        >
          <option value="">選ぶ</option>
          {rooms.map((u) => (
            <option key={u.id} value={u.name} disabled={!selectable(u)}>
              {u.room}号室
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
