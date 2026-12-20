'use client';

import { useState, useEffect } from 'react';
import { fetchApplications, Application } from '@/shared/utils/kintone';
import { redirectToLogin } from '@/shared/utils/auth';
import FileDownloadButton from '@/components/shared/FileDownloadButton';
import MyParkingReservations from './MyParkingReservations';

/** このページから提出できるようにする予定の届出・申請（いまは準備中。押せるボタンは出さない） */
const PLANNED_ONLINE_APPLICATIONS = [
  '模様替え申請',
  '不具合箇所届出',
  'ペット飼育届出',
  '駐車場利用申請',
  'Kintoneパスワード初期化申請',
  '連絡先登録・変更申請',
] as const;

export default function ApplicationsContent() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadApplications = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await fetchApplications();
        setApplications(data);
      } catch (err) {
        console.error(
          '[ApplicationsContent] Failed to load applications:',
          err
        );

        // 認証エラーの場合は即座にログインにリダイレクト
        if (err instanceof Error && err.message.includes('認証')) {
          // トークンを削除してからリダイレクト
          if (typeof window !== 'undefined') {
            localStorage.removeItem('auth_token');
          }
          redirectToLogin();
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : '届出・申請書の取得に失敗しました'
        );
        setApplications([]);
      } finally {
        setLoading(false);
      }
    };

    loadApplications();
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col gap-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">
            届出・申請書ダウンロード
          </h2>
          {loading ? (
            <div className="bg-gray-50 rounded-lg p-8 text-center">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-4"></div>
              <p className="text-gray-500 text-sm">読み込み中...</p>
            </div>
          ) : error ? (
            <div className="bg-red-50 rounded-lg p-8 text-center">
              <p className="text-red-600 text-sm">{error}</p>
            </div>
          ) : applications.length === 0 ? (
            <div className="bg-gray-50 rounded-lg p-8 text-center">
              <p className="text-gray-500 text-sm">
                現在、ダウンロード可能な届出・申請書はありません。
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* 準備中メッセージ */}
              <div className="bg-blue-50 border-2 border-blue-200 rounded-lg p-4 mb-4">
                <p className="text-blue-700 text-sm">
                  印刷・ご記入の上、事務所窓口までお持ちください。
                </p>
              </div>
              {applications.map((application) => (
                <div
                  key={application.id}
                  className="border border-gray-200 rounded-lg p-3 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <span className="text-gray-900">{application.title}</span>
                    {application.file?.fileKey ? (
                      <div className="w-full md:w-64">
                        <FileDownloadButton
                          fileKey={application.file.fileKey}
                          fileName={application.file.name || 'download'}
                          endpoint="applications"
                          fileSize={application.file.size}
                        />
                      </div>
                    ) : (
                      <span className="text-gray-400 text-sm">
                        ファイルなし
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">
            届出・申請書の提出について
          </h2>
          <div className="space-y-4">
            <div className="bg-yellow-50 border-2 border-yellow-200 rounded-lg p-4">
              <p className="font-bold text-yellow-800 mb-2 text-sm">
                このページからは提出できません
              </p>
              <p className="text-yellow-700 text-sm">
                届出・申請書は、紙で受け付けています。
                <br />
                左の一覧から申請書をダウンロードし、印刷・ご記入の上、管理組合事務所の窓口までお持ちください。
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-2">
                このページからの提出（準備中）
              </h3>
              <p className="text-gray-600 text-sm mb-2">
                次の届出・申請は、このページから提出できるよう準備を進めています。できるようになるまでは、紙の申請書で提出してください。
              </p>
              <ul className="list-disc pl-6 text-gray-600 text-sm space-y-1">
                {PLANNED_ONLINE_APPLICATIONS.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
      <MyParkingReservations />
    </div>
  );
}
