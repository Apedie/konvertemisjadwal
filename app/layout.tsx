import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'EMIS Jadwal Konverter',
  description: 'Cocokkan jadwal guru dengan referensi EMIS dan isi template jadwal secara aman.',
  openGraph: {
    title: 'EMIS Jadwal Konverter',
    description: 'Jadwal guru ke template EMIS, lebih cepat dan akurat.',
    type: 'website',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'EMIS Jadwal Konverter' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EMIS Jadwal Konverter',
    description: 'Jadwal guru ke template EMIS, lebih cepat dan akurat.',
    images: ['/og.png'],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id"><body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>{children}</body></html>;
}
