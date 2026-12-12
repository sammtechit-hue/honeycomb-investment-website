// Dev only: extra hosts allowed to load the dev server's assets, so other
// devices on the LAN can test via this machine's IP. Comma-separated, set in
// .env.local, e.g. ALLOWED_DEV_ORIGINS=192.168.1.20. Ignored by `next start`.
const ALLOWED_DEV_ORIGINS = (process.env.ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ALLOWED_DEV_ORIGINS,
  reactStrictMode: false,
  transpilePackages: ["@investment-platform/contracts"],
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "example.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "images.pexels.com",
      },
      {
        protocol: "https",
        hostname: "picsum.photos",
      }
    ],
  },
};

module.exports = nextConfig;