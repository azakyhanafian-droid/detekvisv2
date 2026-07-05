/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },

  // ✅ TAMBAHAN INI
  allowedDevOrigins: ["ongoing-enroll-confetti.ngrok-free.dev"],
};

export default nextConfig;
