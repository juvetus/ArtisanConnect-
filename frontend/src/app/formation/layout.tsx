import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Tutoriels vidéo',
  description: 'Découvrez comment utiliser ArtisanConnect grâce à nos tutoriels vidéo.',
};

export default function TrainingLayout({ children }: { children: ReactNode }) {
  return children;
}
