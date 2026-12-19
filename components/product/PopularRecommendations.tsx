'use client';

import MostSearchedShowcase from '@/components/MostSearchedShowcase';
import { useRecommendations } from '@/hooks/useRecommendations';
import { getMostLiked } from '@/services/carpet.service';

type Props = { carpetId?: string };

export default function PopularRecommendations({ carpetId }: Props) {
  const { data, loading } = useRecommendations(
    carpetId,
    async () => getMostLiked(),
    [],
  );

  if (!loading && data.length === 0) return null;

  return (
    <div className="mt-10">
      <MostSearchedShowcase
        carpets={data}
        loading={loading}
        variant="mobile"
        theme="popular"
        showArrows={false}
        maxSlideWidth={260}
        title="Mashhur gilamlar"
        eyebrow="Eng ko'p yoqtirilgan"
        subtitle="Mijozlarimiz eng ko'p yoqtirgan tayyor gilamlar."
      />
    </div>
  );
}
