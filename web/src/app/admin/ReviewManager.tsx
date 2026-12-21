"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import api, { getApiErrorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import Pagination from "@/components/ui/Pagination";
import { toast } from "@/stores/useToastStore";

type Review = {
  id: number;
  user: { name: string };
  product: { id: number; title: string; handle: string; isActive: boolean };
  rating: number;
  comment: string | null;
  createdAt: string;
  adminReply: string | null;
  repliedAt: string | null;
};

function ReviewRow({ review }: { review: Review }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { product, user } = review;

  async function save(remove: boolean) {
    if (busy || (!remove && !draft?.trim())) return;
    if (remove && !window.confirm(
      `Permanently delete the ${review.rating}-star review by ${user.name} for “${product.title}”? The comment, rating and store reply will be removed. This cannot be undone.`,
    )) return;
    setBusy(true);
    const path = `/admin/reviews/${review.id}`;
    try {
      if (remove) await api.delete(path);
      else await api.put(path + "/reply", { reply: draft?.trim() });
      setDraft(null);
      toast.success(remove ? "Review deleted." : "Reply published.");
      await Promise.all([
        client.invalidateQueries({ queryKey: ["admin-reviews"] }),
        client.invalidateQueries({ queryKey: ["reviews", product.id] }),
        ...(remove ? [
          client.invalidateQueries({ queryKey: ["catalog"] }),
          client.invalidateQueries({ queryKey: ["review-access", product.id] }),
        ] : []),
      ]);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not save changes. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="grid gap-4 py-6 text-sm md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] md:gap-8">
      <div className="min-w-0 break-words">
        <p className="font-semibold">{user.name}</p>
        <time dateTime={review.createdAt} className="text-xs text-light-charcoal">{formatDate(review.createdAt)}</time>
        <p className="mt-2 text-xs text-light-charcoal">
          {product.isActive ? <Link className="underline underline-offset-2" href={`/product/${product.handle}#reviews`}>
            {product.title}
          </Link> : product.title}
        </p>
      </div>
      <div className="min-w-0">
        <span aria-label={`${review.rating} out of 5 stars`} className="tracking-widest">
          {"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}
        </span>
        <p className="mt-2 whitespace-pre-wrap break-words leading-relaxed">{review.comment || "Rating only"}</p>
        {draft !== null ? (
          <form className="mt-4" onSubmit={e => { e.preventDefault(); void save(false); }}>
            <label className="text-xs font-semibold">Public reply from FreshShoe
              <textarea autoFocus rows={3} maxLength={1000} required value={draft} disabled={busy}
                onChange={e => setDraft(e.target.value)} placeholder="Write a reply…"
                className="block mt-2 w-full rounded-xl border border-stroke p-3 font-normal text-sm" />
            </label>
            <div className="mt-3 flex flex-wrap gap-3 items-center text-xs">
              <span className="mr-auto text-light-charcoal">{draft.length} / 1000</span>
              <button type="button" disabled={busy} className="underline" onClick={() => setDraft(null)}>Cancel</button>
              <button className="btn btn-secondary btn-sm" disabled={busy || !draft.trim()}>
                {busy ? "Saving…" : review.adminReply ? "Save changes" : "Publish reply"}
              </button>
            </div>
          </form>
        ) : review.adminReply && (
          <div className="mt-4 rounded-xl bg-[#f5f3ef] px-4 py-3">
            <p className="text-xs font-semibold">FreshShoe {review.repliedAt && <span className="ml-2 font-normal text-light-charcoal">{formatDate(review.repliedAt)}</span>}</p>
            <p className="mt-1 whitespace-pre-wrap break-words">{review.adminReply}</p>
          </div>
        )}
      </div>
      <div className="flex items-start gap-4 text-xs font-semibold">
        {draft === null && <button className="underline" disabled={busy} onClick={() => setDraft(review.adminReply ?? "")}>
          {review.adminReply ? "Edit reply" : "Reply"}
        </button>}
        <button className="text-red underline" disabled={busy} onClick={() => save(true)}>Delete</button>
      </div>
    </article>
  );
}

export default function ReviewManager() {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [state, setState] = useState("");
  const [rating, setRating] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  const { data, isError, refetch } = useQuery({
    queryKey: ["admin-reviews", q, rating, state, page],
    queryFn: async ({ signal }) => (await api.get<{ reviews: Review[]; total: number; totalPages: number }>(
      "/admin/reviews", { signal, params: { q: q || undefined, state: state || undefined, rating: rating || undefined, page } },
    )).data,
  });
  useEffect(() => {
    if (data && page > data.totalPages) setPage(data.totalPages);
  }, [data, page]);

  return (
    <section>
      <div className="grid gap-3 mb-6 md:grid-cols-[1fr_12rem_10rem]">
        <input type="search" aria-label="Search reviews" maxLength={200} className="field text-xs md:max-w-md"
          placeholder="Search by product, customer or comment…" value={search} onChange={e => setSearch(e.target.value)} />
        <select className="field text-xs" aria-label="Reply status" value={state}
          onChange={e => { setState(e.target.value); setPage(1); }}>
          <option value="">All reviews</option><option value="pending">Awaiting reply</option><option value="replied">Replied</option>
        </select>
        <select className="field text-xs" aria-label="Star rating" value={rating}
          onChange={e => { setRating(e.target.value); setPage(1); }}>
          <option value="">All ratings</option>
          {[5,4,3,2,1].map(n => <option key={n} value={n}>{n} {n === 1 ? "star" : "stars"}</option>)}
        </select>
      </div>
      <div className="rounded-[var(--radius)] border border-stroke bg-white p-6 shadow-sm">
        <h2 className="font-serif text-2xl mb-4">Customer reviews{data && ` (${data.total})`}</h2>
        {isError ? <button className="underline" onClick={() => refetch()}>Couldn’t load reviews. Try again</button>
          : !data ? <p role="status">Loading reviews…</p>
          : !data.total ? <p className="text-sm text-light-charcoal">{q || rating || state ? "No reviews match these filters." : "No customer reviews yet."}</p>
          : <div className="divide-y divide-stroke border-t border-stroke">
            {data.reviews.map(review => <ReviewRow key={review.id} review={review} />)}
          </div>}
        {data && <Pagination currentPage={page} totalPages={data.totalPages} onPageChange={setPage} />}
      </div>
    </section>
  );
}
