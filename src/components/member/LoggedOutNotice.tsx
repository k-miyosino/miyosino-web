import { redirectToLogin } from '@/shared/utils/auth';

/** 別のウィンドウなどでログアウトしたときに、画面の中身の代わりに出す案内 */
export default function LoggedOutNotice() {
  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center px-4">
      <div className="bg-white rounded-2xl shadow p-8 max-w-md text-center">
        <h1 className="text-xl font-bold text-gray-900 mb-3">
          ログアウトしました
        </h1>
        <p className="text-gray-700 mb-6">
          続けて使うときは、もう一度ログインしてください。
        </p>
        <button
          type="button"
          onClick={() => redirectToLogin()}
          className="bg-slate-800 hover:bg-slate-900 text-white px-6 py-3 rounded-lg font-medium"
        >
          もう一度ログインする
        </button>
      </div>
    </div>
  );
}
