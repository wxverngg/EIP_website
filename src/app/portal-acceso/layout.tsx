import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Acceso Privado | EIP & Associates',
  description: 'Portal administrativo y área privada de EIP & Associates.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
      'max-video-preview': -1,
      'max-image-preview': 'none',
      'max-snippet': -1,
    },
  },
};

export default function PortalAccessLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#0D0D0D] text-[#F5F5F5] antialiased">
      {children}
    </div>
  );
}
