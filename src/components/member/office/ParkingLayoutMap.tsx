'use client';

import { useEffect, useRef, useState } from 'react';
import { ParkingLandmark, ParkingLayout, ParkingSlot } from './parkingLayout';

interface SlotState {
  /** 読み上げの名前（番号と、いまの用途など） */
  label: string;
  /** ますの中に番号と並べる短いことば（「来客」など。なければ空） */
  mark: string;
  selected: boolean;
  onSelect: () => void;
}

interface Props {
  layout: ParkingLayout;
  /** ますの状態。選べない駐車場は null（灰色にして押せなくする） */
  slotState: (number: string) => SlotState | null;
}

const LANDMARK_CLASS: Record<ParkingLandmark['kind'], string> = {
  building: 'bg-indigo-100 border border-indigo-200 text-indigo-900 rounded',
  entrance: 'bg-amber-200 text-amber-950 rounded',
  blocked:
    'bg-[repeating-linear-gradient(45deg,#cbd5e1_0_4px,#f1f5f9_4px_10px)]',
};

function boxStyle(box: ParkingSlot | ParkingLandmark) {
  return {
    left: box.cx - box.width / 2,
    top: box.cy - box.height / 2,
    width: box.width,
    height: box.height,
    transform: box.rotate ? `rotate(${box.rotate}deg)` : undefined,
  };
}

/**
 * 区画の中の配置図から駐車場を選ぶ（OFFICE.md 0-9-1-3）。
 * 画面より長い区画は、ますを小さくせずに横へ動かして見る
 */
export default function ParkingLayoutMap({
  layout,
  slotState,
}: Readonly<Props>) {
  const scroller = useRef<HTMLDivElement>(null);
  // 画面に入りきらないときだけ、横に動かす案内を出す
  const [overflowing, setOverflowing] = useState(false);
  useEffect(() => {
    const element = scroller.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() =>
      setOverflowing(element.scrollWidth > element.clientWidth)
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [layout]);
  const top = Math.min(...layout.slots.map((s) => s.cy));
  // 上に並ぶ建物だけを目印にする（上と下で同じ位置に行くボタンが重ならないように）
  const jumps = layout.landmarks.filter(
    (l) => l.kind === 'building' && l.rotate === 0 && l.cy < top
  );
  const jumpTo = (landmark: ParkingLandmark) => {
    const width = scroller.current?.clientWidth ?? 0;
    scroller.current?.scrollTo({
      left:
        landmark.width > width
          ? landmark.cx - landmark.width / 2
          : landmark.cx - width / 2,
      behavior: 'smooth',
    });
  };

  return (
    <div className="flex flex-col gap-2 min-w-0">
      {overflowing && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base text-gray-600">
            横に動かして見られます。
          </span>
          {jumps.map((landmark) => (
            <button
              key={landmark.label}
              type="button"
              onClick={() => jumpTo(landmark)}
              className="min-h-11 px-3 rounded-lg border border-indigo-300 bg-white text-indigo-900 text-base font-medium hover:bg-indigo-50"
            >
              {landmark.label}の前
            </button>
          ))}
        </div>
      )}
      <div
        ref={scroller}
        className="overflow-x-auto rounded-2xl border border-gray-300 bg-green-50 p-3"
      >
        <div
          className="relative mx-auto"
          style={{ width: layout.width, height: layout.height }}
        >
          {layout.landmarks.map((landmark) => (
            <div
              key={`${landmark.kind}-${landmark.cx}-${landmark.cy}`}
              aria-hidden="true"
              className={`absolute flex items-center justify-center text-sm font-medium whitespace-nowrap ${LANDMARK_CLASS[landmark.kind]}`}
              style={boxStyle(landmark)}
            >
              {landmark.label}
            </div>
          ))}
          {layout.slots.map((slot) => (
            <SlotButton
              key={slot.number}
              slot={slot}
              state={slotState(slot.number)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function SlotButton({
  slot,
  state,
}: Readonly<{ slot: ParkingSlot; state: SlotState | null }>) {
  return (
    <button
      type="button"
      disabled={!state}
      aria-label={state?.label ?? `${slot.number}（選べません）`}
      aria-pressed={state?.selected ?? false}
      onClick={state?.onSelect}
      className={`absolute flex items-center justify-center rounded border-2 text-lg font-bold focus-visible:z-10 focus-visible:outline-3 focus-visible:outline-blue-500 ${slotColor(state)}`}
      style={boxStyle(slot)}
    >
      <span
        className="flex flex-col items-center leading-none gap-0.5"
        style={
          slot.rotate ? { transform: `rotate(${-slot.rotate}deg)` } : undefined
        }
      >
        <span>{slot.number}</span>
        {state?.mark && (
          <span className="text-sm leading-none font-medium">{state.mark}</span>
        )}
      </span>
    </button>
  );
}

/** ますの色（選べない・選んでいる・印あり・ふつう） */
function slotColor(state: SlotState | null): string {
  if (!state) return 'bg-gray-200 border-gray-300 text-gray-500';
  if (state.selected) return 'bg-blue-700 border-blue-900 text-white';
  if (state.mark) {
    return 'bg-orange-200 border-orange-700 text-gray-900 hover:bg-orange-300';
  }
  return 'bg-white border-gray-400 text-gray-900 hover:bg-blue-50';
}
