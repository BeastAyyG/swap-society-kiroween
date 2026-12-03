import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
    // Normalize trailing slashes (T2-F13-02).
    const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://swapsociety.app').replace(/\/+$/, '');

    return {
        rules: {
            userAgent: '*',
            allow: '/',
            disallow: ['/api/', '/auth/', '/messages', '/listing/create', '/my-listings', '/offers', '/wishlist', '/profile', '/confirm'],
        },
        sitemap: `${baseUrl}/sitemap.xml`,
    };
}
