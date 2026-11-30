import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin'],
    },
    sitemap: [
      'https://www.filewalatool.com/sitemap.xml',
      'https://www.filewalatool.com/image-sitemap.xml',
    ],
  };
}
