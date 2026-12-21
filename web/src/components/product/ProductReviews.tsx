"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import api, { getApiErrorCode } from "@/lib/api";
import type { Product } from "@/lib/types";
import { useAuthStore } from "@/stores/useAuthStore";
import { toast } from "@/stores/useToastStore";

interface ReviewPage {
  reviews: {
    id: number;
    rating: number;
    comment?: string | null;
    adminReply?: string | null;
    repliedAt?: string | null;
    createdAt: string;
    user?: { name?: string } | null;
  }[];
  averageRating: number;
  totalReviews: number;
  ratingBreakdown: Record<number, number>;
  pagination: { page: number; totalPages: number };
}

type Access = "ELIGIBLE" | "PURCHASE_REQUIRED" | "ALREADY_REVIEWED";
const labels = ["Select a rating", "Poor", "Fair", "Good", "Very good", "Excellent"];

export function useProductReviews(id?: number) {
  return useInfiniteQuery({
    queryKey: ["reviews", id, "pages"],
    enabled: !!id,
    initialPageParam: 1,
    queryFn: async ({ pageParam }) =>
      (await api.get<ReviewPage>(`/reviews/${id}`, { params: { page: pageParam, limit: 5 } })).data,
    getNextPageParam: ({ pagination }) =>
      pagination.page < pagination.totalPages ? pagination.page + 1 : undefined,
  });
}

function Star({ filled }: { filled: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="1em" height="1em" fill={filled ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth="1.45" strokeLinejoin="round">
      <path d="m12 2 3 6.4 7 1-5.1 5 1.2 7-6.1-3.3-6.1 3.3 1.2-7-5.1-5 7-1z" />
    </svg>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value} out of 5 stars`} className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map(n => <Star key={n} filled={n <= Math.round(value)} />)}
    </span>
  );
}

function ReviewForm({ product }: { product: Product }) {
  const user = useAuthStore(s => s.user);
  const loading = useAuthStore(s => s.loading);
  const client = useQueryClient();
  const accessKey = ["review-access", product.id, user?.id];
  const access = useQuery({
    queryKey: accessKey,
    enabled: !!user,
    queryFn: async () => (await api.get<{ status: Access }>(`/reviews/${product.id}/access`)).data.status,
  });
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!rating || saving) return;
    setSaving(true);
    setError("");
    try {
      await api.post("/reviews", { productId: product.id, rating, comment: comment.trim() });
      client.setQueryData(accessKey, "ALREADY_REVIEWED");
      toast.success("Your review has been published.");
      await Promise.all([
        client.invalidateQueries({ queryKey: ["reviews", product.id] }),
        client.invalidateQueries({ queryKey: ["catalog"] }),
      ]);
    } catch (err) {
      const code = getApiErrorCode(err);
      if (code === "ALREADY_REVIEWED" || code === "PURCHASE_REQUIRED") {
        client.setQueryData(accessKey, code);
      } else {
        setError("We couldn’t publish your review. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading || (user && access.isPending)) return <p role="status">Checking review access…</p>;
  if (!user) {
    return (
      <div>
        <h3 className="font-serif text-2xl">How did they fit?</h3>
        <p className="mt-2 mb-5 text-light-charcoal">Sign in with the account you used to order these shoes. You can leave a review after delivery.</p>
        <Link className="btn btn-secondary btn-large" href={`/login?redirect=${encodeURIComponent("/product/" + product.handle + "#reviews")}`}>
          Sign in to review
        </Link>
      </div>
    );
  }
  if (access.isError) return <button className="underline" onClick={() => access.refetch()}>Couldn’t check review access. Try again</button>;
  if (access.data === "ALREADY_REVIEWED") return (
    <div><h3 className="font-serif text-2xl">Thanks for your review</h3>
      <p className="mt-2 text-light-charcoal">You’ve already shared your experience with these shoes.</p></div>
  );
  if (access.data !== "ELIGIBLE") return (
    <div><h3 className="font-serif text-2xl">Write a review</h3>
      <p className="mt-2 mb-4 text-light-charcoal">You can rate these shoes once your order is marked as delivered.</p>
      <Link href="/orders" className="underline underline-offset-4">View my orders</Link></div>
  );

  return (
    <form onSubmit={submit}>
      <h3 className="font-serif text-2xl">Write a review</h3>
      <fieldset disabled={saving} className="mt-2">
        <legend className="sr-only">Your rating</legend>
        <div className="flex items-center flex-wrap gap-x-3">
          <div className="flex" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map(n => (
              <label key={n} className="cursor-pointer" onMouseEnter={() => setHover(n)}>
                <input className="sr-only peer" type="radio" name="rating" aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
                  checked={rating === n} onChange={() => setRating(n)} value={n} required />
                <span className="flex items-center justify-center size-10 text-2xl rounded peer-focus-visible:outline">
                  <Star filled={n <= (hover || rating)} />
                </span>
              </label>
            ))}
          </div>
          <span className="text-xs text-light-charcoal">{labels[hover || rating]}</span>
        </div>
      </fieldset>
      <label htmlFor="review-comment" className="block mt-3 mb-2 font-medium">Your comment (optional)</label>
      <textarea id="review-comment" rows={3} value={comment} disabled={saving} maxLength={1000}
        onChange={e => setComment(e.target.value)} placeholder="How was the fit, comfort and feel after a day of wear?"
        className="block w-full resize-y rounded-xl border border-stroke p-3 focus:outline-black" />
      {error && <p role="alert" className="mt-2 text-red">{error}</p>}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-xs text-light-charcoal">{comment.length} / 1000</span>
        <button className="btn btn-secondary btn-large" disabled={!rating || saving}>{saving ? "Posting…" : "Post review"}</button>
      </div>
    </form>
  );
}

export default function ProductReviews({ product, reviews }: {
  product: Product; reviews: ReturnType<typeof useProductReviews>;
}) {
  const userId = useAuthStore(s => s.user?.id);
  const stats = reviews.data?.pages[0];
  const count = stats?.totalReviews ?? 0;
  useEffect(() => {
    if (window.location.hash === "#reviews") document.getElementById("reviews")?.scrollIntoView();
  }, []);

  return (
    <section id="reviews" aria-labelledby="review-heading" className="mt-12 scroll-mt-28 rounded-[var(--radius)] bg-white px-5 py-7 md:p-10">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-7 md:grid-cols-2 md:gap-0">
          <div className="md:pr-10 lg:pr-16">
            <h2 id="review-heading" className="font-serif text-3xl md:text-4xl">Customer reviews</h2>
            {!stats ? reviews.isError ? (
              <button className="mt-4 underline" onClick={() => reviews.refetch()}>Couldn’t load reviews. Try again</button>
            ) : <p role="status" className="mt-4">Loading reviews…</p> : (
              <>
                <div className="mt-5 flex items-center gap-4">
                  <span className="font-serif text-5xl">{count ? stats.averageRating.toFixed(1) : "—"}</span>
                  <div className="grid gap-1 text-lg">
                    <Stars value={stats.averageRating} />
                    <span className="text-xs text-light-charcoal">{count ? `${count} ${count === 1 ? "review" : "reviews"}` : "No reviews yet"}</span>
                  </div>
                </div>
                <div className="mt-5 grid gap-2">
                  {[5, 4, 3, 2, 1].map(n => {
                    const votes = stats.ratingBreakdown[n] ?? 0;
                    return (
                      <div key={n} className="flex items-center gap-3 text-xs tabular-nums">
                        <span className="w-12">{n} {n === 1 ? "star" : "stars"}</span>
                        <div className="flex-1 h-1.5 rounded-full bg-[#edeae4]">
                          <div className="h-full rounded-full bg-black" style={{ width: `${count ? votes * 100 / count : 0}%` }} />
                        </div>
                        <span className="min-w-6 text-right">{votes}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
          <div className="min-w-0 border-t border-stroke pt-6 text-sm leading-relaxed md:border-t-0 md:border-l md:pt-0 md:pl-10 lg:pl-16 md:self-stretch md:grid md:items-center">
            <ReviewForm key={userId ?? "guest"} product={product} />
          </div>
        </div>
        {!!count && (
          <div className="mt-8">
            {reviews.data?.pages.flatMap(p => p.reviews).map(review => (
              <article key={review.id} className="grid gap-3 border-t border-stroke py-6 text-sm md:grid-cols-[15rem_1fr]">
                <div className="flex items-center gap-3 md:self-start">
                  <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-[#edeae4] font-serif text-lg">
                    {review.user?.name?.trim().charAt(0).toUpperCase() || "A"}
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-semibold break-words">{review.user?.name || "Anonymous"}</h3>
                    <time className="text-xs text-light-charcoal" dateTime={review.createdAt}>
                      {new Date(review.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </time>
                  </div>
                </div>
                <div className="min-w-0">
                  <Stars value={review.rating} />
                  {review.comment && <p className="mt-2 whitespace-pre-wrap break-words leading-relaxed text-light-charcoal">{review.comment}</p>}
                  {review.adminReply && (
                    <aside className="mt-4 rounded-xl bg-[#f5f3ef] px-5 py-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <strong className="text-xs">FreshShoe Team</strong>
                        {review.repliedAt && <time dateTime={review.repliedAt} className="text-xs text-light-charcoal">
                          {new Date(review.repliedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                        </time>}
                      </div>
                      <p className="mt-2 whitespace-pre-wrap break-words leading-relaxed">{review.adminReply}</p>
                    </aside>
                  )}
                </div>
              </article>
            ))}
            {reviews.hasNextPage && <div className="mt-2 text-center">
              <button className="btn btn-outline-black btn-large" disabled={reviews.isFetchingNextPage}
                onClick={() => reviews.fetchNextPage()}>
                {reviews.isFetchingNextPage ? "Loading…" : reviews.isFetchNextPageError ? "Try again" : "Show more reviews"}
              </button>
            </div>}
          </div>
        )}
      </div>
    </section>
  );
}
