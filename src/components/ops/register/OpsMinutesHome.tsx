'use client';

import { SyntheticEvent, useRef, useState } from 'react';
import Link from 'next/link';
import { UserGroupIcon } from '@heroicons/react/24/outline';
import { todayJst } from '@/components/member/office/officeReservations';
import { datePart, dayLabel } from '@/components/ops/events/eventDraft';
import { Choice, ErrorList, INPUT, Labeled } from '@/components/ops/formParts';
import {
  addKohoMeeting,
  fetchKohoMinutes,
} from '@/repositories/koho/kohoRepository';
import { KohoMeetingFileKind, KohoMinutes } from '@/types/koho';
import MeetingFileAdder from './MeetingFileAdder';
import {
  DoneNotice,
  FORM_CARD,
  FileField,
  RegisterPage,
  SubmitArea,
} from './RegisterParts';
import {
  AUDIO_TYPES,
  DOCUMENT_TYPES,
  EMPTY_MEETING,
  MeetingDraft,
  baseName,
  eventChoices,
  meetingErrors,
  meetingsWaitingFiles,
  proposeMeeting,
} from './registerDraft';
import { useRegisterData, useSubmit } from './useRegister';

/**
 * 会議情報の登録（/ops/minutes/。OPS-PORTAL.md 2-6）。「組合員への発信」から開く。
 * 新しい会議の登録と、登録してある会議に議事録・音声をあとから足すのに使う
 */
export default function OpsMinutesHome() {
  const { data, state, load } = useRegisterData(fetchKohoMinutes);
  const [today] = useState(() => todayJst());
  const [done, setDone] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);

  const finished = (message: string) => {
    setDone(message);
    topRef.current?.scrollIntoView?.({ block: 'start' });
    void load();
  };

  return (
    <div ref={topRef} className="scroll-mt-24">
      <RegisterPage
        title="会議情報を登録する"
        icon={UserGroupIcon}
        appKey="minutes"
        state={state}
        onRetry={() => void load()}
      >
        <DoneNotice
          message={done}
          href="/member/minutes"
          linkLabel="組合員専用ページで見る"
        />
        {data && (
          <>
            <MeetingFileAdder
              meetings={meetingsWaitingFiles(data.meetings, today)}
              canMarkNone={data.canMarkNone}
              onAdded={finished}
            />
            <MeetingForm
              key={round}
              data={data}
              today={today}
              onRegistered={(title) => {
                setRound((n) => n + 1);
                finished(`「${title}」を登録しました`);
              }}
            />
          </>
        )}
      </RegisterPage>
    </div>
  );
}

type TextKey = 'title' | 'date' | 'time' | 'venue' | 'publishDate';

function MeetingForm({
  data,
  today,
  onRegistered,
}: Readonly<{
  data: KohoMinutes;
  today: string;
  onRegistered: (title: string) => void;
}>) {
  const [draft, setDraft] = useState<MeetingDraft>(EMPTY_MEETING);
  // 自分で書き直した項目は、予定やカテゴリを変えても候補で上書きしない
  const [edited, setEdited] = useState<readonly TextKey[]>([]);
  const { errors, progress, submit } = useSubmit('minutes');
  const change = (values: Partial<MeetingDraft>) =>
    setDraft((before) => ({ ...before, ...values }));
  const write = (key: TextKey, value: string) => {
    setEdited((before) => [...before, key]);
    change({ [key]: value });
  };
  const pick = (values: { event?: string; category?: string }) => {
    const next = { ...draft, ...values };
    const proposal = Object.entries(
      proposeMeeting(next.event, next.category, data)
    ).filter(([key]) => !edited.includes(key as TextKey));
    setDraft({ ...next, ...Object.fromEntries(proposal) });
  };

  // ファイルを選んだら、「なし」のチェックは外す
  const without = (kind: KohoMeetingFileKind) =>
    draft.none.filter((k) => k !== kind);
  /** ファイルを選んでいないときだけ出す「なし」のチェック */
  const none = (kind: KohoMeetingFileKind, label: string) =>
    data.canMarkNone &&
    draft[kind].length === 0 && (
      <label className="-mt-4 min-h-12 self-start flex items-center gap-3 text-base">
        <input
          type="checkbox"
          className="w-6 h-6 accent-ops"
          checked={draft.none.includes(kind)}
          onChange={(e) =>
            change({
              none: e.target.checked
                ? [...draft.none, kind]
                : draft.none.filter((k) => k !== kind),
            })
          }
        />
        この会議に{label}はない
      </label>
    );

  async function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    const title = draft.title.trim();
    const ok = await submit(meetingErrors(draft, data), async (upload) => {
      // 大きな音声を同時に送ると途中で切れやすいので、1 つずつ送る
      const audio: string[] = [];
      for (const file of draft.audio) audio.push(await upload(file));
      const minutes: string[] = [];
      for (const file of draft.minutes) minutes.push(await upload(file));
      const materials: { title: string; fileKey: string }[] = [];
      for (const material of draft.materials) {
        materials.push({
          title: material.title.trim(),
          fileKey: await upload(material.file),
        });
      }
      await addKohoMeeting({
        title,
        category: draft.category,
        event: draft.event,
        start: `${draft.date}T${draft.time}`,
        publishDate: draft.publishDate,
        venue: draft.venue,
        audio,
        minutes,
        materials,
        none: draft.none,
      });
    });
    if (ok) onRegistered(title);
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-label="新しい会議を登録する"
      className={FORM_CARD}
    >
      <h2 className="text-xl font-bold">新しい会議を登録する</h2>
      <div className="flex flex-col gap-2">
        <Labeled label="予定" required>
          <select
            className={INPUT}
            value={draft.event}
            onChange={(e) => pick({ event: e.target.value })}
          >
            <option value="">選んでください</option>
            {eventChoices(data.events, today).map(({ title, start }) => (
              <option key={title} value={title}>
                {start.slice(0, 4)}年{dayLabel(datePart(start))} {title}
              </option>
            ))}
          </select>
        </Labeled>
        <p className="text-base text-gray-600">
          ここにないときは、先に
          <Link href="/ops/events" className="text-ops font-bold underline">
            予定のカレンダー
          </Link>
          で登録してください。
        </p>
      </div>
      <Choice
        label="カテゴリ"
        required
        value={draft.category}
        options={data.categories}
        onChange={(category) => pick({ category })}
      />
      <Labeled label="会議名" required>
        <input
          type="text"
          className={INPUT}
          value={draft.title}
          maxLength={100}
          onChange={(e) => write('title', e.target.value)}
        />
      </Labeled>
      <div className="grid gap-6 sm:grid-cols-2">
        <Labeled label="開催日" required>
          <input
            type="date"
            className={INPUT}
            value={draft.date}
            onChange={(e) => {
              write('date', e.target.value);
              if (!edited.includes('publishDate')) {
                change({ publishDate: e.target.value });
              }
            }}
          />
        </Labeled>
        <Labeled label="始まりの時刻" required>
          <input
            type="time"
            className={INPUT}
            value={draft.time}
            onChange={(e) => write('time', e.target.value)}
          />
        </Labeled>
        {data.venues.length > 0 ? (
          <Choice
            label="場所"
            required
            value={draft.venue}
            options={data.venues}
            onChange={(venue) => write('venue', venue)}
          />
        ) : (
          <Labeled label="場所" required>
            <input
              type="text"
              className={INPUT}
              value={draft.venue}
              onChange={(e) => write('venue', e.target.value)}
            />
          </Labeled>
        )}
        <Labeled label="公開日" required>
          <input
            type="date"
            className={INPUT}
            value={draft.publishDate}
            onChange={(e) => write('publishDate', e.target.value)}
          />
        </Labeled>
      </div>

      <FileField
        label="音声"
        hint="1つ 99 MB まで。大きいと、送るのに数分かかることがあります。"
        accept={AUDIO_TYPES}
        files={draft.audio}
        multiple
        onChange={(audio) => change({ audio, none: without('audio') })}
      />
      {none('audio', '音声')}
      <FileField
        label="議事録"
        hint="まだなければ、あとから足せます。"
        accept={DOCUMENT_TYPES}
        files={draft.minutes}
        onChange={(minutes) => change({ minutes, none: without('minutes') })}
      />
      {none('minutes', '議事録')}
      <FileField
        label="資料"
        accept={DOCUMENT_TYPES}
        files={draft.materials.map(({ file }) => file)}
        multiple
        onChange={(files) =>
          change({
            materials: files.map(
              (file) =>
                draft.materials.find((m) => m.file === file) ?? {
                  file,
                  title: baseName(file.name),
                }
            ),
          })
        }
      />
      {draft.materials.map((material, index) => (
        <Labeled
          key={`${material.file.name}-${material.file.lastModified}-${material.file.size}`}
          label={`「${material.file.name}」の資料名`}
        >
          <input
            type="text"
            className={INPUT}
            value={material.title}
            maxLength={100}
            onChange={(e) =>
              change({
                materials: draft.materials.map((m, i) =>
                  i === index ? { ...m, title: e.target.value } : m
                ),
              })
            }
          />
        </Labeled>
      ))}

      {draft.date > today && (
        <p className="text-base text-amber-900 bg-amber-50 rounded-lg px-3 py-2">
          開催日が、まだ来ていない日です。日付を確かめてください。
        </p>
      )}
      <ErrorList messages={errors} />
      <SubmitArea
        progress={progress}
        note="登録すると、すぐに組合員専用ページの「会議情報」に出ます。直す・消すときは kintone を開いてください。"
      />
    </form>
  );
}
