"use client";

// web/src/app/login/page.tsx
// Port từ client/src/views/LoginView.vue
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuthStore } from "@/stores/useAuthStore";
import { useCartStore } from "@/stores/useCartStore";
import { toast } from "@/stores/useToastStore";
import { getApiErrorCode, getApiErrorMessage } from "@/lib/api";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const login = useAuthStore((s) => s.login);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password);

      const cart = useCartStore.getState();
      await cart.mergeGuestCart();
      await cart.fetchCart();

      toast.success("Signed in.");
      router.push(searchParams.get("redirect") || "/");
    } catch (e) {
      const code = getApiErrorCode(e);
      if (code === "EMAIL_NOT_FOUND") setError("No account found with this email");
      else if (code === "WRONG_PASSWORD") setError("Incorrect password");
      else if (code === "BAD_CREDENTIALS") setError("Invalid email or password");
      else setError(getApiErrorMessage(e, "Failed to sign in. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page mx-auto max-w-md pb-16">
      <div className="rounded-[var(--radius)] bg-white p-8">
        <p className="mb-2 text-center font-mono text-xs uppercase tracking-widest text-light-charcoal">
          Account
        </p>
        <h1 className="mb-8 text-center font-serif text-2xl md:text-3xl">Sign In</h1>

        <form className="grid gap-4" onSubmit={handleLogin}>
          {error && <p className="rounded-xl bg-red/10 p-3 text-sm text-red">{error}</p>}

          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              className="field"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              className="field"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn btn-secondary btn-large mt-2 w-full"
          >
            {loading ? "Signing in…" : "Sign In"}
          </button>
        </form>
      </div>

      <p className="mt-6 text-center text-xs tracking-wide text-light-charcoal">
        Don&apos;t have an account?
        <Link href="/register" className="ml-1 font-medium text-black underline hover:no-underline">
          Create account
        </Link>
      </p>
      <p className="mt-2 text-center text-xs tracking-wide text-light-charcoal">
        Ordered as a guest?
        <Link
          href="/order-lookup"
          className="ml-1 font-medium text-black underline hover:no-underline"
        >
          Track your order
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
