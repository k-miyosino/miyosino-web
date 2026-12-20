import MovedToOps from '@/components/ops/MovedToOps';

// 以前の事務員専用ページ。組合運用ページの事務員のページ（/ops/office/）に移した（OPS-PORTAL.md 4 章）。
// ブックマークや古いリンクから来た人のために残し、新しい URL へ移す。2027 年の夏ごろに消す
export default function MovedPage() {
  return <MovedToOps to="/ops/office/" name="事務員専用ページ" />;
}
