import type { Metadata } from 'next';
import { LegalDocumentPage } from '@/components/LegalDocumentPage';

export const metadata: Metadata = {
  title: 'Politique de remboursement | ArtisanConnect',
  description: 'Conditions de remboursement, annulation et examen des demandes ArtisanConnect.',
};

export default function RefundPolicyPage() {
  return <LegalDocumentPage documentId="refund" />;
}
