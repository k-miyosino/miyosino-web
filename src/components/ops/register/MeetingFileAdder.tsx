'use client';

import { useState } from 'react';
import { datePart, dayLabel } from '@/components/ops/events/eventDraft';
import { ErrorList } from '@/components/ops/formParts';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/components/ops/opsButtons';
import {
  attachKohoMeetingFile,
  markKohoMeetingNone,
} from '@/repositories/koho/kohoRepository';
import { KohoMeeting, KohoMeetingFileKind } from '@/types/koho';
import { FileField } from './RegisterParts';
import { AUDIO_TYPES, DOCUMENT_TYPES, missingKinds } from './registerDraft';
import { useSubmit } from './useRegister';

const KINDS: Record<KohoMeetingFileKind, { label: string; accept: string }> = {
  minutes: { label: '議事録', accept: DOCUMENT_TYPES },
  audio: { label: '音声', accept: AUDIO_TYPES },
};

interface Target {
  meeting: KohoMeeting;
  kind: KohoMeetingFileKind;
}

/** 登録してある会議に、まだない議事録か音声を足す。議事録は、会議のあと何日もたってからできるため */
export default function MeetingFileAdder({
  meetings,
  canMarkNone,
  onAdded,
}: Readonly<{
  meetings: KohoMeeting[];
  canMarkNone: boolean;
  onAdded: (message: string) => void;
}>) {
  const [target, setTarget] = useState<Target | null>(null);
  if (meetings.length === 0) return null;
  return (
    <section className="max-w-3xl bg-white border border-slate-300 rounded-2xl p-4 sm:p-6">
      <h2 className="text-xl font-bold">登録した会議に足す</h2>
      <p className="text-base text-gray-600 mt-1">
        議事録か音声が、まだ付いていない最近の会議です。
      </p>
      <ul className="mt-3 divide-y divide-slate-200">
        {meetings.map((meeting) => (
          <li key={meeting.id} className="py-3 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <p className="flex-1 min-w-0 text-base wrap-anywhere">
                <span className="font-bold">{meeting.title}</span>
                <span className="block text-gray-600">
                  {dayLabel(datePart(meeting.start))}・{meeting.category}
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                {missingKinds(meeting).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className={SECONDARY_BUTTON}
                    aria-expanded={
                      target?.meeting.id === meeting.id && target.kind === kind
                    }
                    onClick={() => setTarget({ meeting, kind })}
                  >
                    {KINDS[kind].label}を足す
                    <span className="sr-only">（{meeting.title}）</span>
                  </button>
                ))}
              </div>
            </div>
            {target?.meeting.id === meeting.id && (
              <AddFile
                key={target.kind}
                target={target}
                canMarkNone={canMarkNone}
                onCancel={() => setTarget(null)}
                onAdded={(message) => {
                  setTarget(null);
                  onAdded(message);
                }}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function AddFile({
  target: { meeting, kind },
  canMarkNone,
  onCancel,
  onAdded,
}: Readonly<{
  target: Target;
  canMarkNone: boolean;
  onCancel: () => void;
  onAdded: (message: string) => void;
}>) {
  const [files, setFiles] = useState<File[]>([]);
  const { errors, progress, saving, submit } = useSubmit('minutes');
  const { label, accept } = KINDS[kind];

  async function add() {
    const [file] = files;
    const ok = await submit(
      file ? [] : [`${label}のファイルを選んでください`],
      async (upload) =>
        attachKohoMeetingFile(meeting.id, kind, await upload(file))
    );
    if (ok) onAdded(`「${meeting.title}」に${label}を足しました`);
  }

  async function markNone() {
    const ok = await submit([], () => markKohoMeetingNone(meeting.id, kind));
    if (ok) onAdded(`「${meeting.title}」を、${label}なしにしました`);
  }

  return (
    <div className="bg-ops-soft/50 rounded-xl p-4 flex flex-col gap-4">
      <FileField
        label={label}
        accept={accept}
        files={files}
        onChange={setFiles}
      />
      <ErrorList messages={errors} />
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={saving}
          className={`${PRIMARY_BUTTON} disabled:opacity-60`}
          onClick={() => void add()}
        >
          この会議に足す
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
      {canMarkNone && (
        <p className="text-base">
          この会議に{label}がないときは、
          <button
            type="button"
            disabled={saving}
            className="min-h-11 text-ops font-bold underline"
            onClick={() => void markNone()}
          >
            「{label}なし」にする
          </button>
          と、この一覧に出なくなります。
        </p>
      )}
      <output className="block text-lg font-bold empty:hidden wrap-anywhere">
        {progress}
      </output>
    </div>
  );
}
