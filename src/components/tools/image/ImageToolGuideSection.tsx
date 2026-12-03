'use client';

import React from 'react';
import {
  getImageToolContent,
  ImageToolContentData,
} from '../../../core/imageToolsContent';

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

export const ImageToolGuideSection: React.FC<ImageToolGuideSectionProps> = ({
  toolId,
  customToolName,
  customTagline,
  customSteps,
  customTips = [],
  customFaqs,
}) => {
  const contentData: ImageToolContentData | undefined = toolId ? getImageToolContent(toolId) : undefined;

  const toolName = contentData?.toolName || customToolName || 'Image Utility';
  const steps: GuideStep[] = contentData
    ? contentData.steps.map((s) => ({ step: s.step, title: s.title, description: s.desc }))
    : customSteps || [];
  const tips: GuideTip[] = contentData
    ? contentData.proTips.map((t) => ({ title: t.title, description: t.desc }))
    : customTips;
  const faqs: GuideFaq[] = contentData ? contentData.faqs : customFaqs || [];

  return (
    <section className="sr-only" aria-label={`${toolName} Guide and Specifications`}>
      {customTagline && <p>{customTagline}</p>}
      {steps.length > 0 && (
        <div>
          <h2>How to Use {toolName} in 3 Simple Steps</h2>
          {contentData?.whatItDoes && <p>{contentData.whatItDoes}</p>}
          {steps.map((s, idx) => (
            <div key={idx}>
              <h3>{s.title}</h3>
              <p>{s.description}</p>
            </div>
          ))}
        </div>
      )}

      {contentData && (
        <div>
          <h3>Technical Architecture, Standards &amp; Pro Tips</h3>
          <p>Processing Engine: {contentData.technicalSpecs.engine}</p>
          <p>Standards: {contentData.technicalSpecs.standards}</p>
          <p>Execution Mode: {contentData.technicalSpecs.processingMode}</p>

          {tips.length > 0 && (
            <div>
              <h4>Practical Optimization Pro Tips</h4>
              {tips.map((tip, idx) => (
                <div key={idx}>
                  <h5>{tip.title}</h5>
                  <p>{tip.description}</p>
                </div>
              ))}
            </div>
          )}

          {contentData.commonMistakes.length > 0 && (
            <div>
              <h4>Common Mistakes &amp; Fixes</h4>
              {contentData.commonMistakes.map((m, idx) => (
                <div key={idx}>
                  <h5>{m.title}</h5>
                  <p>Mistake: {m.mistake}</p>
                  <p>Solution: {m.fix}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {faqs.length > 0 && (
        <div>
          <h2>Frequently Asked Questions</h2>
          {faqs.map((faq, idx) => (
            <div key={idx}>
              <h3>{faq.question}</h3>
              <p>{faq.answer}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
