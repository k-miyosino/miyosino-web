'use client';

import { useState } from 'react';
import { ParkingSection } from '@/types/office';
import ChoiceButton from './ChoiceButton';
import ParkingLayoutMap from './ParkingLayoutMap';
import { PARKING_LAYOUTS } from './parkingLayout';
import ParkingSectionMap from './ParkingSectionMap';

/** 選べる駐車場（M_駐車場の 1 台分。id・区画・番号があればよい） */
export interface PickableSpace {
  id: string;
  section: string;
  number: string;
}

interface Props<T extends PickableSpace> {
  /** M_駐車区画（地図の位置がない区画は、下の一覧からだけ選べる） */
  sections: ParkingSection[];
  /** 選べる駐車場（区画・番号の順に並べておく） */
  spaces: T[];
  /** 選んでいる駐車場の id（空なら選んでいない） */
  value: string;
  onChange: (space: T) => void;
  /** 番号のボタンの下に小さく出すことば（来客用の期間など）。空なら出さない。配置図では読み上げだけに使う */
  detail?: (space: T) => string;
  /** 配置図のますに出す短いことば（「来客」など 2 文字まで）。空なら出さない。あるますは色も変える */
  mark?: (space: T) => string;
}

/**
 * 駐車場を選ぶ（事務員専用ページの共通の部品。OFFICE.md 0-9-1-2）。団地の配置図で区画を押し、
 * その区画の中の配置図（parkingLayout.ts。なければ番号のボタン）で駐車場を押す。
 * 地図に描けない区画もあるので、区画の名前の一覧からも選べる（号棟・部屋を選ぶ UnitPicker と同じ作り）
 */
export default function ParkingSpacePicker<T extends PickableSpace>({
  sections,
  spaces,
  value,
  onChange,
  detail,
  mark,
}: Readonly<Props<T>>) {
  const selectedSpace = spaces.find((s) => s.id === value);
  const [section, setSection] = useState<string | null>(
    selectedSpace?.section ?? null
  );
  // 区画の並びは M_駐車区画の並び順。M_駐車区画にない区画の駐車場も選べるよう後ろに足す
  const names = sections
    .map((s) => s.section)
    .filter((name) => spaces.some((space) => space.section === name));
  for (const space of spaces) {
    if (!names.includes(space.section)) names.push(space.section);
  }
  const inSection = spaces.filter((s) => s.section === section);
  const layout = section ? PARKING_LAYOUTS[section] : undefined;
  // 配置図にない区画（広場）や、図にない番号は、番号のボタンで選ぶ
  const inList = inSection.filter(
    (s) => !layout?.slots.some((slot) => slot.number === s.number)
  );
  const slotState = (number: string) => {
    const space = inSection.find((s) => s.number === number);
    if (!space) return null;
    return {
      label: [space.number, detail?.(space)].filter(Boolean).join(' '),
      mark: mark?.(space) ?? '',
      selected: space.id === value,
      onSelect: () => onChange(space),
    };
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-3xl">
        <ParkingSectionMap
          sections={sections}
          available={names}
          selected={section}
          onSelect={setSection}
          unavailableNote="選べる駐車場がない"
        />
      </div>
      <details className="text-base">
        <summary className="cursor-pointer text-blue-700 font-medium min-h-11 flex items-center">
          区画の名前の一覧から選ぶ
        </summary>
        <fieldset className="flex flex-wrap gap-2 mt-2 p-0 border-0 min-w-0">
          <legend className="sr-only">区画を選ぶ</legend>
          {names.map((name) => (
            <ChoiceButton
              key={name}
              selected={name === section}
              onClick={() => setSection(name)}
            >
              {name}
            </ChoiceButton>
          ))}
        </fieldset>
      </details>

      {section ? (
        <fieldset className="flex flex-wrap gap-2 m-0 p-0 border-0 min-w-0">
          <legend className="text-lg font-bold mb-2">
            区画 {section} の番号を選ぶ
          </legend>
          {layout && (
            <div className="w-full min-w-0">
              <ParkingLayoutMap
                key={section}
                layout={layout}
                slotState={slotState}
              />
            </div>
          )}
          {inList.map((space) => {
            const note = detail?.(space) ?? '';
            return (
              <ChoiceButton
                key={space.id}
                selected={space.id === value}
                onClick={() => onChange(space)}
              >
                <span className="flex flex-col items-center leading-tight">
                  <span>{space.number}</span>
                  {/* 読み上げで番号とことばが続かないよう、間に空白を置く（縦に並べるので見た目は変わらない） */}
                  {note && ' '}
                  {note && <span className="text-sm font-medium">{note}</span>}
                </span>
              </ChoiceButton>
            );
          })}
        </fieldset>
      ) : (
        <p className="text-lg text-gray-600">地図の区画を押してください。</p>
      )}
    </div>
  );
}
