/** @type {import('next').NextConfig} */
// The system is exported as static files and served from the root of its own domain
// (systemambrand.site.je, InfinityFree). NEXT_PUBLIC_BASE_PATH=/admin serves it from a folder.
const nextConfig = {
  reactStrictMode: true,
  output: 'export',
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || '',
  trailingSlash: true,
  images: { unoptimized: true },
};

module.exports = nextConfig;
