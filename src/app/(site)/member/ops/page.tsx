import MovedToOps from '@/components/ops/MovedToOps';

// 以前の運用ダッシュボード。組合運用ページのIT委員のページ「ホームページの運用」（/ops/it/）に移した（OPS-PORTAL.md 4 章）。
// ブックマークや古いリンクから来た人のために残し、新しい URL へ移す。2027 年の夏ごろに消す
export default function MovedPage() {
  return <MovedToOps to="/ops/it/" name="運用ダッシュボード" />;
}
