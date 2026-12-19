'use client';

import CollectionRecommendations from './CollectionRecommendations';
import SameDimensionRecommendations from './SameDimensionRecommendations';
import MetrajWidthRecommendations from './MetrajWidthRecommendations';
import PopularRecommendations from './PopularRecommendations';
import DiscoverRecommendations from './DiscoverRecommendations';

type Props = { carpetId?: string };

/**
 * Product-detail recommendations, in the required order:
 *  1. same collection (4)
 *  2. same dimensions (10, carousel)
 *  3. metraj widths (2 + 2)
 *  4. most liked (carousel)
 *  5. may also like (10 random categories, carousel)
 *
 * Each child owns its request and loading state on purpose.
 */
export default function ProductRecommendations({ carpetId }: Props) {
  if (!carpetId) return null;

  return (
    <div className="mt-12">
      <CollectionRecommendations carpetId={carpetId} />
      <SameDimensionRecommendations carpetId={carpetId} />
      <MetrajWidthRecommendations carpetId={carpetId} />
      <PopularRecommendations carpetId={carpetId} />
      <DiscoverRecommendations carpetId={carpetId} />
    </div>
  );
}
