'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Star,
} from 'lucide-react';
import {
  type AppRatingRecord,
  type AuthUserProfile,
  computeRatingSummary,
  fetchAppRatings,
  getUserExistingRating,
  submitAppRating,
  subscribeToAuth,
} from '../../core/firebase';
import { UserAvatar } from '../ui/UserAvatar';

export const AppRatingBand: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<AuthUserProfile | null>(null);
  const [ratings, setRatings] = useState<AppRatingRecord[]>([]);
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Edit mode ONLY appears if the user has already rated after using a tool
  const [existingRating, setExistingRating] = useState<AppRatingRecord | null>(
    null
  );
  const [isEditing, setIsEditing] = useState(false);
  const [editStars, setEditStars] = useState(5);
  const [editComment, setEditComment] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const unsub = subscribeToAuth((user) => {
      setCurrentUser(user);
    });
    return () => unsub();
  }, []);

  const refreshRatings = async (uid?: string | null) => {
    const list = await fetchAppRatings();
    setRatings(list);
    const mine = getUserExistingRating(uid);
    setExistingRating(mine);
  };

  useEffect(() => {
    void refreshRatings(currentUser?.uid);
  }, [currentUser?.uid]);

  useEffect(() => {
    const onUpdated = () => {
      void refreshRatings(currentUser?.uid);
    };
    window.addEventListener('fwt:rating-updated', onUpdated);
    return () => window.removeEventListener('fwt:rating-updated', onUpdated);
  }, [currentUser?.uid]);

  const summary = useMemo(() => computeRatingSummary(ratings), [ratings]);
  const top5 = summary.top5;

  // Auto-scroll Top 5 Admin-curated ratings carousel
  useEffect(() => {
    if (top5.length <= 1 || isPaused) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % top5.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [top5.length, isPaused]);

  useEffect(() => {
    if (activeSlide >= top5.length) {
      setActiveSlide(0);
    }
  }, [activeSlide, top5.length]);

  const handleOpenEdit = () => {
    if (!existingRating) return;
    setEditStars(existingRating.rating);
    setEditComment(existingRating.comment);
    setIsEditing(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!existingRating || isSavingEdit) return;
    setIsSavingEdit(true);
    try {
      const updated = await submitAppRating({
        rating: editStars,
        comment: editComment,
        user: currentUser,
        guestName: existingRating.isGuest ? existingRating.userName : undefined,
      });
      setExistingRating(updated);
      setRatings((prev) => [
        updated,
        ...prev.filter((r) => r.id !== updated.id),
      ]);
      setIsEditing(false);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Google SoftwareApplication + AggregateRating JSON-LD (only when real ratings exist)
  const jsonLd = useMemo(() => {
    if (summary.total < 1) return null;
    return {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'FileWalaTool',
      url: 'https://www.filewalatool.com',
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Any (Web Browser)',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR',
      },
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: summary.average.toFixed(1),
        ratingCount: summary.total,
        bestRating: '5',
        worstRating: '1',
      },
      ...(top5.length > 0
        ? {
            review: top5.map((rev) => ({
              '@type': 'Review',
              author: {
                '@type': 'Person',
                name: rev.userName,
              },
              reviewRating: {
                '@type': 'Rating',
                ratingValue: String(rev.rating),
                bestRating: '5',
                worstRating: '1',
              },
              reviewBody: rev.comment || 'Rated FileWalaTool',
            })),
          }
        : {}),
    };
  }, [summary.average, summary.total, top5]);

  const currentFeatured = top5[activeSlide] || null;

  return (
    <section
      aria-label="User ratings and featured reviews"
      className="w-full border-t border-[#E2E0D8] bg-[#F5F4F0] py-10 sm:py-12 dark:border-[#2A2A27] dark:bg-[#161615]"
    >
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}

      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        {/* Top Summary Bar (Read-only on Home; Edit shown only if user already rated after tool use) */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 font-mono text-base sm:text-lg font-bold tabular-nums text-[#171717] dark:text-[#F5F4F0]">
              <Star
                className="h-5 w-5 fill-[#C84B31] text-[#C84B31]"
                aria-hidden="true"
              />
              <span>
                {summary.total > 0 ? summary.average.toFixed(1) : '—'}
              </span>
              <span className="text-xs font-normal text-[#5E5D59]">/ 5</span>
            </div>
            <span className="text-xs font-mono text-[#5E5D59] tabular-nums">
              · {summary.total} {summary.total === 1 ? 'verified rating' : 'ratings'}
            </span>
          </div>

          {existingRating && !isEditing && (
            <button
              type="button"
              onClick={handleOpenEdit}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#171717] hover:border-[#171717] cursor-pointer dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:text-[#F5F4F0]"
            >
              {savedNotice ? (
                <>
                  <Check className="h-3 w-3 text-[#C84B31]" />
                  <span>Rating updated</span>
                </>
              ) : (
                <>
                  <Pencil className="h-3 w-3 text-[#5E5D59]" />
                  <span>Your rating: {existingRating.rating}★ · Edit</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Inline Edit Drawer ONLY for users who already rated */}
        {isEditing && existingRating && (
          <form
            onSubmit={handleSaveEdit}
            className="mb-6 rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] p-4 space-y-3 dark:border-[#2A2A27] dark:bg-[#1B1B19]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F4F0]">
                Edit Your Rating
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setEditStars(s)}
                    aria-label={`Set ${s} stars`}
                    className="p-0.5 cursor-pointer"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        s <= editStars
                          ? 'fill-[#C84B31] text-[#C84B31]'
                          : 'text-[#C9C6BC]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={editComment}
                onChange={(e) => setEditComment(e.target.value)}
                maxLength={280}
                placeholder="Update your comment..."
                className="flex-1 min-w-[200px] h-9 rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] px-3 text-xs text-[#171717] focus:border-[#171717] focus:outline-none dark:border-[#2E2E2B] dark:bg-[#161615] dark:text-[#F5F4F0]"
              />
              <button
                type="submit"
                disabled={isSavingEdit}
                className="h-9 rounded-[6px] bg-[#C84B31] px-3.5 text-xs font-semibold text-white hover:bg-[#b03e26] cursor-pointer disabled:opacity-60"
              >
                {isSavingEdit ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  'Save Changes'
                )}
              </button>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="h-9 rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] px-3 text-xs font-medium text-[#5E5D59] hover:text-[#171717] cursor-pointer dark:border-[#2E2E2B] dark:bg-[#161615]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Top 5 Admin-Curated Scrolling Carousel */}
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] p-5 sm:p-6 dark:border-[#2A2A27] dark:bg-[#1B1B19]"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#C84B31] font-semibold">
                Top Featured User Reviews
              </span>
              {top5.length > 0 && (
                <span className="font-mono text-[10px] tabular-nums text-[#5E5D59]">
                  · {activeSlide + 1} / {top5.length}
                </span>
              )}
            </div>

            {top5.length > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setActiveSlide(
                      (prev) => (prev - 1 + top5.length) % top5.length
                    )
                  }
                  aria-label="Previous review"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] border border-[#E2E0D8] bg-[#FAF9F6] text-[#5E5D59] hover:border-[#171717] hover:text-[#171717] cursor-pointer dark:border-[#2E2E2B] dark:bg-[#161615]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveSlide((prev) => (prev + 1) % top5.length)
                  }
                  aria-label="Next review"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] border border-[#E2E0D8] bg-[#FAF9F6] text-[#5E5D59] hover:border-[#171717] hover:text-[#171717] cursor-pointer dark:border-[#2E2E2B] dark:bg-[#161615]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {currentFeatured ? (
            <div className="my-4 space-y-3 min-h-[80px] flex flex-col justify-center">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`h-4 w-4 ${
                      s <= currentFeatured.rating
                        ? 'fill-[#C84B31] text-[#C84B31]'
                        : 'text-[#E2E0D8] dark:text-[#2E2E2B]'
                    }`}
                    aria-hidden="true"
                  />
                ))}
              </div>

              <p className="text-sm sm:text-base leading-relaxed text-[#171717] dark:text-[#F5F4F0]">
                &ldquo;
                {currentFeatured.comment || 'Rated FileWalaTool'}
                &rdquo;
              </p>

              <div className="flex items-center gap-2 pt-1">
                <UserAvatar
                  src={currentFeatured.userAvatar}
                  name={currentFeatured.userName}
                  size="xs"
                />
                <span className="text-xs font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  {currentFeatured.userName}
                </span>
                <span className="rounded-[4px] border border-[#E2E0D8] bg-[#F5F4F0] px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-[#5E5D59] dark:border-[#2E2E2B] dark:bg-[#161615] dark:text-[#9D9B95]">
                  {currentFeatured.isGuest ? 'Guest' : 'Verified Account'}
                </span>
              </div>
            </div>
          ) : (
            <div className="my-4 min-h-[80px] flex items-center text-xs sm:text-sm text-[#5E5D59] dark:text-[#9D9B95]">
              Top user reviews appear here after using a tool and being curated
              in Admin.
            </div>
          )}

          {top5.length > 1 && (
            <div className="flex items-center gap-1.5 pt-3 border-t border-[#E2E0D8] dark:border-[#2A2A27]">
              {top5.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  aria-label={`Show review ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === activeSlide
                      ? 'w-5 bg-[#C84B31]'
                      : 'w-1.5 bg-[#D6D3C9] hover:bg-[#5E5D59] dark:bg-[#3A3A36]'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
