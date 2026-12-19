/** @type {import('next').NextConfig} */
// The admin dashboard is exported as static files and served from /admin
// on the same host as the public site (InfinityFree htdocs/admin).
const nextConfig = {
  reactStrictMode: true,
  output: 'export',
  basePath: '/admin',
  trailingSlash: true,
  images: { unoptimized: true },
};

module.exports = nextConfig;
