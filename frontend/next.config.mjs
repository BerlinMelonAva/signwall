/**
 * Next.js configuration
 * - Supports static export for GitHub Pages
 * - `NEXT_BASE_PATH` is provided by CI to set basePath/assetPrefix
 */
const isProd = process.env.NODE_ENV === 'production';
const envBasePath = process.env.NEXT_BASE_PATH || '';

// Normalize basePath: must start with '/' and not end with '/'
function normalizeBasePath(p) {
  if (!p || p === '/') return '';
  const withSlash = p.startsWith('/') ? p : `/${p}`;
  return withSlash.endsWith('/') ? withSlash.slice(0, -1) : withSlash;
}

const basePath = normalizeBasePath(envBasePath);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Static export output (Next 13.4+)
  output: 'export',
  // Improve compatibility with GitHub Pages
  trailingSlash: true,
  images: { unoptimized: true },
  // Apply basePath/assetPrefix only in production builds
  basePath: isProd && basePath ? basePath : undefined,
  assetPrefix: isProd && basePath ? `${basePath}/` : undefined,
  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;


