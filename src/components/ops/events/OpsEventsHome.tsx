'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CalendarDaysIcon } from '@heroicons/react/24/outline';
import {
  COLOR_SCHEMES,
  ColorScheme,
  DEFAULT_COLOR,
} from '@/components/member/colorSchemes';
import { KintoneAppCard } from '@/components/member/koho/KohoMenuParts';
import { groupKintoneApps } from '@/components/member/koho/kohoMenu';
import { todayJst } from '@/components/member/office/officeReservations';
import { SECONDARY_BUTTON } from '@/components/ops/opsButtons';
import {
  KohoNotConfiguredError,
  deleteKohoEvent,
  fetchKohoEvents,
  fetchKohoLinks,
  saveKohoEvent,
} from '@/repositories/koho/kohoRepository';
import {
  KohoEvent,
  KohoEventInput,
  KohoEvents,
  KohoKintoneApp,
} from '@/types/koho';
import { CalendarView, weekDays } from './calendarView';
import EventCalendarNav from './EventCalendarNav';
import EventDayPanel from './EventDayPanel';
import EventForm from './EventForm';
import EventMonthCalendar from './EventMonthCalendar';
import EventTimeGrid from './EventTimeGrid';
import EventWeekList from './EventWeekList';
import EventYearCalendar from './EventYearCalendar';
import {
  EventDraft,
  copyDraft,
  datePart,
  dayLabel,
  draftOf,
  eventsOnDay,
  newDraft,
} from './eventDraft';

type LoadState = 'loading' | 'ready' | 'failed' | 'notConfigured';

const GUIDES: Record<CalendarView, string> = {
  year: '色の付いた日に予定があります。月を押すと、その月を開きます。',
  month: '日を押すと、その日の予定が出ます。登録・直す・消すのもそこからです。',
  week: '日や予定を押すと、その日の予定が出ます。登録・直す・消すのもそこからです。',
  day: '空いている時間を押すと、その時刻から登録できます。',
};

interface Editing {
  current: KohoEvent | null;
  initial: EventDraft;
}

/**
 * 予定のカレンダー（/ops/events/。OPS-PORTAL.md 2-5）。「組合員への発信」から開く。
 * 日を押して登録し、その日の予定を直す・消す。記録は kintone のイベントアプリ（49）で、koho Worker が読み書きする
 */
export default function OpsEventsHome() {
  const [today] = useState(() => todayJst());
  const [data, setData] = useState<KohoEvents | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [selected, setSelected] = useState(today);
  const [view, setView] = useState<CalendarView>('month');
  // いま見ている日。年・月の表示では、選んだ日（selected）を残したまま、ほかの月を見られる
  const [shown, setShown] = useState(today);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setData(await fetchKohoEvents());
      setState('ready');
    } catch (error) {
      setState(
        error instanceof KohoNotConfiguredError ? 'notConfigured' : 'failed'
      );
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 結果が届いてから state を変える
    load();
  }, [load]);

  const colorOf = useMemo(() => colorsByCategory(data?.events ?? []), [data]);

  const pickDay = (date: string) => {
    setSelected(date);
    setShown(date);
    setDone(null);
    // スマホでは、その日の予定がカレンダーの下に隠れるので見せる
    panelRef.current?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'nearest',
    });
  };
  /** 前・次・今日・日付の指定。週と日の表示では、見ている日の予定を出す */
  const show = (date: string) => {
    setShown(date);
    if (view === 'week' || view === 'day' || date === today) setSelected(date);
    setDone(null);
  };
  const changeView = (next: CalendarView) => {
    // 選んだ日が見えていれば、その日を含む週・日を開く
    const unit = view === 'year' ? 4 : 7;
    const date = selected.startsWith(shown.slice(0, unit)) ? selected : shown;
    setView(next);
    setShown(date);
    if (next === 'week' || next === 'day') setSelected(date);
  };
  const edit = (next: Editing | null) => {
    setEditing(next);
    setDone(null);
    topRef.current?.scrollIntoView?.({ block: 'start' });
  };

  /** 保存・削除を断られたら、ほかの人の変更を取り込むため、裏で読み込み直す */
  async function orReload<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error) {
      void load();
      throw error;
    }
  }

  async function save(input: KohoEventInput) {
    const current = editing?.current ?? null;
    const saved = await orReload(saveKohoEvent(input, current));
    setData(
      (before) =>
        before && {
          ...before,
          events: [saved, ...before.events.filter((e) => e.id !== saved.id)],
        }
    );
    edit(null);
    setSelected(datePart(saved.start));
    setShown(datePart(saved.start));
    setDone(`「${saved.title}」を${current ? '直しました' : '登録しました'}`);
  }

  async function remove(event: KohoEvent) {
    await orReload(deleteKohoEvent(event));
    setData(
      (before) =>
        before && {
          ...before,
          events: before.events.filter((e) => e.id !== event.id),
        }
    );
    setDone(`「${event.title}」を消しました`);
  }

  const week = weekDays(shown);
  const calendar = {
    today,
    selected,
    events: data?.events ?? [],
    colorOf,
    onPickDay: pickDay,
  };
  const addAt = (date: string, time: string) => {
    setSelected(date);
    edit({ current: null, initial: newDraft(date, time) });
  };

  return (
    <div
      ref={topRef}
      className="flex flex-col gap-5 text-gray-900 scroll-mt-24"
    >
      {editing ? (
        <button
          type="button"
          className="self-start inline-flex items-center text-lg font-medium text-ops hover:text-ops-strong min-h-11"
          onClick={() => edit(null)}
        >
          ← カレンダーに戻る（保存しない）
        </button>
      ) : (
        <Link
          href="/ops/publish"
          className="self-start inline-flex items-center text-lg font-medium text-ops hover:text-ops-strong min-h-11"
        >
          ← 組合員への発信に戻る
        </Link>
      )}
      <h1 className="flex items-center gap-2 text-2xl font-bold">
        <CalendarDaysIcon className="w-8 h-8 text-ops" aria-hidden="true" />
        予定のカレンダー
      </h1>

      {state === 'loading' && (
        <p className="text-lg text-gray-600">読み込み中...</p>
      )}
      {state === 'failed' && !data && (
        <div className="bg-yellow-50 border border-yellow-300 text-yellow-900 rounded-xl p-5 flex flex-col gap-3">
          <p className="text-lg">予定を読み込めませんでした。</p>
          <button
            type="button"
            className={`${SECONDARY_BUTTON} self-start`}
            onClick={() => void load()}
          >
            もう一度読み込む
          </button>
        </div>
      )}
      {state === 'notConfigured' && <NotConfigured />}

      {data && editing && (
        <EventForm
          key={editing.current?.id ?? 'new'}
          current={editing.current}
          initial={editing.initial}
          data={data}
          today={today}
          onSave={save}
          onCancel={() => edit(null)}
        />
      )}
      {data && !editing && (
        <>
          <p className="text-base text-gray-600">{GUIDES[view]}</p>
          {done && (
            <output className="block bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl p-4 text-lg font-bold">
              {done}
            </output>
          )}
          <EventCalendarNav
            view={view}
            date={shown}
            today={today}
            onChangeView={changeView}
            onChangeDate={show}
          />
          {view === 'year' && (
            <EventYearCalendar
              year={shown.slice(0, 4)}
              today={today}
              events={data.events}
              onPickMonth={(month) => {
                setShown(`${month}-01`);
                setView('month');
              }}
            />
          )}
          <div
            className={
              view === 'year'
                ? 'hidden'
                : 'grid gap-5 lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start'
            }
          >
            {view === 'month' && (
              <EventMonthCalendar month={shown.slice(0, 7)} {...calendar} />
            )}
            {view === 'week' && (
              <section aria-label={`${dayLabel(week[0])}からの週`}>
                <div className="lg:hidden">
                  <EventWeekList dates={week} {...calendar} />
                </div>
                <div className="hidden lg:block">
                  <EventTimeGrid dates={week} onAddAt={addAt} {...calendar} />
                </div>
              </section>
            )}
            {view === 'day' && (
              <section aria-label={`${dayLabel(shown)}の時間の表`}>
                <EventTimeGrid dates={[shown]} onAddAt={addAt} {...calendar} />
              </section>
            )}
            <div ref={panelRef} className="scroll-mb-24">
              <EventDayPanel
                key={selected}
                date={selected}
                events={eventsOnDay(data.events, selected)}
                colorOf={colorOf}
                onAdd={() =>
                  edit({ current: null, initial: newDraft(selected) })
                }
                onEdit={(event) =>
                  edit({ current: event, initial: draftOf(event) })
                }
                onCopy={(event) =>
                  edit({ current: null, initial: copyDraft(event, selected) })
                }
                onDelete={remove}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** カテゴリの色（組合員専用ページのイベント情報と同じ決め方） */
function colorsByCategory(events: KohoEvent[]) {
  const categories = [
    ...new Set(events.map((event) => event.category).filter(Boolean)),
  ].sort((a, b) => (a < b ? -1 : 1));
  return (category: string): ColorScheme => {
    const index = categories.indexOf(category);
    return index < 0
      ? DEFAULT_COLOR
      : COLOR_SCHEMES[index % COLOR_SCHEMES.length];
  };
}

/** API トークンがまだないとき。今までどおり kintone で登録できるようにしておく */
function NotConfigured() {
  const [app, setApp] = useState<KohoKintoneApp | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchKohoLinks()
      .then((links) => {
        if (!cancelled) setApp(groupKintoneApps(links.kintone).events);
      })
      .catch(() => {
        // kintone を開くカードが出ないだけ
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <>
      <p className="bg-gray-100 rounded-2xl p-5 text-base text-gray-700">
        カレンダーの準備がまだできていません（システム管理者の設定が要ります）。それまでは、kintone
        で登録してください。
      </p>
      {app && (
        <div className="max-w-xl">
          <KintoneAppCard app={app} />
        </div>
      )}
    </>
  );
}
