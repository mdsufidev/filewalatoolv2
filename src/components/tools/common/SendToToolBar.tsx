'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useFileTransfer } from '@/core/fileTransferContext';

export type PipelineTargetId =
  | 'compressor'
  | 'resizer'
  | 'cropper'
  | 'bg-remover'
  | 'face-enhancer'
  | 'image-to-pdf'
  | 'pan-photo-resize'
  | 'gov-compressor'
  | 'compress-pdf'
  | 'merge-pdf'
  | 'split-pdf'
  | 'rotate-pdf'
  | 'pdf-to-jpg'
  | 'pdf-to-word';

interface PipelineTargetMeta {
  id: PipelineTargetId;
  label: string;
  href: string;
}

const TARGET_META: Record<PipelineTargetId, PipelineTargetMeta> = {
  compressor: { id: 'compressor', label: 'Compress', href: '/compress-image' },
  resizer: { id: 'resizer', label: 'Resize', href: '/image-resizer' },
  cropper: { id: 'cropper', label: 'Crop', href: '/crop-image' },
  'bg-remover': { id: 'bg-remover', label: 'Remove BG', href: '/bg-remover' },
  'face-enhancer': { id: 'face-enhancer', label: 'Face AI', href: '/face-enhancer' },
  'image-to-pdf': { id: 'image-to-pdf', label: 'Make PDF', href: '/image-to-pdf' },
  'pan-photo-resize': { id: 'pan-photo-resize', label: 'PAN Photo', href: '/pan-photo-resize' },
  'gov-compressor': { id: 'gov-compressor', label: 'Gov <KB', href: '/kb-resizer' },
  'compress-pdf': { id: 'compress-pdf', label: 'Compress PDF', href: '/compress-pdf' },
  'merge-pdf': { id: 'merge-pdf', label: 'Merge PDF', href: '/merge-pdf' },
  'split-pdf': { id: 'split-pdf', label: 'Split PDF', href: '/split-pdf' },
  'rotate-pdf': { id: 'rotate-pdf', label: 'Rotate PDF', href: '/rotate-pdf' },
  'pdf-to-jpg': { id: 'pdf-to-jpg', label: 'PDF to Image', href: '/pdf-to-image' },
  'pdf-to-word': { id: 'pdf-to-word', label: 'PDF to Word', href: '/pdf-to-word' },
};

export const IMAGE_PIPELINE_TARGETS: PipelineTargetId[] = [
  'compressor',
  'resizer',
  'cropper',
  'image-to-pdf',
  'gov-compressor',
];

export const PDF_PIPELINE_TARGETS: PipelineTargetId[] = [
  'compress-pdf',
  'merge-pdf',
  'split-pdf',
  'rotate-pdf',
  'pdf-to-jpg',
  'pdf-to-word',
];

interface SendToToolBarProps {
  currentToolId: PipelineTargetId | string;
  targets?: PipelineTargetId[];
  mode?: 'image' | 'pdf';
  disabled?: boolean;
  /** Return the current output File(s) to forward into the next tool */
  getFiles: () => Promise<File[] | null> | File[] | null;
}

/**
 * Compact inline workflow handoff bar allowing users to continue editing
 * the processed output directly in another FileWala tool without re-uploading.
 */
export const SendToToolBar: React.FC<SendToToolBarProps> = ({
  currentToolId,
  targets,
  mode = 'image',
  disabled = false,
  getFiles,
}) => {
  const router = useRouter();
  const { setPendingFiles } = useFileTransfer();
  const [sendingId, setSendingId] = useState<PipelineTargetId | null>(null);

  const list = (targets || (mode === 'pdf' ? PDF_PIPELINE_TARGETS : IMAGE_PIPELINE_TARGETS))
    .filter((id) => id !== currentToolId)
    .slice(0, 4);

  const handleSend = async (targetId: PipelineTargetId) => {
    if (disabled || sendingId) return;
    setSendingId(targetId);
    try {
      const files = await getFiles();
      if (!files || files.length === 0) {
        setSendingId(null);
        return;
      }
      setPendingFiles(files);
      router.push(TARGET_META[targetId].href);
    } catch {
      setSendingId(null);
    }
  };

  return (
    <div className="pt-2 border-t border-[#E2E0D8] dark:border-[#2A2A27] flex items-center gap-1.5 flex-wrap">
      <span className="text-[11px] font-mono uppercase tracking-wider text-[#5E5D59] shrink-0 mr-0.5">
        Next:
      </span>
      {list.map((id) => {
        const item = TARGET_META[id];
        const isBusy = sendingId === id;
        return (
          <button
            key={id}
            type="button"
            disabled={disabled || Boolean(sendingId)}
            onClick={() => handleSend(id)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-medium border border-[#E2E0D8] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#161615] text-[#171717] dark:text-[#F5F4F0] hover:border-[#C84B31] hover:text-[#C84B31] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <span>{item.label}</span>
            {isBusy ? (
              <Loader2 className="w-2.5 h-2.5 animate-spin" />
            ) : (
              <ArrowRight className="w-2.5 h-2.5 opacity-55" />
            )}
          </button>
        );
      })}
    </div>
  );
};
