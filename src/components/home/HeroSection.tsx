import Link from 'next/link';
import type { Photo } from '@/types/media';
import { fetchTopImages } from '@/repositories/microcms/contentRepository';
import HeroImage from './HeroImage';

// トップの写真と見出し。写真はビルドのときに microCMS から取得する（サーバーコンポーネント）。
// 背景は濃い緑にしておき、写真が無いときや読み込み中・読み込めなかったときも白い見出しが読めるようにする。
export default async function HeroSection() {
  const photos = await fetchTopImages();
  // order がいちばん小さい写真（同じなら先のもの）。写真が無ければ null
  const heroPhoto = photos.reduce<Photo | null>(
    (min, current) =>
      min === null || current.order < min.order ? current : min,
    null
  );

  return (
    <section className="relative overflow-hidden h-[70vh] min-h-[500px] bg-gradient-to-br from-green-700 to-green-900">
      {heroPhoto && <HeroImage photo={heroPhoto} />}
      <HeroContent />
    </section>
  );
}

function HeroContent() {
  return (
    <div className="relative h-full w-full flex items-start pt-12 md:pt-16 lg:pt-24">
      <div className="w-full px-4 sm:px-6 lg:px-12">
        <div className="text-left text-white z-10 max-w-5xl">
          {/* スマホでは、15 文字が 1 行に収まるように、画面の幅に合わせて文字を小さくする */}
          <h1 className="text-[min(1.5rem,5.8vw)] sm:text-2xl md:text-3xl lg:text-4xl font-bold mb-6 sm:tracking-widest drop-shadow-lg opacity-0 animate-fade-in-up whitespace-nowrap">
            かわつる三芳野団地へようこそ。
          </h1>
          <p className="text-sm md:text-base lg:text-lg mb-10 font-light tracking-wider drop-shadow-md opacity-0 animate-fade-in-up delay-300">
            団地の活動と暮らしをご紹介します。
          </p>
          <div className="opacity-0 animate-fade-in-up delay-500">
            <Link
              href="/features"
              className="inline-block bg-white/90 text-green-800 hover:bg-white px-8 py-3 rounded-full font-medium transition-all duration-300 hover:shadow-lg hover:scale-105 backdrop-blur-sm"
            >
              団地の特徴を見る
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
