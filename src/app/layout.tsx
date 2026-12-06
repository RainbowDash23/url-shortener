import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'shortener — Local URL Utility',
  description: 'Minimalist local URL shortener with SQLite persistence.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
