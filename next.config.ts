import type { NextConfig } from 'next';
import path from 'path';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'yec-market-backend.onrender.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'yec-sallers.vercel.app',
        pathname: '/**',
      },
    ],
  },
  experimental: {
    webpackBuildWorker: false,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  webpack: (config, { dev }) => {
    if (dev) {
      config.cache = false;
    }
    return config;
  },
  async rewrites() {
    const rawBackend =
      process.env.BACKEND_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      process.env.NEXT_PUBLIC_BACKEND_URL ||
      'https://yec-market-backend.onrender.com';
    const backendUrl = rawBackend
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/api(\/v1)?\/?$/, '');

    const assetsFallbackUrl = (
      process.env.LEGACY_ASSETS_URL ||
      process.env.NEXT_PUBLIC_LEGACY_ASSETS_URL ||
      'https://yec-sallers.vercel.app'
    )
      .trim()
      .replace(/\/+$/, '');

    return [
      {
        source: '/images/collections/:path*',
        destination: `${assetsFallbackUrl}/images/collections/:path*`,
      },
      {
        source: '/api/v1/:path*',
        destination: `${backendUrl}/api/v1/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/images/:path*',
        headers: [
          {
            key: 'Cross-Origin-Resource-Policy',
            value: 'cross-origin',
          },
          {
            key: 'Access-Control-Allow-Origin',
            value: '*',
          },
        ],
      },
    ];
  },
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
