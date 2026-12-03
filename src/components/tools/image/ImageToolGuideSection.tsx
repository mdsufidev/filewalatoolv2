'use client';

import React from 'react';

export interface GuideStep {
  step: number;
  title: string;
  description: string;
}

export interface GuideTip {
  title: string;
  description: string;
}

export interface GuideFaq {
  question: string;
  answer: string;
}

export interface ImageToolGuideSectionProps {
  toolId?: string;
  customToolName?: string;
  customTagline?: string;
  customSteps?: GuideStep[];
  customTips?: GuideTip[];
  customFaqs?: GuideFaq[];
}

export const ImageToolGuideSection: React.FC<ImageToolGuideSectionProps> = () => {
  return null;
};
