import MovedToOps from '@/components/ops/MovedToOps';

// 以前の広報ページ。組合運用ページの広報委員のページ（/ops/koho/）に移した（OPS-PORTAL.md 4 章）。
// ブックマークや古いリンクから来た人のために残し、新しい URL へ移す。2027 年の夏ごろに消す
export default function MovedPage() {
  return <MovedToOps to="/ops/koho/" name="広報ページ" />;
}
