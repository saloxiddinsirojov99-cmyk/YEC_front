'use client';

import MostSearchedShowcase from '@/components/MostSearchedShowcase';
import { useRecommendations } from '@/hooks/useRecommendations';
import { getSameDimensionRecommendations } from '@/services/carpet.service';

type Props = { carpetId?: string };

export default function SameDimensionRecommendations({ carpetId }: Props) {
  const { data, loading } = useRecommendations(
    carpetId,
    getSameDimensionRecommendations,
    [],
  );

  if (!loading && data.length === 0) return null;

  return (
    <div className="mt-10">
      <MostSearchedShowcase
        carpets={data}
        loading={loading}
        variant="mobile"
        theme="similar"
        showArrows={false}
        perViewMobile={1}
        maxSlideWidth={280}
        title="Shunga o'xshash gilamlar"
        eyebrow="Bir xil o'lcham"
        subtitle="Aynan shu o'lchamdagi boshqa dizaynlar."
        priceFallback="Narx so'rov bo'yicha"
        hideEmptyMaterial
      />
    </div>
  );
}
