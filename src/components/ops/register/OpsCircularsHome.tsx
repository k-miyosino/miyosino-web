'use client';

import { SyntheticEvent, useRef, useState } from 'react';
import { DocumentDuplicateIcon } from '@heroicons/react/24/outline';
import { todayJst } from '@/components/member/office/officeReservations';
import { Choice, ErrorList, INPUT, Labeled } from '@/components/ops/formParts';
import {
  addKohoCircular,
  fetchKohoCirculars,
} from '@/repositories/koho/kohoRepository';
import { KohoCirculars } from '@/types/koho';
import {
  DoneNotice,
  FORM_CARD,
  FileField,
  RegisterPage,
  SubmitArea,
} from './RegisterParts';
import {
  CircularDraft,
  DOCUMENT_TYPES,
  circularErrors,
  lastDistributor,
  suggestCircularTitle,
} from './registerDraft';
import { useRegisterData, useSubmit } from './useRegister';

/** 回覧板・配布資料の登録（/ops/circulars/。OPS-PORTAL.md 2-6）。「組合員への発信」から開く */
export default function OpsCircularsHome() {
  const { data, state, load } = useRegisterData(fetchKohoCirculars);
  const [done, setDone] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);

  const registered = (title: string) => {
    setDone(`「${title}」を登録しました`);
    // 入力を空にして、続けて登録できるようにする
    setRound((n) => n + 1);
    topRef.current?.scrollIntoView?.({ block: 'start' });
    void load();
  };

  return (
    <div ref={topRef} className="scroll-mt-24">
      <RegisterPage
        title="回覧板・配布資料を登録する"
        icon={DocumentDuplicateIcon}
        appKey="circulars"
        state={state}
        onRetry={() => void load()}
      >
        <DoneNotice
          message={done}
          href="/member/circulars"
          linkLabel="組合員専用ページで見る"
        />
        {data && (
          <CircularForm key={round} data={data} onRegistered={registered} />
        )}
      </RegisterPage>
    </div>
  );
}

function CircularForm({
  data,
  onRegistered,
}: Readonly<{
  data: KohoCirculars;
  onRegistered: (title: string) => void;
}>) {
  const [draft, setDraft] = useState<CircularDraft>(() => ({
    title: '',
    date: todayJst(),
    category: '',
    distributor: '',
    file: null,
  }));
  // 配布元を自分で書いたら、カテゴリを変えても書き換えない
  const [distributorEdited, setDistributorEdited] = useState(false);
  const { errors, progress, submit } = useSubmit('circulars');
  const change = (values: Partial<CircularDraft>) =>
    setDraft((before) => ({ ...before, ...values }));

  const suggested = suggestCircularTitle(
    data.circulars,
    draft.category,
    draft.date
  );
  const distributors = [
    ...new Set(data.circulars.map((item) => item.distributor)),
  ].filter(Boolean);

  async function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    const { file } = draft;
    const title = draft.title.trim();
    const ok = await submit(circularErrors(draft, data), async (upload) => {
      if (!file) return;
      await addKohoCircular({
        title,
        date: draft.date,
        category: draft.category,
        distributor: draft.distributor.trim(),
        fileKey: await upload(file),
      });
    });
    if (ok) onRegistered(title);
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-label="回覧板・配布資料を登録する"
      className={FORM_CARD}
    >
      <FileField
        label="ファイル"
        hint="PDF をおすすめします（画面の中で開けます）。"
        accept={DOCUMENT_TYPES}
        files={draft.file ? [draft.file] : []}
        required
        onChange={(files) => change({ file: files[0] ?? null })}
      />
      <div className="grid gap-6 sm:grid-cols-2">
        <Choice
          label="カテゴリ"
          required
          value={draft.category}
          options={data.categories}
          onChange={(category) =>
            change({
              category,
              ...(distributorEdited
                ? {}
                : { distributor: lastDistributor(data.circulars, category) }),
            })
          }
        />
        <Labeled label="配布日" required>
          <input
            type="date"
            className={INPUT}
            value={draft.date}
            onChange={(e) => change({ date: e.target.value })}
          />
        </Labeled>
      </div>
      <div className="flex flex-col gap-3">
        <Labeled label="題名" required>
          <input
            type="text"
            className={INPUT}
            value={draft.title}
            maxLength={100}
            onChange={(e) => change({ title: e.target.value })}
          />
        </Labeled>
        {suggested && suggested !== draft.title && (
          <button
            type="button"
            className="self-start min-h-12 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-ops text-left text-base wrap-anywhere"
            onClick={() => change({ title: suggested })}
          >
            前回にならって「<span className="font-bold">{suggested}</span>
            」にする
          </button>
        )}
      </div>
      <Labeled label="配布元" required>
        <input
          type="text"
          list="circular-distributors"
          className={INPUT}
          value={draft.distributor}
          maxLength={100}
          placeholder="例: 事務局"
          onChange={(e) => {
            setDistributorEdited(true);
            change({ distributor: e.target.value });
          }}
        />
        <datalist id="circular-distributors">
          {distributors.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </Labeled>
      <ErrorList messages={errors} />
      <SubmitArea
        progress={progress}
        note="登録すると、すぐに組合員専用ページの「回覧板・配布資料」に出ます。直す・消すときは kintone を開いてください。"
      />
    </form>
  );
}
