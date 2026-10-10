"use client";

// web/src/components/layout/GlobalBanner.tsx
// Port từ client/src/components/layout/GlobalBanner.vue
//
// allbirds' global banner: dải #212121 đặc ghim trên header, xoay vòng các
// thông báo ngắn với nút chevron 2 bên. Không có nút đóng — thanh này cố định.
import { useEffect, useRef, useState } from "react";

const MESSAGES = [
  "Free ground shipping on orders over $100",
  "Free returns and exchanges within 30 days",
  "Carbon footprint printed on every product",
];

export default function GlobalBanner() {
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function restart() {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setIndex((i) => (i + 1) % MESSAGES.length);
    }, 5000);
  }

  function go(step: number) {
    setIndex((i) => (i + step + MESSAGES.length) % MESSAGES.length);
    restart();
  }

  useEffect(() => {
    restart();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Fade transition khi đổi message
  useEffect(() => {
    setVisible(false);
    const t = setTimeout(() => setVisible(true), 50);
    return () => clearTimeout(t);
  }, [index]);

  return (
    <section
      className="relative z-[var(--z-global-banner)] bg-black text-white"
      role="region"
      aria-label="Announcement"
    >
      <div className="relative flex items-center justify-center px-8 py-2">
        <button
          type="button"
          className="absolute left-0 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center text-current"
          aria-label="Previous announcement"
          onClick={() => go(-1)}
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

        <p
          className={`text-center text-[10px] tracking-wider transition-opacity duration-[400ms] ease-[var(--ease-sine-in-out)] md:text-xs ${
            visible ? "opacity-100" : "opacity-0"
          }`}
          aria-live="polite"
        >
          {MESSAGES[index]}
        </p>

        <button
          type="button"
          className="absolute right-0 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center text-current"
          aria-label="Next announcement"
          onClick={() => go(1)}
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
      </div>
    </section>
  );
}
