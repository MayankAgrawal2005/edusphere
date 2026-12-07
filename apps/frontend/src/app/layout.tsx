import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { Providers } from '@/components/Providers';

const jakarta = localFont({
  src: './fonts/PlusJakartaSans.woff2',
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'EduSphere — Learning Management, Course Authoring & Assessment Platform',
  description:
    'Master practical skills with structured courses, interactive lessons, rubric-based assessments, and QR-verified certificates.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="min-h-screen bg-[#F8FAFC] text-[#18181B] antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
