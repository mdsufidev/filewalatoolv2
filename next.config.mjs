/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ['192.168.1.14', '192.168.1.*', '192.168.0.131', '192.168.0.*', '*.loca.lt', '*.lhr.life', '*.devtunnels.ms', 'localhost'],
  images: {
    unoptimized: true,
  },
  turbopack: {},
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: '/about-us', destination: '/about', permanent: true },
      { source: '/privacy-policy', destination: '/privacy', permanent: true },
      { source: '/terms-and-conditions', destination: '/terms', permanent: true },
      { source: '/terms-of-service', destination: '/terms', permanent: true },
      { source: '/tos', destination: '/terms', permanent: true },
      { source: '/contact-us', destination: '/contact', permanent: true },
      { source: '/all-tools', destination: '/tools', permanent: true },
      { source: '/convert', destination: '/convert-tools', permanent: true },
      { source: '/admin-panel', destination: '/admin', permanent: true },
      { source: '/console', destination: '/admin', permanent: true },
      { source: '/pdf-tools/merge', destination: '/merge-pdf', permanent: true },
      { source: '/pdf-tools/merge-pdf', destination: '/merge-pdf', permanent: true },
      { source: '/pdf/merge', destination: '/merge-pdf', permanent: true },
      { source: '/pdf-tools/compress', destination: '/compress-pdf', permanent: true },
      { source: '/pdf-tools/compress-pdf', destination: '/compress-pdf', permanent: true },
      { source: '/pdf/compress', destination: '/compress-pdf', permanent: true },
      { source: '/pdf-tools/to-image', destination: '/pdf-to-image', permanent: true },
      { source: '/pdf-tools/to-images', destination: '/pdf-to-image', permanent: true },
      { source: '/pdf-tools/to-jpg', destination: '/pdf-to-image', permanent: true },
      { source: '/pdf/to-image', destination: '/pdf-to-image', permanent: true },
      { source: '/pdf-tools/image-to-pdf', destination: '/image-to-pdf', permanent: true },
      { source: '/pdf-tools/split', destination: '/split-pdf', permanent: true },
      { source: '/pdf-tools/rotate', destination: '/rotate-pdf', permanent: true },
      { source: '/pdf-tools/to-text', destination: '/pdf-to-text', permanent: true },
      { source: '/pdf-tools/ocr', destination: '/pdf-to-text', permanent: true },
      { source: '/pdf/ocr', destination: '/pdf-to-text', permanent: true },
      { source: '/pdf-tools/word', destination: '/pdf-to-word', permanent: true },
      { source: '/pdf-tools/pdf-to-word', destination: '/pdf-to-word', permanent: true },
      { source: '/pdf-tools/to-word', destination: '/pdf-to-word', permanent: true },
      { source: '/pdf/word', destination: '/pdf-to-word', permanent: true },
      { source: '/document-tools/pan-resizer', destination: '/pan-photo-resize', permanent: true },
      { source: '/document-tools/pan-photo-resizer', destination: '/pan-photo-resize', permanent: true },
      { source: '/document-tools/pan-photo-resize', destination: '/pan-photo-resize', permanent: true },
      { source: '/document-tools/pan-signature-resizer', destination: '/signature-resize', permanent: true },
      { source: '/document-tools/signature-resize', destination: '/signature-resize', permanent: true },
      { source: '/document-tools/passport-photo-resizer', destination: '/passport-photo', permanent: true },
      { source: '/document-tools/passport-photo', destination: '/passport-photo', permanent: true },
      { source: '/document-tools/passport-signature-resizer', destination: '/passport-signature-resize', permanent: true },
      { source: '/document-tools/upsc-photo-maker', destination: '/upsc-photo-maker', permanent: true },
      { source: '/document-tools/ssc-photo-signature', destination: '/ssc-photo-signature', permanent: true },
      { source: '/document-tools/gov-compressor', destination: '/kb-resizer', permanent: true },
      { source: '/image-tools/bg-remover', destination: '/bg-remover', permanent: true },
      { source: '/image-tools/background-remover', destination: '/bg-remover', permanent: true },
      { source: '/image-tools/face-enhancer', destination: '/face-enhancer', permanent: true },
      { source: '/image-tools/ai-face-enhancer', destination: '/face-enhancer', permanent: true },
    ];
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
      };
    }
    return config;
  },
};

export default nextConfig;
