import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import Footer from '@/components/Footer';
import Navbar from '@/components/Navbar';
import MobileViewportGuard from '@/components/MobileViewportGuard';
import AuthSessionGuard from '@/components/AuthSessionGuard';
import ClientErrorBoundary from '@/components/ClientErrorBoundary';
import PageLoader from '@/components/PageLoader';
import PageTransitionWrapper from '@/components/PageTransitionWrapper';
import { NotificationProvider } from '@/components/NotificationProvider';
import '@/styles/globals.css';
import '@/styles/navbar-mobile-search.css';
import '@/styles/images.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'YEC Market',
  description: 'Toshkentdagi gilamlar uchun online katalog va buyurtma tizimi.',
  icons: {
    icon: '/logo.png',
    apple: '/logo.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://pub-2f1daf6d3e1b4227ae03656d14e2cccb.r2.dev" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://pub-2f1daf6d3e1b4227ae03656d14e2cccb.r2.dev" />
        <link rel="preconnect" href="https://yec-market-backend.onrender.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://yec-market-backend.onrender.com" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://images.weserv.nl" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="//images.weserv.nl" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Outfit:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased" suppressHydrationWarning>
        <Suspense fallback={null}>
          <PageLoader />
        </Suspense>
        <AuthSessionGuard />
        <MobileViewportGuard />
        <NotificationProvider>
          <ClientErrorBoundary>
            <Navbar />
            <main className="min-h-[calc(100vh-180px)] overflow-x-clip">
              <PageTransitionWrapper>{children}</PageTransitionWrapper>
            </main>
            <Footer />
          </ClientErrorBoundary>
        </NotificationProvider>
      </body>
    </html>
  );
}
