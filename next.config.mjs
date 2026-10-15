/** @type {import('next').NextConfig} */
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

const nextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // pg and nodemailer are Node.js-only and cannot be bundled by Webpack
  serverExternalPackages: ['pg', 'nodemailer'],
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Increase body size for resume + company file uploads (default is 4mb)
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
};

export default nextConfig;

