'use client';

import { useState } from 'react';
import {
  DocumentDuplicateIcon,
  PencilSquareIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { ColorScheme } from '@/components/member/colorSchemes';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/components/ops/opsButtons';
import { KohoRequestError } from '@/repositories/koho/kohoRepository';
import { KohoEvent } from '@/types/koho';
import { dayLabel, ownerNames, whenLabel } from './eventDraft';

const SMALL_BUTTON =
  'inline-flex items-center justify-center gap-1.5 min-h-12 px-3 rounded-xl border-2 bg-white text-base font-bold';

/** 選んだ日の予定。ここから登録・編集・削除する */
export default function EventDayPanel({
  date,
  events,
  colorOf,
  onAdd,
  onEdit,
  onCopy,
  onDelete,
}: Readonly<{
  date: string;
  events: KohoEvent[];
  colorOf: (category: string) => ColorScheme;
  onAdd: () => void;
  onEdit: (event: KohoEvent) => void;
  onCopy: (event: KohoEvent) => void;
  onDelete: (event: KohoEvent) => Promise<void>;
}>) {
  return (
    <section
      aria-labelledby="ops-event-day"
      className="bg-white border border-slate-300 rounded-2xl p-4 sm:p-5 flex flex-col gap-4"
    >
      <h2 id="ops-event-day" className="text-xl font-bold">
        {dayLabel(date)}の予定
      </h2>
      <button type="button" className={PRIMARY_BUTTON} onClick={onAdd}>
        <PlusIcon className="w-6 h-6" aria-hidden="true" />
        この日に予定を登録する
      </button>
      {events.length === 0 && (
        <p className="text-base text-gray-600">予定はありません</p>
      )}
      <ul className="flex flex-col gap-4">
        {events.map((event) => (
          <li
            key={event.id}
            className="border-t border-slate-200 pt-4 flex flex-col gap-3"
          >
            <EventSummary event={event} color={colorOf(event.category)} />
            <EventActions
              event={event}
              onEdit={() => onEdit(event)}
              onCopy={() => onCopy(event)}
              onDelete={() => onDelete(event)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function EventSummary({
  event,
  color,
}: Readonly<{ event: KohoEvent; color: ColorScheme }>) {
  const place = [event.venue, ownerNames(event.owners)].filter(Boolean);
  return (
    <div className="flex flex-col gap-1">
      {event.category && (
        <span
          className={`self-start rounded-full px-3 py-0.5 text-sm font-bold ${color.bg} ${color.text}`}
        >
          {event.category}
        </span>
      )}
      <h3 className="text-lg leading-snug font-bold wrap-anywhere">
        {event.title}
      </h3>
      <p className="text-base">{whenLabel(event)}</p>
      {place.length > 0 && (
        <p className="text-base text-gray-600">{place.join('／')}</p>
      )}
    </div>
  );
}

function EventActions({
  event,
  onEdit,
  onCopy,
  onDelete,
}: Readonly<{
  event: KohoEvent;
  onEdit: () => void;
  onCopy: () => void;
  onDelete: () => Promise<void>;
}>) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function remove() {
    setDeleting(true);
    setErrors([]);
    try {
      // 消せたら一覧から外れるので、この部品もなくなる
      await onDelete();
    } catch (error) {
      setErrors(
        error instanceof KohoRequestError
          ? error.messages
          : ['消せませんでした。時間をおいて、もう一度押してください']
      );
      setDeleting(false);
    }
  }

  if (!confirming) {
    return (
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-label={`${event.title}を直す`}
          className={`${SMALL_BUTTON} border-ops text-ops-strong hover:bg-ops-soft`}
          onClick={onEdit}
        >
          <PencilSquareIcon className="w-5 h-5" aria-hidden="true" />
          直す
        </button>
        <button
          type="button"
          aria-label={`${event.title}を写して登録`}
          className={`${SMALL_BUTTON} border-ops text-ops-strong hover:bg-ops-soft`}
          onClick={onCopy}
        >
          <DocumentDuplicateIcon className="w-5 h-5" aria-hidden="true" />
          写して登録
        </button>
        <button
          type="button"
          aria-label={`${event.title}を消す`}
          className={`${SMALL_BUTTON} border-red-700 text-red-700 hover:bg-red-50`}
          onClick={() => setConfirming(true)}
        >
          <TrashIcon className="w-5 h-5" aria-hidden="true" />
          消す
        </button>
      </div>
    );
  }
  return (
    <div
      role="alertdialog"
      aria-label="消す前の確認"
      className="bg-red-50 border border-red-300 rounded-xl p-4 flex flex-col gap-3"
    >
      <p className="text-base font-bold text-red-900">
        「{event.title}」を消しますか？ 元に戻せません。
      </p>
      <p className="text-base text-red-900">
        組合員専用ページからも消えます。会議情報（議事録）とつないでいる予定は、消すと議事録を足せなくなることがあります。
      </p>
      {errors.map((message) => (
        <p key={message} role="alert" className="text-base text-red-900">
          {message}
        </p>
      ))}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={deleting}
          className="min-h-12 rounded-xl bg-red-700 hover:bg-red-800 text-white text-lg font-bold disabled:opacity-60"
          onClick={remove}
        >
          {deleting ? '消しています...' : '消す'}
        </button>
        <button
          type="button"
          disabled={deleting}
          className={`${SECONDARY_BUTTON} px-2!`}
          onClick={() => {
            setConfirming(false);
            setErrors([]);
          }}
        >
          やめる
        </button>
      </div>
    </div>
  );
}
