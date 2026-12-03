'use client';

import React from 'react';

export interface GuideStep {
  step: number;
  title: string;
  description: string;
  icon?: React.ReactNode;
}

export interface GuideFaq {
  question: string;
  answer: string;
}

export interface GuideTip {
  title: string;
  description: string;
}

export interface PdfToolGuideSectionProps {
  toolId?: string;
  toolName?: string;
  tagline?: string;
  steps?: GuideStep[];
  tips?: GuideTip[];
  faqs?: GuideFaq[];
  privacyNotes?: string[];
}

export const PdfToolGuideSection: React.FC<PdfToolGuideSectionProps> = () => {
  return null;
};
