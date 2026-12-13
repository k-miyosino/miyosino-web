'use client';

import { ReactNode, useId, useState } from 'react';
import {
  OfficeInputError,
  applyOfficeRecord,
  previewOfficeRecord,
} from '@/repositories/office/officeRepository';
import {
  OfficeLedgerPreview,
  OfficeLedgerResult,
  OfficeOwnership,
  OfficeParking,
  OfficeRecordInput,
  OfficeUnitDetail,
} from '@/types/office';
import { newSubmitKey } from './officeLedger';
import {
  earliestEditable,
  latestFee,
  monthLabel,
  monthOptions,
  parseFeeInput,
} from './officeRecords';
import { formatPeriod, formatYen, personName } from './officeUnits';

/** 何をするか（住戸の詳細のボタンから選ぶ） */
export type RecordMode =
  | { type: '駐車場の登録' }
  | { type: '駐車場の終了'; parking: OfficeParking }
  | { type: '駐車場の変更'; parking: OfficeParking }
  | { type: '所有期間の変更'; ownership: OfficeOwnership };

interface Props {
  mode: RecordMode;
  detail: OfficeUnitDetail;
  /** 住戸の詳細に戻る（changed は台帳に反映したか。反映したら詳細を読み直す） */
  onClose: (changed: boolean) => void;
}

const TITLES: Record<RecordMode['type'], string> = {
  駐車場の登録: '駐車場の契約を登録する',
  駐車場の終了: '駐車場の契約を終える',
  駐車場の変更: '駐車場の契約を直す',
  所有期間の変更: '所有の期間を直す',
};

/** 契約を選べる月の数（今月から） */
const MONTH_COUNT = 25;

const PRIMARY_BUTTON =
  'text-xl font-bold min-h-14 px-8 rounded-xl bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50';
const SECONDARY_BUTTON =
  'text-lg font-bold min-h-14 px-6 rounded-xl border-2 border-gray-500 bg-white hover:bg-gray-50 disabled:opacity-50';
const FIELD = 'flex flex-col gap-2 text-lg';
const INPUT =
  'min-h-12 rounded-lg border-2 border-gray-400 px-3 text-lg bg-white focus:border-blue-700';

interface Draft {
  startMonth: string;
  endMonth: string;
  fee: string;
  startDate: string;
  endDate: string;
}

function initialDraft(mode: RecordMode, detail: OfficeUnitDetail): Draft {
  const thisMonth = detail.date.slice(0, 7);
  if (mode.type === '駐車場の登録') {
    return {
      startMonth: monthOptions(detail.date, 2)[1],
      endMonth: '',
      fee: latestFee(detail.parkings),
      startDate: '',
      endDate: '',
    };
  }
  if (mode.type === '所有期間の変更') {
    return {
      startMonth: '',
      endMonth: '',
      fee: '',
      startDate: mode.ownership.startDate ?? '',
      endDate: mode.ownership.endDate ?? '',
    };
  }
  const p = mode.parking;
  return {
    startMonth: p.startDate?.slice(0, 7) ?? thisMonth,
    endMonth:
      mode.type === '駐車場の終了'
        ? (p.endDate?.slice(0, 7) ?? thisMonth)
        : (p.endDate?.slice(0, 7) ?? ''),
    fee: p.fee === null ? '' : String(p.fee),
    startDate: '',
    endDate: '',
  };
}

/** 入力から送る内容を作る。足りなければエラーの文 */
function toInput(
  mode: RecordMode,
  draft: Draft,
  submitKey: string,
  propertyName: string
): OfficeRecordInput | string[] {
  const base = { submitKey, propertyName };
  if (mode.type === '所有期間の変更') {
    if (!draft.startDate) return ['開始日を入れてください'];
    return {
      ...base,
      type: mode.type,
      ownershipId: mode.ownership.id,
      startDate: draft.startDate,
      endDate: draft.endDate,
    };
  }
  if (mode.type === '駐車場の終了') {
    return {
      ...base,
      type: mode.type,
      parkingId: mode.parking.id,
      endMonth: draft.endMonth,
    };
  }
  const fee = parseFeeInput(draft.fee);
  if (fee === null) return ['月額を数字（円）で入れてください'];
  if (mode.type === '駐車場の登録') {
    return { ...base, type: mode.type, startMonth: draft.startMonth, fee };
  }
  return {
    ...base,
    type: mode.type,
    parkingId: mode.parking.id,
    startMonth: draft.startMonth,
    endMonth: draft.endMonth,
    fee,
  };
}

/**
 * 所有状況・駐車場の契約の登録・更新（事務員専用ページ。OFFICE.md 0-7）。
 * 入力 →「確かめる」（台帳がどう変わるかを Worker に聞く）→「台帳に反映する」の順。反映したあとも、今日のうちなら取り消せる
 */
export default function OfficeRecordForm({
  mode,
  detail,
  onClose,
}: Readonly<Props>) {
  const [draft, setDraft] = useState<Draft>(() => initialDraft(mode, detail));
  // 送り直しても同じキーを使い、二重に反映されないようにする
  const [submitKey] = useState(() => newSubmitKey());
  const [errors, setErrors] = useState<string[]>([]);
  const [preview, setPreview] = useState<OfficeLedgerPreview | null>(null);
  const [result, setResult] = useState<OfficeLedgerResult | null>(null);
  const [sending, setSending] = useState(false);

  const update = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setPreview(null);
  };

  const run = async (apply: boolean) => {
    const input = toInput(mode, draft, submitKey, detail.unit.name);
    if (Array.isArray(input)) {
      setErrors(input);
      return;
    }
    setErrors([]);
    setSending(true);
    try {
      if (apply) setResult(await applyOfficeRecord(input));
      else setPreview(await previewOfficeRecord(input));
    } catch (e) {
      setErrors(
        e instanceof OfficeInputError
          ? e.messages
          : [
              apply
                ? '台帳に反映できませんでした。通信の状態を確かめて、もう一度「台帳に反映する」を押してください（二重には反映されません）。'
                : '確かめられませんでした。時間をおいて、もう一度押してください。',
            ]
      );
    } finally {
      setSending(false);
    }
  };

  if (result) {
    return (
      <RecordDone
        result={result}
        summary={result.summary ?? preview?.summary ?? []}
        notices={result.notices ?? preview?.notices ?? []}
        onClose={() => onClose(true)}
      />
    );
  }

  const unit = detail.unit;
  return (
    <section className="flex flex-col gap-6 text-gray-900">
      <div className="flex flex-col gap-1">
        <p className="text-base text-gray-600">
          {unit.building}号棟 {unit.room}号室（{unit.name}）
        </p>
        <h2 className="text-2xl font-bold">{TITLES[mode.type]}</h2>
      </div>

      <div className="bg-white border border-gray-300 rounded-2xl p-6 sm:p-8 flex flex-col gap-6">
        <Target mode={mode} detail={detail} />
        <Fields mode={mode} detail={detail} draft={draft} onChange={update} />
        <p className="text-base text-gray-600">
          {monthLabel(earliestEditable(detail.date).slice(0, 7))}
          より前の期間は、ここでは変えられません（請求を締めた月を変えないため）。前の月を直すときは、管理者に頼んでください。
        </p>
      </div>

      {preview && (
        <div className="bg-white border-2 border-blue-700 rounded-2xl p-6 sm:p-8 flex flex-col gap-4">
          <h3 className="text-xl font-bold">台帳がこう変わります（確認）</h3>
          <ol className="list-decimal pl-7 flex flex-col gap-2 text-lg">
            {preview.summary.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
          {preview.warnings.map((warning) => (
            <p
              key={warning}
              className="text-base text-amber-900 bg-amber-50 rounded-lg px-4 py-3"
            >
              {warning}
            </p>
          ))}
          <p className="text-base text-gray-700">
            まちがいがなければ「台帳に反映する」を押してください。反映したあとも、今日のうちなら「今日の更新」から取り消せます。
          </p>
        </div>
      )}

      {errors.length > 0 && (
        <div
          role="alert"
          className="bg-red-50 border border-red-300 text-red-900 rounded-lg p-4 text-lg"
        >
          {errors.map((e) => (
            <p key={e}>{e}</p>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onClose(false)}
          disabled={sending}
          className={SECONDARY_BUTTON}
        >
          やめる
        </button>
        {preview ? (
          <button
            type="button"
            onClick={() => run(true)}
            disabled={sending}
            className={PRIMARY_BUTTON}
          >
            {sending ? '反映しています...' : '台帳に反映する'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => run(false)}
            disabled={sending}
            className={PRIMARY_BUTTON}
          >
            {sending ? '確かめています...' : '確かめる →'}
          </button>
        )}
      </div>
    </section>
  );
}

/** 何を変えるか（契約者・今の契約・今の所有） */
function Target({
  mode,
  detail,
}: Readonly<{ mode: RecordMode; detail: OfficeUnitDetail }>) {
  const name = detail.unit.name;
  if (mode.type === '駐車場の登録') {
    const owner = detail.ownerships.find((o) => o.current);
    return (
      <p className="text-lg">
        契約者:{' '}
        <span className="font-bold">
          {owner
            ? `${personName(owner.member, name, owner.fullName)} 様`
            : '（いま所有している組合員がいません）'}
        </span>
        <span className="block text-base text-gray-600">
          契約者は、いまこの住戸を所有している組合員です（賃借人が使う区画も、契約者は所有者）。
        </span>
      </p>
    );
  }
  if (mode.type === '所有期間の変更') {
    const o = mode.ownership;
    return (
      <p className="text-lg">
        <span className="font-bold">
          {personName(o.member, name, o.fullName)} 様
        </span>
        の所有（いま {formatPeriod(o.startDate, o.endDate)}・{o.status}）
      </p>
    );
  }
  const p = mode.parking;
  return (
    <p className="text-lg">
      <span className="font-bold">
        {personName(p.member, name, p.fullName)} 様
      </span>
      の駐車場の契約（いま {formatPeriod(p.startDate, p.endDate)}・月額{' '}
      {formatYen(p.fee)}）
    </p>
  );
}

function MonthSelect({
  label,
  value,
  options,
  onChange,
  emptyLabel,
  hint,
}: Readonly<{
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  /** 空（終了日なし）を選べるときの表示 */
  emptyLabel?: string;
  hint?: string;
}>) {
  return (
    <Field
      label={label}
      hint={hint}
      render={(id, hintId) => (
        <select
          id={id}
          aria-describedby={hintId}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${INPUT} max-w-xs`}
        >
          {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
          {options.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
            </option>
          ))}
        </select>
      )}
    />
  );
}

/** ラベルと説明（hint）を入力欄に結び付ける（読み上げでも、ラベルだけが欄の名前になる） */
function Field({
  label,
  hint,
  render,
}: Readonly<{
  label: string;
  hint?: string;
  render: (id: string, hintId: string | undefined) => ReactNode;
}>) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className={FIELD}>
      <label htmlFor={id} className="font-bold">
        {label}
      </label>
      {render(id, hintId)}
      {hint && (
        <p id={hintId} className="text-base text-gray-600">
          {hint}
        </p>
      )}
    </div>
  );
}

function FeeInput({
  value,
  onChange,
}: Readonly<{ value: string; onChange: (v: string) => void }>) {
  return (
    <Field
      label="月額（円）"
      render={(id) => (
        <input
          id={id}
          type="text"
          inputMode="numeric"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${INPUT} max-w-xs`}
          placeholder="例: 3000"
        />
      )}
    />
  );
}

function Fields({
  mode,
  detail,
  draft,
  onChange,
}: Readonly<{
  mode: RecordMode;
  detail: OfficeUnitDetail;
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
}>) {
  const today = detail.date;
  if (mode.type === '駐車場の登録') {
    return (
      <>
        <MonthSelect
          label="何月分から"
          value={draft.startMonth}
          options={monthOptions(today, MONTH_COUNT)}
          onChange={(startMonth) => onChange({ startMonth })}
          hint="その月の 1 日から契約が始まり、その月の分から駐車場代が請求されます"
        />
        <FeeInput value={draft.fee} onChange={(fee) => onChange({ fee })} />
      </>
    );
  }
  if (mode.type === '駐車場の終了') {
    return (
      <MonthSelect
        label="何月分まで"
        value={draft.endMonth}
        options={monthOptions(
          today,
          MONTH_COUNT,
          mode.parking.endDate?.slice(0, 7)
        )}
        onChange={(endMonth) => onChange({ endMonth })}
        hint="その月の末日で契約が終わり、その月の分まで駐車場代が請求されます"
      />
    );
  }
  if (mode.type === '駐車場の変更') {
    const p = mode.parking;
    return (
      <>
        <MonthSelect
          label="何月分から"
          value={draft.startMonth}
          options={monthOptions(today, MONTH_COUNT, p.startDate?.slice(0, 7))}
          onChange={(startMonth) => onChange({ startMonth })}
          hint="すでに始まっている契約の開始は変えられません"
        />
        <MonthSelect
          label="何月分まで"
          value={draft.endMonth}
          options={monthOptions(today, MONTH_COUNT, p.endDate?.slice(0, 7))}
          onChange={(endMonth) => onChange({ endMonth })}
          emptyLabel="終わりを決めない（続く）"
        />
        <FeeInput value={draft.fee} onChange={(fee) => onChange({ fee })} />
      </>
    );
  }
  return (
    <>
      <Field
        label="開始日"
        render={(id) => (
          <input
            id={id}
            type="date"
            value={draft.startDate}
            onChange={(e) => onChange({ startDate: e.target.value })}
            className={`${INPUT} max-w-xs`}
          />
        )}
      />
      <Field
        label="終了日"
        hint="所有が続いているときは、空のままにします"
        render={(id, hintId) => (
          <input
            id={id}
            type="date"
            aria-describedby={hintId}
            value={draft.endDate}
            onChange={(e) => onChange({ endDate: e.target.value })}
            className={`${INPUT} max-w-xs`}
          />
        )}
      />
      {draft.endDate && (
        <button
          type="button"
          onClick={() => onChange({ endDate: '' })}
          className="self-start text-lg font-medium text-blue-700 hover:text-blue-900 min-h-11"
        >
          終了日を消す（所有が続く）
        </button>
      )}
    </>
  );
}

function RecordDone({
  result,
  summary,
  notices,
  onClose,
}: Readonly<{
  result: OfficeLedgerResult;
  summary: string[];
  notices: string[];
  onClose: () => void;
}>) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(notices.join('\n'));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <section className="flex flex-col gap-6 text-gray-900">
      <div className="bg-green-50 border-2 border-green-700 rounded-2xl p-6 sm:p-8 flex flex-col gap-3">
        <h2 className="text-2xl font-bold">
          {result.duplicate ? 'すでに反映されています' : '台帳に反映しました'}
        </h2>
        <p className="text-xl">
          記録番号 <span className="text-3xl font-bold">{result.logId}</span>
        </p>
        {summary.length > 0 && (
          <ul className="list-disc pl-6 flex flex-col gap-1 text-lg">
            {summary.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        <p className="text-lg">
          まちがえたときは、今日のうちなら「今日の更新」から取り消せます。
        </p>
      </div>
      {notices.length > 0 && (
        <div className="bg-white border border-gray-300 rounded-2xl p-6 flex flex-col gap-3">
          <h3 className="text-xl font-bold">知らせること</h3>
          <ul className="list-disc pl-6 flex flex-col gap-2 text-lg">
            {notices.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={copy}
            className="self-start text-lg font-bold min-h-12 px-5 rounded-xl border-2 border-blue-700 text-blue-800 hover:bg-blue-50"
          >
            {copied ? 'コピーしました' : 'まとめてコピーする'}
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={onClose}
        className={`${PRIMARY_BUTTON} self-start`}
      >
        住戸の画面に戻る
      </button>
    </section>
  );
}
