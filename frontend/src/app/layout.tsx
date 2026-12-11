import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from '@/components/providers/Providers';
import { AppShell } from '@/components/layout/AppShell';
import { THEME_STORAGE_KEY } from '@/lib/themeKey';

export const metadata: Metadata = {
  title: 'AI Public Procurement Auditor | Academic Prototype (GeM / CPPP Style)',
  description: 'Academic prototype for AI-assisted public procurement risk triage, vendor analysis, and document verification.',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#0F3264' },
    { media: '(prefers-color-scheme: dark)', color: '#05070c' },
  ],
};

// Always enforce light theme before first paint (clears any persisted dark-mode setting).
const themeScript = `(function(){try{localStorage.setItem('${THEME_STORAGE_KEY}','light');document.documentElement.classList.remove('dark');document.documentElement.dataset.theme='light';}catch(e){document.documentElement.classList.remove('dark');document.documentElement.dataset.theme='light';}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen bg-canvas text-ink antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-accent focus:text-canvas focus:font-semibold focus:rounded-md"
        >
          Skip to main content
        </a>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
