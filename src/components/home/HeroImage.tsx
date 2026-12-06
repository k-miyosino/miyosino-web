'use client';

import { useState } from 'react';
import Image from 'next/image';
import type { Photo } from '@/types/media';
import { FALLBACK_IMAGE_URL } from '@/shared/constants';

// トップの写真。写真の URL はビルドのときに HTML に入っているので、ページを開くとすぐ読み込みが始まる。
// 読み込めなかったときは写真を消し、下の濃い緑の背景のまま見出しを読めるようにする。
export default function HeroImage({ photo }: Readonly<{ photo: Photo }>) {
  const [imageError, setImageError] = useState(false);

  if (imageError) {
    return null;
  }

  return (
    <div className="absolute inset-0">
      <Image
        src={photo.image?.url || FALLBACK_IMAGE_URL}
        alt={photo.title || 'ヒーロー画像'}
        fill
        priority
        className="object-cover object-center"
        sizes="100vw"
        unoptimized
        onError={() => {
          console.error('[HeroImage] 画像読み込みエラー:', photo.image?.url);
          setImageError(true);
        }}
      />
      {/* オーバーレイ（テキストの可読性向上） */}
      <div className="absolute inset-0 bg-gradient-to-br from-black/40 via-black/20 to-black/40"></div>
    </div>
  );
}
