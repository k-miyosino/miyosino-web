'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  OfficeInputError,
  applyOfficeLedger,
  fetchOfficeUnits,
  previewOfficeLedger,
} from '@/repositories/office/officeRepository';
import {
  OfficeLedgerPreview,
  OfficeLedgerResult,
  OfficeLedgerType,
  OfficeUnit,
} from '@/types/office';
import BuildingMap from './BuildingMap';
import { groupUnitsByBuilding, ownerName } from './officeUnits';
import {
  LedgerDraft,
  STEP_TITLES,
  displayPreview,
  emptyDraft,
  newSubmitKey,
  propertyCode,
  stepsFor,
  toLedgerInput,
  validateStep,
} from './officeLedger';

interface Props {
  /** 手続き（事務員ページのメニューで選ぶ） */
  type: OfficeLedgerType;
  /** メニューに戻る */
  onDone: () => void;
}

const INPUT_CLASS =
  'w-full text-lg border-2 border-gray-300 rounded-lg px-4 py-3 focus:border-blue-700 focus:outline-none';
const LABEL_CLASS = 'flex flex-col gap-2 text-lg font-medium';
const PRIMARY_BUTTON =
  'text-xl font-bold min-h-14 px-10 rounded-xl bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50';

/** 上に出す手続きの名前 */
const FORM_TITLES: Record<OfficeLedgerType, string> = {
  名義変更: '名義変更を入力する',
  氏名の変更: '氏名の変更を入力する',
  所有者の登録: '所有者を登録する',
};

/** 所有中の組合員がいない（記録の重なりもない）お部屋か */
/** 選んだお部屋の「いまの組合員」の表示（所有者がいない・記録が重なっていて確かめられないときも書く） */
function currentOwnerLabel(unit: OfficeUnit): string {
  if (unit.owner && !unit.ownerConflict) return ownerName(unit);
  return isVacant(unit) ? 'いません' : '（確かめられません）';
}

/** 所有している組合員がひとりに決まっているお部屋（名義変更・氏名の変更で選べる） */
function isOwned(unit: OfficeUnit): boolean {
  return Boolean(unit.owner) && !unit.ownerConflict;
}

function isVacant(unit: OfficeUnit): boolean {
  return !unit.owner && !unit.ownerConflict;
}

function errorMessages(e: unknown, fallback: string): string[] {
  return e instanceof OfficeInputError ? e.messages : [fallback];
}

/**
 * 台帳を更新する（事務員専用ページ。OFFICE.md 0-5）。
 * 1 画面に 1 つの質問で進め、確認画面で「台帳がこう変わります」を見せてから反映する。戻っても入力は消えない。
 * 名義変更は、管理者が先に新しい組合員の Kintone ユーザーを作っておく（0-2）
 */
export default function OfficeLedgerForm({ type, onDone }: Readonly<Props>) {
  const [draft, setDraft] = useState<LedgerDraft>(() => emptyDraft(type));
  // 送り直しても同じキーを使い、二重に反映されないようにする
  const [submitKey] = useState(() => newSubmitKey());
  const [stepIndex, setStepIndex] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [preview, setPreview] = useState<OfficeLedgerPreview | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<OfficeLedgerResult | null>(null);

  const steps = stepsFor(draft.type);
  const step = steps[stepIndex];
  const update = (patch: Partial<LedgerDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));

  const goNext = async () => {
    const problems = validateStep(draft, step);
    setErrors(problems);
    if (problems.length > 0) return;
    if (steps[stepIndex + 1] !== 'confirm') {
      setStepIndex((i) => i + 1);
      return;
    }
    // 確認画面の前に、台帳がどう変わるかを Worker に確かめる（書き込まない）
    setSending(true);
    try {
      setPreview(await previewOfficeLedger(toLedgerInput(draft, submitKey)));
      setStepIndex((i) => i + 1);
    } catch (e) {
      setErrors(
        errorMessages(
          e,
          '台帳の確認ができませんでした。時間をおいて、もう一度「次へ」を押してください。'
        )
      );
    } finally {
      setSending(false);
    }
  };

  const goBack = () => {
    setErrors([]);
    if (stepIndex === 0) onDone();
    else setStepIndex((i) => i - 1);
  };

  const send = async () => {
    setSending(true);
    setErrors([]);
    try {
      setResult(await applyOfficeLedger(toLedgerInput(draft, submitKey)));
    } catch (e) {
      setErrors(
        errorMessages(
          e,
          '台帳に反映できませんでした。通信の状態を確かめて、もう一度「台帳に反映する」を押してください（二重には反映されません）。'
        )
      );
    } finally {
      setSending(false);
    }
  };

  if (result) {
    return (
      <LedgerDone
        result={result}
        notices={result.notices ?? preview?.notices ?? []}
        onDone={onDone}
      />
    );
  }

  return (
    <section className="flex flex-col gap-6 text-gray-900">
      <div className="flex flex-col gap-1">
        <p className="text-base text-gray-600">
          {FORM_TITLES[type]} ・ いま {stepIndex + 1} / {steps.length}
        </p>
        <h2 className="text-2xl font-bold">{STEP_TITLES[step]}</h2>
      </div>

      <div className="bg-white border border-gray-300 rounded-2xl p-6 sm:p-8 flex flex-col gap-6">
        {step === 'unit' && (
          <UnitStep
            value={draft.propertyName}
            pick={type === '所有者の登録' ? 'vacant' : 'owned'}
            onChange={(unit) =>
              update({
                propertyName: unit.name,
                ownerDisplay:
                  unit.owner && !unit.ownerConflict ? unit.owner.display : '',
                unitVacant: !unit.owner && !unit.ownerConflict,
              })
            }
          />
        )}
        {step === 'newName' && <NameStep draft={draft} onChange={update} />}
        {step === 'newLogin' && (
          <>
            <p className="text-base text-gray-700 bg-amber-50 rounded-lg px-4 py-3">
              {type === '所有者の登録' ? '所有者の登録' : '名義変更'}
              では、先に管理者が新しい組合員の Kintone
              ユーザーを作ります。まだなら、管理者に頼んでから入力してください。
            </p>
            <label className={LABEL_CLASS}>
              <span>
                管理者から伝えられたログイン名（
                {propertyCode(draft.propertyName)}で始まります）
              </span>
              <input
                type="text"
                inputMode="url"
                autoCapitalize="off"
                autoComplete="off"
                value={draft.newLogin}
                maxLength={64}
                onChange={(e) => update({ newLogin: e.target.value })}
                className={`${INPUT_CLASS} max-w-md font-mono`}
              />
            </label>
          </>
        )}
        {step === 'dates' && type === '所有者の登録' && (
          <label className={LABEL_CLASS}>
            <span>所有を始める日（管理費・修繕積立費の負担が始まる日）</span>
            <input
              type="date"
              value={draft.switchDate}
              onChange={(e) => update({ switchDate: e.target.value })}
              className={`${INPUT_CLASS} max-w-xs`}
            />
          </label>
        )}
        {step === 'dates' && type !== '所有者の登録' && (
          <>
            <label className={LABEL_CLASS}>
              <span>
                新しい組合員の負担となる日（組合費・修繕積立金の支払いが切り替わる日）
              </span>
              <input
                type="date"
                value={draft.switchDate}
                onChange={(e) => update({ switchDate: e.target.value })}
                className={`${INPUT_CLASS} max-w-xs`}
              />
            </label>
            <label className={LABEL_CLASS}>
              <span>所有名義変更月日（記録として残すだけ）</span>
              <input
                type="date"
                value={draft.transferDate}
                onChange={(e) => update({ transferDate: e.target.value })}
                className={`${INPUT_CLASS} max-w-xs`}
              />
            </label>
          </>
        )}
        {step === 'confirm' && preview && <ConfirmStep preview={preview} />}
      </div>

      {errors.length > 0 && (
        <div
          role="alert"
          className="bg-red-50 border border-red-300 text-red-900 rounded-lg p-4 text-lg"
        >
          <ul className="list-disc pl-6">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={goBack}
          disabled={sending}
          className="text-xl font-bold min-h-14 px-6 rounded-xl border-2 border-gray-500 bg-white hover:bg-gray-50 disabled:opacity-50"
        >
          {stepIndex === 0 ? 'やめる' : '← 戻る'}
        </button>
        {step === 'confirm' ? (
          <button
            type="button"
            onClick={send}
            disabled={sending}
            className={PRIMARY_BUTTON}
          >
            {sending ? '反映しています...' : '台帳に反映する'}
          </button>
        ) : (
          <button
            type="button"
            onClick={goNext}
            disabled={sending}
            className={PRIMARY_BUTTON}
          >
            {sending ? '確かめています...' : '次へ →'}
          </button>
        )}
      </div>
    </section>
  );
}

function ConfirmStep({ preview }: Readonly<{ preview: OfficeLedgerPreview }>) {
  return (
    <>
      <p className="text-lg">
        紙の届と見比べて、まちがいがなければ「台帳に反映する」を押してください。反映したあとも、今日のうちなら取り消せます。
      </p>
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
    </>
  );
}

function LedgerDone({
  result,
  notices,
  onDone,
}: Readonly<{
  result: OfficeLedgerResult;
  notices: string[];
  onDone: () => void;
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
        <h2 className="text-2xl font-bold">台帳に反映しました</h2>
        <p className="text-xl">
          記録番号 <span className="text-3xl font-bold">{result.logId}</span>
        </p>
        <p className="text-lg">
          紙の届の上の余白に、この記録番号を書いて保管してください。まちがえたときは、今日のうちなら「今日の更新」から取り消せます。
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
        onClick={onDone}
        className="self-start text-xl font-bold min-h-14 px-8 rounded-xl bg-blue-700 text-white hover:bg-blue-800"
      >
        メニューに戻る
      </button>
    </section>
  );
}

function ChoiceButton({
  selected,
  disabled = false,
  onClick,
  children,
}: Readonly<{
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}>) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-14 px-5 rounded-xl border-2 text-lg font-bold transition-colors disabled:cursor-not-allowed disabled:bg-gray-100 disabled:border-gray-200 disabled:text-gray-400 ${
        selected
          ? 'bg-blue-700 border-blue-700 text-white'
          : 'bg-white border-gray-300 text-gray-900 hover:border-blue-700'
      }`}
    >
      {children}
    </button>
  );
}

/**
 * 氏名の入力。ふつうは姓と名を分けて入れ、プログラムが半角の空白でつなぐ（空白の種類で迷わないように）。
 * 外国籍の方・ミドルネームがあるなど、姓と名に分けられないときは 1 つの欄に、名義変更届のとおり入れる
 */
function NameStep({
  draft,
  onChange,
}: Readonly<{
  draft: LedgerDraft;
  onChange: (patch: Partial<LedgerDraft>) => void;
}>) {
  const transfer = draft.type === '名義変更';
  const preview = displayPreview(draft);
  return (
    <div className="flex flex-col gap-5">
      <p className="text-base text-gray-700">
        {transfer
          ? '名義変更届の「新」の氏名を入れてください。'
          : `変更後の氏名を入れてください（いまの登録: ${draft.ownerDisplay}）。`}
      </p>
      {draft.nameMode === 'split' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={LABEL_CLASS}>
            <span>姓</span>
            <input
              type="text"
              value={draft.familyName}
              maxLength={25}
              onChange={(e) => onChange({ familyName: e.target.value })}
              className={INPUT_CLASS}
            />
          </label>
          <label className={LABEL_CLASS}>
            <span>名</span>
            <input
              type="text"
              value={draft.givenName}
              maxLength={25}
              onChange={(e) => onChange({ givenName: e.target.value })}
              className={INPUT_CLASS}
            />
          </label>
        </div>
      ) : (
        <label className={LABEL_CLASS}>
          <span>氏名（名義変更届のとおり。空白も含めて）</span>
          <input
            type="text"
            value={draft.newName}
            maxLength={50}
            onChange={(e) => onChange({ newName: e.target.value })}
            className={INPUT_CLASS}
          />
        </label>
      )}
      <label className="flex items-center gap-3 text-lg min-h-11">
        <input
          type="checkbox"
          checked={draft.nameMode === 'single'}
          onChange={(e) =>
            onChange({ nameMode: e.target.checked ? 'single' : 'split' })
          }
          className="w-6 h-6"
        />
        <span>姓と名に分けられない（外国籍の方・ミドルネームがあるなど）</span>
      </label>
      {preview !== draft.propertyName && (
        <p className="text-base text-gray-700 bg-gray-50 rounded-lg px-4 py-3">
          台帳の表示: <span className="font-bold">{preview}</span>
        </p>
      )}
    </div>
  );
}

function UnitStep({
  value,
  pick,
  onChange,
}: Readonly<{
  value: string;
  /**
   * 選べるお部屋。vacant: 所有者のいないお部屋だけ（所有者の登録）。
   * owned: 所有している組合員がいるお部屋だけ（名義変更・氏名の変更）
   */
  pick: 'vacant' | 'owned';
  onChange: (unit: OfficeUnit) => void;
}>) {
  const [units, setUnits] = useState<OfficeUnit[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [building, setBuilding] = useState<string | null>(null);

  useEffect(() => {
    fetchOfficeUnits()
      .then((data) => setUnits(data.units))
      .catch(() => setLoadError(true));
  }, []);

  const allGroups = useMemo(
    () => (units ? groupUnitsByBuilding(units) : []),
    [units]
  );
  // 選べるお部屋がある号棟だけを選べるようにする
  const selectable = pick === 'vacant' ? isVacant : isOwned;
  const groups = allGroups.filter((g) => g.units.some(selectable));
  const selectedUnit = units?.find((u) => u.name === value);
  const currentBuilding =
    building ?? selectedUnit?.building ?? groups[0]?.building ?? null;
  const current = groups.find((g) => g.building === currentBuilding);

  if (loadError) {
    return (
      <p className="text-lg text-red-900">
        お部屋の一覧を読み込めませんでした。時間をおいて、もう一度開いてください。
      </p>
    );
  }
  if (!units) return <p className="text-lg text-gray-600">読み込み中...</p>;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <span className="text-lg font-medium">
          号棟（配置図の棟を押す）
          {currentBuilding && (
            <span className="ml-2 font-bold">
              ・ いま {currentBuilding}号棟
            </span>
          )}
        </span>
        <BuildingMap
          available={groups.map((g) => g.building)}
          selected={currentBuilding}
          onSelect={setBuilding}
        />
        <details className="text-base">
          <summary className="cursor-pointer text-blue-700 font-medium min-h-11 flex items-center">
            号棟の番号の一覧から選ぶ
          </summary>
          <div className="flex flex-wrap gap-2 mt-2">
            {groups.map((group) => (
              <ChoiceButton
                key={group.building}
                selected={group.building === currentBuilding}
                onClick={() => setBuilding(group.building)}
              >
                {group.building}号棟
              </ChoiceButton>
            ))}
          </div>
        </details>
      </div>
      {current && (
        <div className="flex flex-col gap-2">
          <span className="text-lg font-medium">部屋番号</span>
          <div className="flex flex-wrap gap-2">
            {current.units.map((unit) => (
              <ChoiceButton
                key={unit.id}
                selected={unit.name === value}
                disabled={!selectable(unit)}
                onClick={() => onChange(unit)}
              >
                {unit.room}
              </ChoiceButton>
            ))}
          </div>
          <p className="text-base text-gray-600">
            {pick === 'vacant'
              ? '所有している組合員がいるお部屋は、押せません（所有者が替わるときは「名義変更」を使います）'
              : '所有している組合員がいないお部屋は、押せません（最初の所有者は「所有者を登録する」で登録します）'}
          </p>
        </div>
      )}
      {selectedUnit && (
        <p className="text-lg bg-blue-50 rounded-lg px-4 py-3">
          {selectedUnit.building}号棟 {selectedUnit.room}号室 ・ いまの組合員:{' '}
          <span className="font-bold">{currentOwnerLabel(selectedUnit)}</span>
        </p>
      )}
    </div>
  );
}
