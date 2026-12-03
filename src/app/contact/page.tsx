import type { Metadata } from 'next';
import { LegalPageClient } from '@/components/pages/LegalPageClient';

export const metadata: Metadata = {
  title: { absolute: 'Contact FileWala Tool - Feedback, Support & Bug Reports' },
  description:
    'Get in touch with the FileWala Tool team for feature requests, government portal preset feedback, or technical support.',
  alternates: { canonical: 'https://www.filewalatool.com/contact' },
};

export default function ContactPage() {
  return <LegalPageClient page="contact" />;
}
