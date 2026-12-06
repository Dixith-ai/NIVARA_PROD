import type { Metadata } from 'next';
import { Suspense } from 'react';
import { GoogleAnalytics } from '@next/third-parties/google';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';
import ConditionalNavbar from '@/components/ConditionalNavbar';
import CursorGlow from '@/components/CursorGlow';
import ScrollReveal from '@/components/ScrollReveal';
import ClarityScript from '@/components/ClarityScript';
import FeedbackWidget from '@/components/FeedbackWidget';
import { AuthProvider } from '@/context/AuthContext';
import PostHogProvider from '@/components/PostHogProvider';
import MixpanelProvider from '@/components/MixpanelProvider';
import CannyProvider from '@/components/CannyProvider';

export const metadata: Metadata = {
  title: 'NIVARA — Skin Health, Reimagined',
  description: 'NIVARA — Precision skin health technology, indigenously crafted in India.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500;1,600&family=DM+Serif+Display:ital@0;1&family=Inter:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <Suspense fallback={null}>
          <PostHogProvider>
            <MixpanelProvider>
              <CannyProvider>
                <AuthProvider>
                  <ConditionalNavbar />
                  {children}
                  <CursorGlow />
                  <ScrollReveal />
                  <ClarityScript />
                  <FeedbackWidget />
                </AuthProvider>
              </CannyProvider>
            </MixpanelProvider>
          </PostHogProvider>
        </Suspense>
        <Analytics />
      </body>
      <GoogleAnalytics gaId="G-7PDC21ZWW5" />
    </html>
  );
}
