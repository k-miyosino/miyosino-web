'use client';

import { useState } from 'react';
import {
  CalendarDaysIcon,
  ChevronRightIcon,
  DocumentDuplicateIcon,
  ExclamationTriangleIcon,
  MegaphoneIcon,
  TruckIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';
import { fetchAnnouncements } from '@/repositories/kintone/announcementRepository';
import { fetchCirculars } from '@/repositories/kintone/circularRepository';
import { fetchEvents } from '@/repositories/kintone/eventRepository';
import { fetchMeetings } from '@/repositories/kintone/minuteRepository';
import { fetchMyParkingReservations } from '@/repositories/office/officeRepository';
import type { Event } from '@/types/events';
import AnnouncementModal from '../AnnouncementModal';
import EventModal from '../EventModal';
import { isFinished, yearPrefix } from '../MyParkingReservations';
import { Announcement, getPriorityText } from '../data';
import { formatSpan } from '../office/officeReservations';
import {
  HomeCard,
  HomeCardBody,
  LinkRows,
  ROW_CLASS,
  RowContent,
} from './HomeCard';
import {
  circularRows,
  eventLabels,
  formatDay,
  importantAnnouncements,
  isNew,
  meetingRows,
  nextEvents,
  publishedAnnouncements,
  upcomingReservations,
} from './homeView';
import { HomeData, useHomeData } from './useHomeData';

const ANNOUNCEMENT_LIMIT = 3;
const LIST_LIMIT = 2;
const EVENT_LIMIT = 3;

const loadAnnouncements = () => fetchAnnouncements();
const loadCirculars = () =>
  fetchCirculars().then((items) => circularRows(items, new Date(), LIST_LIMIT));
const loadMeetings = () =>
  fetchMeetings().then((items) => meetingRows(items, new Date(), LIST_LIMIT));
const loadEvents = () =>
  fetchEvents().then((data) => nextEvents(data.upcomingEvents, EVENT_LIMIT));
const loadReservations = () =>
  fetchMyParkingReservations().then((items) =>
    upcomingReservations(items ?? [], (r) => isFinished(r))
  );

/**
 * 組合員専用ページのホーム（ダッシュボード）。新しく載ったものと、これからの予定をまとめて出す。
 * 今月のお支払いは、請求アプリの切り替えのあとに足す
 */
export default function MemberHome() {
  const announcements = useHomeData(loadAnnouncements);
  const circulars = useHomeData(loadCirculars);
  const meetings = useHomeData(loadMeetings);
  const events = useHomeData(loadEvents);
  const [now] = useState(() => new Date());
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [event, setEvent] = useState<Event | null>(null);

  const important = importantAnnouncements(announcements.data ?? [], now);
  const latest: HomeData<Announcement[]> = {
    failed: announcements.failed,
    data:
      announcements.data &&
      publishedAnnouncements(announcements.data, now).slice(
        0,
        ANNOUNCEMENT_LIMIT
      ),
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
      <h1 className="sr-only">組合員専用ページのホーム</h1>
      {important.length > 0 && (
        <ul aria-label="重要なお知らせ" className="flex flex-col gap-2 mb-4">
          {important.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => setAnnouncement(a)}
                className="flex w-full items-center gap-3 rounded-2xl border border-red-300 bg-red-50 hover:bg-red-100 p-4 text-left"
              >
                <ExclamationTriangleIcon
                  className="w-7 h-7 shrink-0 text-red-700"
                  aria-hidden="true"
                />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-red-800">
                    重要なお知らせ・{formatDay(a.date, now)}
                  </span>
                  <span className="block text-lg leading-snug font-bold text-gray-900 break-words">
                    {a.title}
                  </span>
                </span>
                <ChevronRightIcon
                  className="w-6 h-6 shrink-0 text-red-700"
                  aria-hidden="true"
                />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-4 xl:grid-cols-3 items-start">
        <div className="xl:col-span-2 grid gap-4">
          <HomeCard
            title="お知らせ"
            icon={MegaphoneIcon}
            href="/member/announcements"
            linkLabel="すべて見る"
          >
            <HomeCardBody state={latest} empty="お知らせはありません。">
              {(items) => (
                <ul className="divide-y divide-slate-200">
                  {items.map((a) => (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => setAnnouncement(a)}
                        className={ROW_CLASS}
                      >
                        <RowContent
                          row={{
                            id: a.id,
                            date: formatDay(a.date, now),
                            title: a.title,
                            note: getPriorityText(a.importance),
                            isNew: isNew(a.date, now),
                          }}
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </HomeCardBody>
          </HomeCard>
          <div className="grid gap-4 md:grid-cols-2 items-start">
            <HomeCard
              title="回覧板・配布資料"
              icon={DocumentDuplicateIcon}
              href="/member/circulars"
              linkLabel="一覧"
            >
              <HomeCardBody state={circulars} empty="資料はまだありません。">
                {(rows) => <LinkRows rows={rows} href="/member/circulars" />}
              </HomeCardBody>
            </HomeCard>
            <HomeCard
              title="会議情報"
              icon={UserGroupIcon}
              href="/member/minutes"
              linkLabel="一覧"
            >
              <HomeCardBody state={meetings} empty="会議情報はまだありません。">
                {(rows) => <LinkRows rows={rows} href="/member/minutes" />}
              </HomeCardBody>
            </HomeCard>
          </div>
        </div>

        <div className="grid gap-4 items-start md:max-xl:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]">
          <HomeCard
            title="これからのイベント"
            icon={CalendarDaysIcon}
            href="/member/events"
            linkLabel="一覧"
          >
            <HomeCardBody
              state={events}
              empty="これからのイベントはありません。"
            >
              {(items) => (
                <ul className="divide-y divide-slate-200">
                  {items.map((e) => (
                    <li key={e.id}>
                      <EventRow event={e} onClick={() => setEvent(e)} />
                    </li>
                  ))}
                </ul>
              )}
            </HomeCardBody>
          </HomeCard>
          <ParkingCard />
        </div>
      </div>

      <AnnouncementModal
        announcement={announcement}
        isOpen={announcement !== null}
        onClose={() => setAnnouncement(null)}
      />
      <EventModal
        event={event}
        isOpen={event !== null}
        onClose={() => setEvent(null)}
      />
    </div>
  );
}

function EventRow({
  event,
  onClick,
}: Readonly<{ event: Event; onClick: () => void }>) {
  const { day, weekday, detail } = eventLabels(event);
  return (
    <button type="button" onClick={onClick} className={ROW_CLASS}>
      <span className="flex items-center gap-3">
        <span className="w-14 shrink-0 rounded-xl bg-blue-50 py-1 text-center text-blue-900">
          <span className="block text-lg leading-tight font-bold">{day}</span>
          <span className="text-sm">{weekday}</span>
        </span>
        <span className="min-w-0">
          <span className="block text-base font-bold text-gray-900 break-words">
            {event.title}
          </span>
          <span className="block text-sm text-gray-600">{detail}</span>
        </span>
      </span>
    </button>
  );
}

/** 自分の来客用・臨時駐車場の予約。これからの予約があるときだけ出す（読めないときは「各種申請」のページで分かる） */
function ParkingCard() {
  const { data } = useHomeData(loadReservations);
  if (!data || data.length === 0) return null;
  return (
    <HomeCard
      title="駐車場の予約"
      icon={TruckIcon}
      href="/member/applications"
      linkLabel="詳しく"
    >
      <ul className="divide-y divide-slate-200">
        {data.map((r) => (
          <li key={r.id} className="py-2.5">
            <p className="text-base font-bold text-gray-900">
              {yearPrefix(r.start)}
              {formatSpan(r.start, r.end)}
            </p>
            <p className="text-sm text-gray-600">{r.parkingName}</p>
          </li>
        ))}
      </ul>
    </HomeCard>
  );
}
