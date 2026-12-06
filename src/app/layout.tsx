import type { Metadata } from 'next';
import { Geist, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  weight: ['400', '500', '600'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  weight: ['400', '500'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'shortener — Utilidad local de enlaces',
  description: 'Acortador de URLs local con redirección HTTP 302 y persistencia SQLite.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${geist.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-canvas text-fg-primary font-sans antialiased selection:bg-accent selection:text-accent-fg">
        {children}
      </body>
    </html>
  );
}
