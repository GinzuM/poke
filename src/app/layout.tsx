import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BuddyPoke Party MVP',
  description: 'Avatares 3D, Pokes, Loja, Lobbies 4-6 e Minigames no PC e Celular',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="antialiased selection:bg-violet-600/40">{children}</body>
    </html>
  );
}
