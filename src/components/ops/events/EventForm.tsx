'use client';

import { ReactNode, SyntheticEvent, useState } from 'react';
import { DocumentDuplicateIcon } from '@heroicons/react/24/outline';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/components/ops/opsButtons';
import { KohoRequestError } from '@/repositories/koho/kohoRepository';
import {
  KohoEvent,
  KohoEventField,
  KohoEventInput,
  KohoEvents,
} from '@/types/koho';
import {
  EventDraft,
  copyDraft,
  copySuggestions,
  datePart,
  dayLabel,
  draftErrors,
  hasFormatting,
  moveStart,
  overlappingEvents,
  toInput,
  whenLabel,
  withLength,
} from './eventDraft';

const INPUT =
  'min-h-12 w-full min-w-0 rounded-xl border-2 border-slate-400 bg-white px-2 sm:px-3 text-lg font-normal';
const LENGTHS = [
  [60, '1時間'],
  [90, '1時間半'],
  [120, '2時間'],
  [180, '3時間'],
] as const;

/** 予定の登録・編集の入力。current があれば直す、なければ新しく登録する */
export default function EventForm({
  current,
  initial,
  data,
  today,
  onSave,
  onCancel,
}: Readonly<{
  current: KohoEvent | null;
  initial: EventDraft;
  data: KohoEvents;
  today: string;
  onSave: (input: KohoEventInput) => Promise<void>;
  onCancel: () => void;
}>) {
  const [draft, setDraft] = useState(initial);
  const [copied, setCopied] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const change = (values: Partial<EventDraft>) =>
    setDraft((before) => ({ ...before, ...values }));
  const required = (field: KohoEventField) => data.required.includes(field);

  async function submit(e: SyntheticEvent) {
    e.preventDefault();
    const found = draftErrors(
      draft,
      data.events,
      current?.id ?? null,
      data.required
    );
    setErrors(found);
    if (found.length > 0) return;
    setSaving(true);
    try {
      await onSave(toInput(draft));
    } catch (error) {
      setErrors(
        error instanceof KohoRequestError
          ? error.messages
          : ['保存できませんでした。時間をおいて、もう一度押してください']
      );
      setSaving(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-label={current ? '予定を直す' : '予定を登録する'}
      className="max-w-3xl bg-white border border-slate-300 rounded-2xl p-4 sm:p-6 flex flex-col gap-6"
    >
      <h2 className="text-xl font-bold">
        {current ? '予定を直す' : '予定を登録する'}
      </h2>

      <Labeled label="予定の名前" required>
        <input
          type="text"
          className={INPUT}
          value={draft.title}
          maxLength={100}
          placeholder="例: 夏まつり2027"
          onChange={(e) => change({ title: e.target.value })}
        />
      </Labeled>
      {current && draft.title.trim() !== current.title && (
        <p className="-mt-4 text-base text-amber-900 bg-amber-50 rounded-lg px-3 py-2">
          会議情報（議事録）とつないでいる予定は、名前を変えると議事録を足せなくなることがあります。
        </p>
      )}
      {!current && !copied && (
        <CopySuggestions
          events={copySuggestions(data.events, draft.title, draft.date)}
          searching={draft.title.trim() !== ''}
          onCopy={(source) => {
            setDraft(copyDraft(source, draft.date));
            setCopied(source.title);
          }}
        />
      )}
      {copied && (
        <output className="-mt-3 block text-base text-emerald-900 bg-emerald-50 rounded-lg px-3 py-2">
          「{copied}
          」から写しました。名前と説明の日付などが、今回に合っているか確かめてください。
        </output>
      )}

      <WhenFields
        draft={draft}
        today={today}
        isNew={!current}
        onDraft={setDraft}
      />

      <div className="grid gap-6 sm:grid-cols-2">
        <Choice
          label="場所"
          required={required('venue')}
          value={draft.venue}
          options={data.venues}
          onChange={(venue) => change({ venue })}
        />
        <Choice
          label="カテゴリ"
          required={required('category')}
          value={draft.category}
          options={data.categories}
          onChange={(category) => change({ category })}
        />
      </div>
      <OverlapNotice
        events={overlappingEvents(draft, data.events, current?.id ?? null)}
      />

      {data.owners.length > 0 && (
        <OwnerField
          data={data}
          selected={draft.owners}
          required={required('owners')}
          onChange={(owners) => change({ owners })}
        />
      )}

      <Labeled label="説明" required={required('description')}>
        <textarea
          rows={6}
          className={`${INPUT} py-2`}
          value={draft.description}
          maxLength={5000}
          placeholder="持ち物・申し込み方法・雨のときの対応など"
          onChange={(e) =>
            change({ description: e.target.value, descriptionChanged: true })
          }
        />
      </Labeled>
      {current && hasFormatting(current.description) && (
        <p className="-mt-4 text-base text-amber-900 bg-amber-50 rounded-lg px-3 py-2">
          今の説明には、太字やリンクなどの書式があります。ここで説明を書き直すと、書式は消えます（説明に触らなければ残ります）。
          書式を残して直すときは、
          <a
            href={`${data.listUrl}show#record=${current.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold underline"
          >
            kintone で開いてください
          </a>
          。
        </p>
      )}

      {errors.length > 0 && (
        <ul
          role="alert"
          className="bg-red-50 border border-red-300 text-red-900 rounded-xl p-4 pl-8 list-disc text-base flex flex-col gap-1"
        >
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-col sm:flex-row gap-3">
        <button
          type="submit"
          disabled={saving}
          className={`${PRIMARY_BUTTON} disabled:opacity-60`}
        >
          {submitLabel(saving, current !== null)}
        </button>
        <button
          type="button"
          disabled={saving}
          className={SECONDARY_BUTTON}
          onClick={onCancel}
        >
          やめる
        </button>
      </div>
      <p className="text-base text-gray-600">
        保存すると、すぐに組合員専用ページの「イベント情報」に出ます。
      </p>
    </form>
  );
}

function submitLabel(saving: boolean, editing: boolean): string {
  if (saving) return '保存しています...';
  return editing ? 'この内容で直す' : 'この内容で登録する';
}

const requiredMark = (
  <span className="ml-2 text-sm font-bold text-red-700">必須</span>
);

function Labeled({
  label,
  required = false,
  children,
}: Readonly<{ label: string; required?: boolean; children: ReactNode }>) {
  return (
    <label className="flex flex-col gap-2 text-base font-bold min-w-0">
      <span>
        {label}
        {required && requiredMark}
      </span>
      {children}
    </label>
  );
}

function CopySuggestions({
  events,
  searching,
  onCopy,
}: Readonly<{
  events: KohoEvent[];
  searching: boolean;
  onCopy: (event: KohoEvent) => void;
}>) {
  if (events.length === 0) return null;
  return (
    <div className="-mt-3 bg-ops-soft/50 rounded-xl p-4 flex flex-col gap-2">
      <p className="text-base font-bold">
        {searching
          ? '似た名前の予定から写す'
          : '去年までの、同じ時期の予定から写す'}
      </p>
      <p className="text-base text-gray-700">
        場所・時刻・主催・説明が入ります。名前の年は今回の年に直します。
      </p>
      <ul className="flex flex-col gap-2">
        {events.map((event) => (
          <li key={event.id}>
            <button
              type="button"
              className="w-full flex items-center gap-3 min-h-12 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:border-ops text-left"
              onClick={() => onCopy(event)}
            >
              <DocumentDuplicateIcon
                className="w-6 h-6 shrink-0 text-ops"
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="block text-base font-bold wrap-anywhere">
                  {event.title}
                </span>
                <span className="block text-sm text-gray-600">
                  {event.start.slice(0, 4)}年{dayLabel(datePart(event.start))}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function WhenFields({
  draft,
  today,
  isNew,
  onDraft,
}: Readonly<{
  draft: EventDraft;
  today: string;
  isNew: boolean;
  onDraft: (draft: EventDraft) => void;
}>) {
  const timed = !draft.allDay;
  return (
    <fieldset className="flex flex-col gap-4 min-w-0">
      <legend className="text-base font-bold mb-2">日時{requiredMark}</legend>
      <label className="self-start inline-flex items-center gap-3 min-h-12 text-lg">
        <input
          type="checkbox"
          className="w-6 h-6 accent-ops"
          checked={draft.allDay}
          onChange={(e) => onDraft({ ...draft, allDay: e.target.checked })}
        />
        終日（時刻を決めない）
      </label>
      <div className="grid grid-cols-[11fr_9fr] gap-3 max-w-md">
        <Labeled label="始まりの日">
          <input
            type="date"
            className={INPUT}
            value={draft.date}
            onChange={(e) =>
              onDraft(moveStart(draft, { date: e.target.value }))
            }
          />
        </Labeled>
        {timed && (
          <Labeled label="時刻">
            <input
              type="time"
              aria-label="始まりの時刻"
              className={INPUT}
              value={draft.startTime}
              onChange={(e) =>
                onDraft(moveStart(draft, { startTime: e.target.value }))
              }
            />
          </Labeled>
        )}
      </div>
      <div className="grid grid-cols-[11fr_9fr] gap-3 max-w-md">
        <Labeled label="終わりの日">
          <input
            type="date"
            className={INPUT}
            value={draft.endDate}
            min={draft.date}
            onChange={(e) => onDraft({ ...draft, endDate: e.target.value })}
          />
        </Labeled>
        {timed && (
          <Labeled label="時刻">
            <input
              type="time"
              aria-label="終わりの時刻"
              className={INPUT}
              value={draft.endTime}
              onChange={(e) => onDraft({ ...draft, endTime: e.target.value })}
            />
          </Labeled>
        )}
      </div>
      {timed && draft.date && draft.startTime && (
        <div
          role="group"
          aria-label="長さで終わりの時刻を決める"
          className="flex flex-wrap gap-2"
        >
          {LENGTHS.map(([minutes, label]) => (
            <button
              key={minutes}
              type="button"
              className="min-h-12 px-3 rounded-xl border-2 border-slate-300 bg-white hover:border-ops text-base font-bold"
              onClick={() => onDraft(withLength(draft, minutes))}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            className="min-h-12 px-3 rounded-xl border-2 border-slate-300 bg-white hover:border-ops text-base font-bold"
            onClick={() => onDraft({ ...draft, endTime: '' })}
          >
            終わりは決めない
          </button>
        </div>
      )}
      {draft.date && (
        <p className="text-base text-gray-700">
          {dayLabel(draft.date)}
          {draft.endDate > draft.date && `〜${dayLabel(draft.endDate)}`}
          {isNew && draft.date < today && (
            <span className="ml-2 font-bold text-amber-900">
              過ぎた日です。日付を確かめてください
            </span>
          )}
        </p>
      )}
    </fieldset>
  );
}

function Choice({
  label,
  required,
  value,
  options,
  onChange,
}: Readonly<{
  label: string;
  required: boolean;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}>) {
  // kintone の選択肢から外された値でも、今の値は消さずに出す
  const all = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <Labeled label={label} required={required}>
      <select
        className={INPUT}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">選んでください</option>
        {all.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </Labeled>
  );
}

function OverlapNotice({ events }: Readonly<{ events: KohoEvent[] }>) {
  if (events.length === 0) return null;
  return (
    <output className="-mt-2 block text-base text-amber-900 bg-amber-50 rounded-lg px-3 py-2">
      同じ場所で、時間が重なる予定があります（このまま保存もできます）。
      {events.map((event) => (
        <span key={event.id} className="block font-bold">
          {dayLabel(datePart(event.start))} {whenLabel(event)} {event.title}
        </span>
      ))}
    </output>
  );
}

function OwnerField({
  data,
  selected,
  required,
  onChange,
}: Readonly<{
  data: KohoEvents;
  selected: string[];
  required: boolean;
  onChange: (owners: string[]) => void;
}>) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-base font-bold mb-2">
        主催{required && requiredMark}
      </legend>
      <div className="flex flex-wrap gap-2">
        {data.owners.map(({ code, name }) => {
          const checked = selected.includes(code);
          return (
            <label
              key={code}
              className={`inline-flex items-center gap-2 min-h-12 px-3 rounded-xl border-2 text-base ${
                checked
                  ? 'border-ops bg-ops-soft font-bold'
                  : 'border-slate-300 bg-white'
              }`}
            >
              <input
                type="checkbox"
                className="w-5 h-5 accent-ops"
                checked={checked}
                onChange={() =>
                  onChange(
                    checked
                      ? selected.filter((c) => c !== code)
                      : [...selected, code]
                  )
                }
              />
              {name}
            </label>
          );
        })}
      </div>
      <p className="text-base text-gray-600 mt-2">
        これまでの予定で使った主催が出ます。ここにない主催は、一度 kintone
        で登録すると、次から選べます。
      </p>
    </fieldset>
  );
}
