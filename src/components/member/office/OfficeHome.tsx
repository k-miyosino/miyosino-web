'use client';

import { useEffect, useState } from 'react';
import {
  ArrowPathIcon,
  ArrowsRightLeftIcon,
  BuildingOffice2Icon,
  CalendarDaysIcon,
  ClipboardDocumentCheckIcon,
  ClockIcon,
  DocumentTextIcon,
  HomeModernIcon,
  IdentificationIcon,
  UserGroupIcon,
  UserPlusIcon,
} from '@heroicons/react/24/outline';
import { isOfficeClerk } from '@/shared/utils/auth';
import {
  OfficeForbiddenError,
  fetchOfficeLedgerLogs,
  fetchOfficeMe,
  fetchOfficeUnits,
  officeLoadErrorMessage,
} from '@/repositories/office/officeRepository';
import { OfficeLedgerType, OfficeMe } from '@/types/office';
import OfficeLedgerForm from './OfficeLedgerForm';
import { registerDisabledReason } from './officeLedger';
import OfficeLedgerLogList from './OfficeLedgerLogList';
import OfficeParkingReservationSection from './OfficeParkingReservationSection';
import OfficeParkingSection from './OfficeParkingSection';
import { INITIAL_PARKING_LIST, ParkingListState } from './officeUnits';
import ParkingIcon from './ParkingIcon';
import ParkingUsageSwitch from './ParkingUsageSwitch';
import OfficeUnitDetailView from './OfficeUnitDetailView';
import OfficeUnitsSection from './OfficeUnitsSection';
import { MenuCard, MenuGroup } from '../MemberMenu';

type View =
  | 'home'
  | 'units'
  | 'unit'
  | 'parking'
  | 'logs'
  | 'ledger'
  | 'reservations'
  | 'parkingUsage';

/** 住戸の詳細を開いた元（戻るボタンの行き先） */
type UnitOrigin = 'units' | 'parking';

/**
 * 事務員専用ページのトップ（OFFICE.md 0-5）。
 * 事務員が IT に慣れていない前提で、やることをアイコン付きの行で並べる。詳しい説明は、開いた先の画面に出す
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
  // 駐車場の契約の一覧の絞り込み（住戸の詳細から戻ったときに、同じ一覧を出す。メニューから開くと元に戻す）
  const [parkingList, setParkingList] =
    useState<ParkingListState>(INITIAL_PARKING_LIST);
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
            : officeLoadErrorMessage(
                e,
                '読み込みに失敗しました。時間をおいて、もう一度開いてください。'
              )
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
          <OfficeParkingSection
            onOpenUnit={openUnit('parking')}
            list={parkingList}
            onListChange={setParkingList}
          />
        )}
        {view === 'logs' && <OfficeLedgerLogList />}
        {view === 'reservations' && <OfficeParkingReservationSection />}
        {view === 'parkingUsage' && <ParkingUsageSwitch />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 text-gray-900">
      <MenuGroup title="住戸" icon={HomeModernIcon}>
        <MenuCard
          icon={BuildingOffice2Icon}
          title="住戸と組合員を見る・直す"
          description="部屋から探す。駐車場の契約の登録もここから"
          onClick={() => setView('units')}
        />
        <MenuCard
          icon={ArrowsRightLeftIcon}
          title="名義変更を入力する"
          description="売った・譲った・相続したとき"
          onClick={() => openLedger('名義変更')}
        />
        <MenuCard
          icon={IdentificationIcon}
          title="氏名の変更を入力する"
          description="組合員の氏名が変わったとき"
          onClick={() => openLedger('氏名の変更')}
        />
        <MenuCard
          icon={UserPlusIcon}
          title="所有者を登録する"
          description="所有者がいないお部屋に登録"
          badge={vacantCount ? `${vacantCount} 戸` : null}
          onClick={() => openLedger('所有者の登録')}
          disabledReason={registerDisabledReason(vacantCount)}
        />
      </MenuGroup>

      <MenuGroup title="駐車場" icon={ParkingIcon}>
        <MenuCard
          icon={CalendarDaysIcon}
          title="来客用・臨時駐車場の予約"
          description="受付・変更・取り消し・料金の受け取り"
          onClick={() => setView('reservations')}
        />
        <MenuCard
          icon={DocumentTextIcon}
          title="駐車場の契約を見る・直す"
          description="契約の一覧から住戸を開く"
          onClick={() => {
            setParkingList(INITIAL_PARKING_LIST);
            setView('parking');
          }}
        />
        <MenuCard
          icon={ArrowPathIcon}
          title="駐車場を来客用にする・契約に戻す"
          description="空いた区画を、期間を決めて使う"
          onClick={() => setView('parkingUsage')}
        />
      </MenuGroup>

      {/* 会議室の予約（Issue #389）はこれから作る。それまでは、押せないカードで予定だけを知らせる */}
      <MenuGroup title="会議室" icon={UserGroupIcon}>
        <MenuCard
          icon={CalendarDaysIcon}
          title="会議室の予約"
          description="受付・変更・取り消し"
          onClick={() => {}}
          disabledReason="準備中です"
        />
      </MenuGroup>

      <MenuGroup title="記録" icon={ClockIcon}>
        <MenuCard
          icon={ClipboardDocumentCheckIcon}
          title="今日の更新"
          description="確認と取り消し"
          badge={todayCount === null ? null : `${todayCount} 件`}
          onClick={() => setView('logs')}
        />
      </MenuGroup>
    </div>
  );
}
