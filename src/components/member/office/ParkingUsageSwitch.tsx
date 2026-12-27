'use client';

import { useEffect, useState } from 'react';
import {
  OfficeInputError,
  fetchParkingUsageDetail,
  fetchParkingUsageSpaces,
  officeLoadErrorMessage,
  switchParkingUsage,
} from '@/repositories/office/officeRepository';
import {
  ParkingUsageDetail,
  ParkingUsageList,
  ParkingUsageSpace,
  ParkingUsageSwitchInput,
} from '@/types/office';
import { formatJapaneseDate } from './officeLedger';
import ParkingSpacePicker from './ParkingSpacePicker';
import { addDays, formatPeriodRange, formatSpan } from './officeReservations';

const INPUT_CLASS = 'min-h-12 rounded-lg border-2 border-gray-300 px-3 text-lg';
const BUTTON_CLASS =
  'min-h-12 px-6 rounded-lg bg-blue-700 text-white text-lg font-bold hover:bg-blue-800 disabled:bg-gray-400';

/** 番号のボタンの下に出す、いまの状態（契約なら出さない） */
export function spaceNote(space: ParkingUsageSpace, today: string): string {
  if (space.mode === 'end' && space.current) {
    return `来客用 ${formatPeriodRange(space.current, today)}`;
  }
  return space.usage === '来客用' ? '来客用' : '';
}

/**
 * 空いた契約駐車場を来客用にする・来客用を終える（OFFICE.md 0-9-1-2）。事務局員が使う。
 * 地図で区画を押し、番号を押して駐車場を選ぶと、いまの状態とこれからの予約が出る。日付を入れて押すと、Worker が M_駐車場の
 * 用途と有効期間を書き換える（用途を契約に戻すのは、期間が終わったあとの定期実行）
 */
export default function ParkingUsageSwitch({
  onChanged,
}: Readonly<{
  /** 切り替えたあと */
  onChanged?: () => void;
}>) {
  const [list, setList] = useState<ParkingUsageList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [spaceId, setSpaceId] = useState('');
  const [detail, setDetail] = useState<{
    key: string;
    data: ParkingUsageDetail | null;
    error: string | null;
  } | null>(null);
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchParkingUsageSpaces()
      .then((data) => {
        if (!cancelled) setList(data);
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setError(
            officeLoadErrorMessage(
              e,
              '駐車場の一覧を読み込めませんでした。時間をおいて、もう一度開いてください。'
            )
          );
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const detailKey = `${spaceId}#${reload}`;
  useEffect(() => {
    if (!spaceId) return;
    let cancelled = false;
    const key = `${spaceId}#${reload}`;
    fetchParkingUsageDetail(spaceId)
      .then((data) => {
        if (!cancelled) setDetail({ key, data, error: null });
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setDetail({
            key,
            data: null,
            error: officeLoadErrorMessage(
              e,
              '駐車場を読み込めませんでした。時間をおいて、もう一度選んでください。'
            ),
          });
      });
    return () => {
      cancelled = true;
    };
  }, [spaceId, reload]);
  const current = detail?.key === detailKey ? detail : null;

  if (error) {
    return (
      <p className="bg-yellow-50 border border-yellow-300 text-yellow-900 rounded-lg p-6 text-lg">
        {error}
      </p>
    );
  }
  if (!list) {
    return <p className="text-lg text-gray-600">読み込み中...</p>;
  }

  const done = (text: string) => {
    setMessage(text);
    setReload((n) => n + 1);
    onChanged?.();
  };

  return (
    <section className="flex flex-col gap-5 text-gray-900">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-bold">駐車場を来客用にする・契約に戻す</h2>
        <p className="text-base text-gray-600">
          空いた契約駐車場を、期間を決めて来客用にします。地図で区画を押し、駐車場の番号を押してから、日付を入れて押してください。来客用の期間が終わると、次の日の朝に用途が自動で「契約」に戻ります。来客用の駐車場は、すぐに契約に戻すこともできます。
        </p>
      </div>

      <ParkingSpacePicker
        sections={list.sections}
        spaces={list.spaces}
        value={spaceId}
        onChange={(space) => {
          setSpaceId(space.id);
          setMessage(null);
        }}
        detail={(space) => spaceNote(space, list.date)}
        mark={(space) => (space.usage === '来客用' ? '来客' : '')}
      />

      {message && (
        <output className="block bg-green-50 border border-green-300 text-green-900 rounded-lg p-4 text-lg">
          {message}
        </output>
      )}

      {spaceId && !current && (
        <p className="text-lg text-gray-600">読み込み中...</p>
      )}
      {current?.error && (
        <p className="bg-yellow-50 border border-yellow-300 text-yellow-900 rounded-lg p-4 text-lg">
          {current.error}
        </p>
      )}
      {current?.data && (
        <UsageDetail
          key={`${current.data.space.id}-${current.data.space.revision}`}
          detail={current.data}
          onDone={done}
        />
      )}
    </section>
  );
}

/** 選んだ駐車場の状態・これからの予約・切り替えの入力 */
function UsageDetail({
  detail,
  onDone,
}: Readonly<{ detail: ParkingUsageDetail; onDone: (text: string) => void }>) {
  const { space, reservations, date } = detail;
  return (
    <div className="flex flex-col gap-4 bg-white border-2 border-gray-200 rounded-xl p-5">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-lg">
        <dt className="font-bold">駐車場</dt>
        <dd>{space.name}</dd>
        <dt className="font-bold">いまの用途</dt>
        <dd>{space.usage}</dd>
        <dt className="font-bold">有効期間</dt>
        <dd>
          {space.periods.length === 0 ? (
            'なし'
          ) : (
            <ul className="flex flex-col gap-1">
              {space.periods.map((p) => (
                <li key={`${p.start}-${p.end}-${p.label}`}>
                  {formatPeriodRange(p, date)}
                  {p.label && (
                    <span className="text-gray-600">（{p.label}）</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </dd>
        <dt className="font-bold">これからの予約</dt>
        <dd>
          {reservations.length === 0 ? (
            'なし'
          ) : (
            <ul className="flex flex-col gap-1">
              {reservations.map((r) => (
                <li key={r.id}>
                  {formatSpan(r.start, r.end)}（予約番号 {r.id}）
                </li>
              ))}
            </ul>
          )}
        </dd>
      </dl>

      {space.mode === 'start' && (
        <StartForm space={space} today={date} onDone={onDone} />
      )}
      {space.mode === 'end' && (
        <EndForm space={space} today={date} onDone={onDone} />
      )}
      {space.mode === 'none' && (
        <p className="text-lg text-gray-700">{space.reason}</p>
      )}
    </div>
  );
}

/** 送って、断られたら理由を出す */
function useSwitch(
  space: ParkingUsageSpace,
  onDone: (text: string) => void
): {
  saving: boolean;
  errors: string[];
  /** text は、切り替えたあとの用途から、できたことの文を作る */
  send: (
    input: ParkingUsageSwitchInput,
    text: (usage: string) => string
  ) => Promise<void>;
} {
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const send = async (
    input: ParkingUsageSwitchInput,
    text: (usage: string) => string
  ) => {
    setSaving(true);
    setErrors([]);
    try {
      const { usage } = await switchParkingUsage(space.id, input);
      onDone(text(usage));
    } catch (e) {
      setErrors(
        e instanceof OfficeInputError
          ? e.messages
          : ['切り替えられませんでした。時間をおいて、もう一度押してください。']
      );
    } finally {
      setSaving(false);
    }
  };
  return { saving, errors, send };
}

function Errors({ errors }: Readonly<{ errors: string[] }>) {
  if (errors.length === 0) return null;
  return (
    <ul
      role="alert"
      className="bg-red-50 border border-red-300 text-red-900 rounded-lg p-4 text-lg flex flex-col gap-1"
    >
      {errors.map((e) => (
        <li key={e}>{e}</li>
      ))}
    </ul>
  );
}

/** 来客用にする（最初の日と、最後の日か「終わりは未定」） */
function StartForm({
  space,
  today,
  onDone,
}: Readonly<{
  space: ParkingUsageSpace;
  today: string;
  onDone: (text: string) => void;
}>) {
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState('');
  const [openEnded, setOpenEnded] = useState(true);
  const { saving, errors, send } = useSwitch(space, onDone);
  const lastDay = openEnded ? '' : end;
  const submit = () =>
    send(
      { action: 'start', start, end: lastDay, revision: space.revision },
      () =>
        `${space.name} を来客用にしました（${formatPeriodRange({ label: '', start, end: lastDay }, today)}）。`
    );
  return (
    <form
      className="flex flex-col gap-4 border-t border-gray-200 pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h4 className="text-lg font-bold">来客用にする</h4>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-lg font-medium">
          <span>来客用にする最初の日</span>
          <input
            type="date"
            required
            min={today}
            className={INPUT_CLASS}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-lg font-medium">
          <span>来客用の最後の日</span>
          <input
            type="date"
            min={start}
            disabled={openEnded}
            required={!openEnded}
            className={INPUT_CLASS}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2 min-h-12 text-lg">
          <input
            type="checkbox"
            className="w-6 h-6"
            checked={openEnded}
            onChange={(e) => setOpenEnded(e.target.checked)}
          />
          <span>終わりは未定</span>
        </label>
      </div>
      <Errors errors={errors} />
      <div>
        <button type="submit" className={BUTTON_CLASS} disabled={saving}>
          {saving ? '保存中...' : '来客用にする'}
        </button>
      </div>
    </form>
  );
}

/** 来客用の期間の行の名前（Worker の SWITCH_LABEL と同じ）。これ以外の期間の来客用は、終えても契約に戻らない */
const SWITCH_LABEL = '契約の空き';

/** 来客用を終える（すぐ契約に戻すか、来客用の最後の日を決める） */
function EndForm({
  space,
  today,
  onDone,
}: Readonly<{
  space: ParkingUsageSpace;
  today: string;
  onDone: (text: string) => void;
}>) {
  const period = space.current;
  const [lastDay, setLastDay] = useState(period?.end || today);
  const { saving, errors, send } = useSwitch(space, onDone);
  const end = (day: string) =>
    send({ action: 'end', lastDay: day, revision: space.revision }, (usage) =>
      usage === '契約'
        ? `${space.name} を契約に戻しました。`
        : `${space.name} の来客用の最後の日を ${formatJapaneseDate(day)} にしました。`
    );
  // まだ始まっていない期間は最初の日の前の日、それ以外は昨日を最後の日にすると、Worker がその場で契約に戻す
  const returnNow = () =>
    end(addDays(period && period.start > today ? period.start : today, -1));
  const returnable = !period || period.label === SWITCH_LABEL;
  return (
    <form
      className="flex flex-col gap-4 border-t border-gray-200 pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        void end(lastDay);
      }}
    >
      <h4 className="text-lg font-bold">
        {returnable ? '来客用を終えて、契約に戻す' : '来客用を終える'}
      </h4>
      <p className="text-base text-gray-600">
        {period
          ? `いまの来客用の期間は ${formatPeriodRange(period, today)} です。`
          : 'いまは、いつでも予約できる来客用です（有効期間なし）。'}
        終えたあとの日に予約が残っていると終えられません（窓口で連絡して取り消してから終えてください）。
      </p>
      {returnable && (
        <>
          <div>
            <button
              type="button"
              className={BUTTON_CLASS}
              disabled={saving}
              onClick={() => void returnNow()}
            >
              {saving ? '保存中...' : 'すぐに契約に戻す'}
            </button>
          </div>
          <p className="text-base text-gray-600">
            しばらく来客用のまま使うときは、最後の日を決めてください。その次の日の朝に、契約に戻ります。
          </p>
        </>
      )}
      <label className="flex flex-col gap-1 text-lg font-medium w-fit">
        <span>来客用の最後の日</span>
        <input
          type="date"
          required
          className={INPUT_CLASS}
          value={lastDay}
          onChange={(e) => setLastDay(e.target.value)}
        />
      </label>
      <Errors errors={errors} />
      <div>
        <button type="submit" className={BUTTON_CLASS} disabled={saving}>
          {saving ? '保存中...' : 'この日で来客用を終える'}
        </button>
      </div>
    </form>
  );
}
