import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import RoomPlanDrawer from '@/components/room-plan/RoomPlanDrawer';

export const metadata: Metadata = {
  title: 'Xona rejasi bo‘yicha gilam | YEC Market',
  description: 'Xona devorlarini qo‘lda chizib, rulon eni bo‘yicha kesim variantlarini ko‘ring.',
};

export default function RoomPlanPage() {
  if (process.env.NEXT_PUBLIC_ROOM_PLAN_ENABLED !== 'true') {
    notFound();
  }
  return <RoomPlanDrawer />;
}
