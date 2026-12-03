import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Caveat, Plus_Jakarta_Sans, Space_Grotesk } from 'next/font/google';
import './globals.css';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import MobileTabBar from '@/components/layout/MobileTabBar';
import BlackMarketBackdrop from '@/components/layout/BlackMarketBackdrop';
import ScrollToTop from '@/components/ui/ScrollToTop';
import PageTransition from '@/components/providers/PageTransition';
import { ToastProvider } from '@/components/ui/Toast';
import { ThemeProvider } from '@/components/providers/ThemeProvider';
import LanguageProvider from '@/components/providers/LanguageProvider';
import AuthProvider from '@/components/providers/AuthProvider';
import MandatoryProfileGate from '@/components/providers/MandatoryProfileGate';
import ConsentGate from '@/components/legal/ConsentGate';
import FarewellPage from '@/components/farewell/FarewellPage';
import { FAREWELL_MODE } from '@/config/site-mode';

const caveat = Caveat({
  subsets: ['latin'],
  weight: ['600', '700'],
  display: 'swap',
  variable: '--font-caveat',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-plus-jakarta',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['700'],
  display: 'swap',
  variable: '--font-space-grotesk',
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://swapsociety.app'),
  title: FAREWELL_MODE
    ? 'SwapSociety — Some Goodbyes Are Never Easy'
    : 'SwapSociety — Rent & Buy from Fellow Students',
  description: FAREWELL_MODE
    ? 'Thank you for being a part of the SwapSociety journey. With love and gratitude, The Team.'
    : 'The Gen Z student marketplace. Rent or buy clothes, electronics, books & more from university students near you.',
  keywords: ['swap', 'rent', 'buy', 'sell', 'student', 'university', 'marketplace', 'second-hand'],
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '48x48 32x32 16x16', type: 'image/x-icon' },
      { url: '/icon-48.png', sizes: '48x48', type: 'image/png' },
      { url: '/icon-96.png', sizes: '96x96', type: 'image/png' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: ['/favicon.ico'],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  openGraph: {
    title: 'SwapSociety — Rent & Buy from Fellow Students',
    description: 'The Gen Z student marketplace.',
    type: 'website',
    images: [
      {
        url: '/icon-512.png',
        width: 512,
        height: 512,
        alt: 'SwapSociety',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: 'SwapSociety — Rent & Buy from Fellow Students',
    description: 'The Gen Z student marketplace.',
    images: ['/icon-512.png'],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning className={`${caveat.variable} ${plusJakarta.variable} ${spaceGrotesk.variable}`}>
      <head>
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var bm=localStorage.getItem('ss-black-market')==='true';var t=bm?'dark':(localStorage.getItem('ss-theme')||'light');document.documentElement.setAttribute('data-theme',t);document.documentElement.setAttribute('data-black-market',bm?'true':'false');}catch(e){}})();`,
          }}
        />
      </head>
      <body suppressHydrationWarning>
        <ThemeProvider>
          {FAREWELL_MODE ? (
            <FarewellPage nonce={nonce} />
          ) : (
            <LanguageProvider>
              <ToastProvider>
                <AuthProvider>
                  <MandatoryProfileGate>
                      <BlackMarketBackdrop />
                      <Navbar />
                      <main className="page-wrapper">
                        <PageTransition>{children}</PageTransition>
                      </main>
                      <Footer />
                      <MobileTabBar />
                      <ScrollToTop />
                      <ConsentGate />
                  </MandatoryProfileGate>
                </AuthProvider>
              </ToastProvider>
            </LanguageProvider>
          )}
        </ThemeProvider>
      </body>
    </html>
  );
}
