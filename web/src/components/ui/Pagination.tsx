"use client";

// web/src/components/ui/Pagination.tsx
// Port từ client/src/components/ui/Pagination.vue

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export default function Pagination({
  currentPage,
  totalPages,
  onPageChange,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  function goTo(page: number) {
    if (page >= 1 && page <= totalPages && page !== currentPage) {
      onPageChange(page);
    }
  }

  // Hiện tối đa 5 trang quanh trang hiện tại
  const pages: number[] = [];
  const start = Math.max(1, currentPage - 2);
  const end = Math.min(totalPages, currentPage + 2);
  for (let i = start; i <= end; i++) pages.push(i);

  return (
    <nav className="mt-10 flex items-center justify-center gap-2">
      <button
        type="button"
        className="btn btn-icon-black size-9"
        disabled={currentPage <= 1}
        aria-label="Previous page"
        onClick={() => goTo(currentPage - 1)}
      >
        <svg
          className="size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
      </button>

      {pages.map((p) => (
        <button
          key={p}
          type="button"
          className={`btn size-9 !px-0 ${
            p === currentPage ? "btn-secondary" : "btn-outline-black"
          }`}
          aria-current={p === currentPage ? "page" : undefined}
          onClick={() => goTo(p)}
        >
          {p}
        </button>
      ))}

      <button
        type="button"
        className="btn btn-icon-black size-9"
        disabled={currentPage >= totalPages}
        aria-label="Next page"
        onClick={() => goTo(currentPage + 1)}
      >
        <svg
          className="size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </nav>
  );
}
