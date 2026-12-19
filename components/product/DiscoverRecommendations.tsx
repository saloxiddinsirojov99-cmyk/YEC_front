'use client';

import MostSearchedShowcase from '@/components/MostSearchedShowcase';
import { useRecommendations } from '@/hooks/useRecommendations';
import { getDiscoverRecommendations } from '@/services/carpet.service';

type Props = { carpetId?: string };

export default function DiscoverRecommendations({ carpetId }: Props) {
  const { data, loading } = useRecommendations(
    carpetId,
    getDiscoverRecommendations,
    [],
  );

  if (!loading && data.length === 0) return null;

  return (
    <div className="mt-10">
      <MostSearchedShowcase
        carpets={data}
        loading={loading}
        variant="mobile"
        theme="showroom"
        showArrows={false}
        maxSlideWidth={260}
        title="Sizga yoqishi mumkin"
        eyebrow="Turli kolleksiyalar"
        subtitle="Turli bo'limlardan tanlangan gilamlar."
      />
    </div>
  );
}
