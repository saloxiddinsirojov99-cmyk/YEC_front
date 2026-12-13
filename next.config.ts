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
        hostname: '**.r2.dev',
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

    const assetsCdnUrl = (
      process.env.NEXT_PUBLIC_ASSETS_URL ||
      'https://pub-2f1daf6d3e1b4227ae03656d14e2cccb.r2.dev'
    )
      .trim()
      .replace(/\/+$/, '');

    const rules = [
      {
        source: '/api/v1/:path*',
        destination: `${backendUrl}/api/v1/:path*`,
      },
    ];

    if (assetsCdnUrl) {
      rules.unshift({
        source: '/images/collections/:path*',
        destination: `${assetsCdnUrl}/images/collections/:path*`,
      });
    }

    return rules;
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
