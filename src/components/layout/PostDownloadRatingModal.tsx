'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Star, X } from 'lucide-react';
import {
  type AuthUserProfile,
  markRatingPrompted,
  submitAppRating,
  subscribeToAuth,
} from '../../core/firebase';
import { UserAvatar } from '../ui/UserAvatar';

interface PostDownloadPayload {
  filename: string;
}

export const PostDownloadRatingModal: React.FC = () => {
  const [downloadedFile, setDownloadedFile] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUserProfile | null>(null);
  const [stars, setStars] = useState(5);
  const [hoverStars, setHoverStars] = useState(0);
  const [comment, setComment] = useState('');
  const [guestName, setGuestName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const unsub = subscribeToAuth((user) => {
      setCurrentUser(user);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    (window as unknown as { __fwtRatingModalMounted?: boolean }).__fwtRatingModalMounted =
      true;

    const handleRequest = (e: Event) => {
      const custom = e as CustomEvent<PostDownloadPayload>;
      if (custom.detail?.filename) {
        markRatingPrompted();
        setStars(5);
        setHoverStars(0);
        setComment('');
        setDownloadedFile(custom.detail.filename);
      }
    };

    window.addEventListener('fwt:show-rating-after-download', handleRequest);
    return () => {
      (window as unknown as { __fwtRatingModalMounted?: boolean }).__fwtRatingModalMounted =
        false;
      window.removeEventListener(
        'fwt:show-rating-after-download',
        handleRequest
      );
    };
  }, []);

  if (!downloadedFile) return null;

  const handleClose = () => {
    markRatingPrompted();
    setDownloadedFile(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await submitAppRating({
        rating: stars,
        comment,
        user: currentUser,
        guestName,
      });
    } finally {
      setIsSubmitting(false);
      setDownloadedFile(null);
    }
  };

  const displayStars = hoverStars || stars;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171717]/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Rate FileWalaTool after download"
    >
      <div className="w-full max-w-md rounded-[6px] border border-[#E2E0D8] bg-[#F5F4F0] p-5 text-[#171717] shadow-xl dark:border-[#2E2E2B] dark:bg-[#161615] dark:text-[#F5F4F0]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-semibold">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Download Complete
            </p>
            <h2 className="mt-0.5 text-lg font-bold tracking-[-0.015em]">
              How was your experience?
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close rating pop-up"
            className="rounded-[4px] p-1 text-[#5E5D59] hover:text-[#171717] dark:hover:text-[#F5F4F0] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1.5 truncate font-mono text-[11px] text-[#5E5D59] dark:text-[#9D9B95]">
          {downloadedFile}
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {/* Star Selector */}
          <div className="flex items-center justify-between rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] px-3 py-2.5 dark:border-[#2A2A27] dark:bg-[#1B1B19]">
            <div
              className="flex items-center gap-1.5"
              onMouseLeave={() => setHoverStars(0)}
              role="radiogroup"
              aria-label="Select 1 to 5 stars"
            >
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  onMouseEnter={() => setHoverStars(s)}
                  onClick={() => setStars(s)}
                  aria-label={`Rate ${s} stars`}
                  className="p-0.5 cursor-pointer focus:outline-none"
                >
                  <Star
                    className={`h-6 w-6 transition-colors ${
                      s <= displayStars
                        ? 'fill-[#C84B31] text-[#C84B31]'
                        : 'text-[#C9C6BC] dark:text-[#3A3A36]'
                    }`}
                  />
                </button>
              ))}
            </div>

            {currentUser ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <UserAvatar
                  src={currentUser.avatarUrl}
                  name={currentUser.name}
                  size="xs"
                />
                <span className="truncate max-w-[120px] text-xs font-medium">
                  {currentUser.name || currentUser.email}
                </span>
              </div>
            ) : (
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#5E5D59]">
                Guest
              </span>
            )}
          </div>

          {!currentUser && (
            <input
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              maxLength={40}
              placeholder="Your name (optional, or Guest User)"
              className="w-full h-9 rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] px-3 text-xs text-[#171717] placeholder-[#9D9B95] focus:border-[#171717] focus:outline-none dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:text-[#F5F4F0]"
            />
          )}

          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={280}
            placeholder="Quick comment about the tool (optional)..."
            className="w-full rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] p-2.5 text-xs text-[#171717] placeholder-[#9D9B95] focus:border-[#171717] focus:outline-none dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:text-[#F5F4F0]"
          />

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[6px] bg-[#C84B31] px-4 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#b03e26] cursor-pointer disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Submitting Rating...</span>
                </>
              ) : (
                <span>Submit Rating</span>
              )}
            </button>

            <button
              type="button"
              onClick={handleClose}
              className="text-xs text-[#5E5D59] hover:text-[#171717] dark:text-[#9D9B95] dark:hover:text-[#F5F4F0] py-1 cursor-pointer"
            >
              No thanks
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
