'use client';

import { useEffect, useState } from 'react';
import { isOfficeClerk } from '@/shared/utils/auth';
import {
  OfficeForbiddenError,
  fetchOfficeLedgerLogs,
  fetchOfficeMe,
  fetchOfficeUnits,
} from '@/repositories/office/officeRepository';
import { OfficeLedgerType, OfficeMe } from '@/types/office';
import OfficeLedgerForm from './OfficeLedgerForm';
import { registerDisabledReason } from './officeLedger';
import OfficeLedgerLogList from './OfficeLedgerLogList';
import OfficeParkingSection from './OfficeParkingSection';
import OfficeUnitDetailView from './OfficeUnitDetailView';
import OfficeUnitsSection from './OfficeUnitsSection';

type View = 'home' | 'units' | 'unit' | 'parking' | 'logs' | 'ledger';

/** 住戸の詳細を開いた元（戻るボタンの行き先） */
type UnitOrigin = 'units' | 'parking';

/**
 * 事務員専用ページのトップ（OFFICE.md 0-5）。
 * 事務員が IT に慣れていない前提で、文字とボタンを大きくし、やることをメニューのカードで並べる
 */
export default function OfficeHome() {
  const [me, setMe] = useState<OfficeMe | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>('home');
  // 今日の更新の数（読めなければ null のまま。トップの表示だけに使う）
  const [todayCount, setTodayCount] = useState<number | null>(null);
  // 所有している組合員がいない住戸の数（所有者の登録のカードを押せるかに使う。読めなければ null）
  const [vacantCount, setVacantCount] = useState<number | null>(null);
  // 開いている住戸と、どこから開いたか・住戸の一覧で選んでいた号棟
  const [unitName, setUnitName] = useState<string | null>(null);
  const [unitOrigin, setUnitOrigin] = useState<UnitOrigin>('units');
  const [building, setBuilding] = useState<string | null>(null);
  // 台帳を更新する手続き（メニューで選ぶ）
  const [ledgerType, setLedgerType] = useState<OfficeLedgerType>('名義変更');

  useEffect(() => {
    // 事務員のトークンでなければ、Worker に問い合わせずに「事務員だけ」と出す
    Promise.resolve()
      .then(() => {
        if (!isOfficeClerk()) throw new OfficeForbiddenError();
        return fetchOfficeMe();
      })
      .then(setMe)
      .catch((e: unknown) => {
        setError(
          e instanceof OfficeForbiddenError
            ? 'このページは事務員だけが使えます。事務員のアカウントでログインしてください。'
            : '読み込みに失敗しました。時間をおいて、もう一度開いてください。'
        );
      });
  }, []);

  // トップを出すたびに、今日の更新の数を読み直す（更新・取り消しから戻ったときに古い数を出さない）
  useEffect(() => {
    if (!me || view !== 'home') return;
    let cancelled = false;
    fetchOfficeLedgerLogs()
      .then((logs) => {
        if (!cancelled)
          setTodayCount(logs.filter((l) => l.status === '反映済み').length);
      })
      .catch(() => {
        if (!cancelled) setTodayCount(null);
      });
    // 所有者の登録から戻ったときに古い数を出さないよう、これも読み直す
    fetchOfficeUnits()
      .then((data) => {
        if (!cancelled)
          setVacantCount(
            data.units.filter((u) => !u.owner && !u.ownerConflict).length
          );
      })
      .catch(() => {
        if (!cancelled) setVacantCount(null);
      });
    return () => {
      cancelled = true;
    };
  }, [me, view]);

  if (error) {
    return (
      <p className="bg-yellow-50 border border-yellow-300 text-yellow-900 rounded-lg p-6 text-lg">
        {error}
      </p>
    );
  }

  if (!me) {
    return <p className="text-lg text-gray-600">読み込み中...</p>;
  }

  const openLedger = (type: OfficeLedgerType) => {
    setLedgerType(type);
    setView('ledger');
    window.scrollTo({ top: 0 });
  };

  if (view === 'ledger') {
    return (
      <OfficeLedgerForm type={ledgerType} onDone={() => setView('home')} />
    );
  }

  const openUnit = (origin: UnitOrigin) => (name: string) => {
    setUnitName(name);
    setUnitOrigin(origin);
    setView('unit');
    window.scrollTo({ top: 0 });
  };

  if (view !== 'home') {
    const back =
      view === 'unit'
        ? {
            label:
              unitOrigin === 'parking'
                ? '← 駐車場の契約に戻る'
                : '← 住戸の一覧に戻る',
            to: unitOrigin as View,
          }
        : { label: '← メニューに戻る', to: 'home' as View };
    return (
      <div className="flex flex-col gap-6">
        <button
          type="button"
          onClick={() => setView(back.to)}
          className="self-start text-lg font-medium text-blue-700 hover:text-blue-900 min-h-11"
        >
          {back.label}
        </button>
        {view === 'units' && (
          <OfficeUnitsSection
            onOpenUnit={openUnit('units')}
            initialBuilding={building}
            onSelectBuilding={setBuilding}
          />
        )}
        {view === 'unit' && unitName && (
          <OfficeUnitDetailView key={unitName} propertyName={unitName} />
        )}
        {view === 'parking' && (
          <OfficeParkingSection onOpenUnit={openUnit('parking')} />
        )}
        {view === 'logs' && <OfficeLedgerLogList />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 text-gray-900">
      <p className="text-lg text-gray-600">{me.name} さん（事務員）</p>

      <MenuGroup title="届を受け取ったら">
        <MenuCard
          title="名義変更を入力する"
          description="組合員名義変更届を受け取ったとき（お部屋を売った・譲った・相続した）。旧組合員の所有を終え、新しい組合員を登録します"
          onClick={() => openLedger('名義変更')}
        />
        <MenuCard
          title="氏名の変更を入力する"
          description="組合員の氏名が変わったとき。組合員の登録の表示を書き換えます"
          onClick={() => openLedger('氏名の変更')}
        />
        <MenuCard
          title={
            vacantCount
              ? `所有者を登録する（${vacantCount} 戸）`
              : '所有者を登録する'
          }
          description="所有している組合員がいないお部屋に、最初の所有者を登録します"
          onClick={() => openLedger('所有者の登録')}
          disabledReason={registerDisabledReason(vacantCount)}
        />
      </MenuGroup>

      <MenuGroup title="台帳を調べる">
        <MenuCard
          title="住戸と組合員"
          description="号棟・部屋を選んで、いまの組合員、所有の記録、管理費・修繕積立費、駐車場の契約を見ます"
          onClick={() => setView('units')}
        />
        <MenuCard
          title="駐車場の契約"
          description="いま契約中の駐車場の一覧を見ます。終わった契約も出せます"
          onClick={() => setView('parking')}
        />
      </MenuGroup>

      <MenuGroup title="記録">
        <MenuCard
          title={`今日の更新${todayCount === null ? '' : `（${todayCount} 件）`}`}
          description="今日、台帳に反映したものを見ます。まちがえたものは、ここから取り消せます"
          onClick={() => setView('logs')}
        />
      </MenuGroup>
    </div>
  );
}

function MenuGroup({
  title,
  children,
}: Readonly<{ title: string; children: React.ReactNode }>) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-bold text-gray-700">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function MenuCard({
  title,
  description,
  onClick,
  disabledReason = null,
}: Readonly<{
  title: string;
  description: string;
  onClick: () => void;
  /** 押せないときの理由（押せないカードは灰色にして、理由を出す） */
  disabledReason?: string | null;
}>) {
  const disabled = disabledReason !== null;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`text-left border-2 rounded-2xl p-6 flex flex-col gap-2 min-h-36 transition-colors ${
        disabled
          ? 'bg-gray-50 border-gray-300 cursor-not-allowed'
          : 'bg-white border-blue-700 hover:bg-blue-50'
      }`}
    >
      <span
        className={`text-xl font-bold ${disabled ? 'text-gray-500' : 'text-blue-800'}`}
      >
        {title}
        {disabled ? '' : ' →'}
      </span>
      <span className="text-base text-gray-600">{description}</span>
      {disabled && (
        <span className="text-base text-gray-700 bg-gray-100 rounded-lg px-3 py-2">
          {disabledReason}
        </span>
      )}
    </button>
  );
}
