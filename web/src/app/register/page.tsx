"use client";

// web/src/app/register/page.tsx
// Port từ client/src/views/RegisterView.vue
import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/useAuthStore";
import { useCartStore } from "@/stores/useCartStore";
import { toast } from "@/stores/useToastStore";
import api, { getApiErrorCode, getApiErrorMessage } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const register = useAuthStore((s) => s.register);

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    phone: "",
  });
  const [otp, setOtp] = useState("");
  const [requireOtp, setRequireOtp] = useState(false);
  const [infoMessage, setInfoMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resendCountdown, setResendCountdown] = useState(0);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const timer = setTimeout(() => setResendCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCountdown]);

  async function handleResendOtp() {
    if (resendCountdown > 0 || resending) return;
    setResending(true);
    setError("");
    try {
      await api.post("/auth/send-otp", { email: form.email, purpose: "registration" });
      setResendCountdown(60);
      toast.success("Đã gửi mã OTP mới tới email của bạn.");
    } catch (e) {
      setError(getApiErrorMessage(e, "Không thể gửi lại mã OTP. Vui lòng thử lại sau."));
    } finally {
      setResending(false);
    }
  }

  // Server (Joi) yêu cầu: >= 8 ký tự, có chữ hoa, chữ thường và số.
  // Mirror ở client để lỗi hiện ngay khi gõ, không phải chờ round-trip.
  const rules = {
    length: form.password.length >= 8,
    upper: /[A-Z]/.test(form.password),
    lower: /[a-z]/.test(form.password),
    digit: /\d/.test(form.password),
  };
  const passwordValid = Object.values(rules).every(Boolean);
  const passwordsMatch =
    form.confirmPassword.length > 0 && form.password === form.confirmPassword;
  const canSubmit = passwordValid && passwordsMatch && (!requireOtp || otp.length === 6) && !loading;

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!passwordValid) {
      setError("Password does not meet the requirements below");
      return;
    }
    if (!passwordsMatch) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      await register({
        name: form.name,
        email: form.email,
        password: form.password,
        phone: form.phone || undefined,
        otp: requireOtp ? otp : undefined,
      });

      const cart = useCartStore.getState();
      await cart.mergeGuestCart();
      await cart.fetchCart();

      toast.success("Account created.");
      const checkout = new URLSearchParams(window.location.search).get("redirect") === "/checkout";
      router.push(checkout ? "/checkout" : "/");
    } catch (e) {
      const code = getApiErrorCode(e);
      if (code === "OTP_REQUIRED") {
        setRequireOtp(true);
        setInfoMessage(
          "Vui lòng nhập mã OTP đã gửi đến email để xác minh và kích hoạt tài khoản."
        );
        toast.warning("Vui lòng kiểm tra email để lấy mã OTP xác minh.");
      } else if (code === "INVALID_OTP") {
        setError(getApiErrorMessage(e, "Mã OTP không chính xác. Vui lòng kiểm tra lại."));
      } else if (code === "EXPIRED_OTP") {
        setError("Mã OTP đã hết hạn. Vui lòng thử lại.");
      } else if (code === "OTP_MAX_ATTEMPTS") {
        setError("Mã OTP đã bị khóa do nhập sai quá nhiều lần. Vui lòng thử lại sau.");
      } else if (code === "EMAIL_EXISTS" || code === "EMAIL_TAKEN") {
        setError("An account with this email already exists");
      } else {
        setError(getApiErrorMessage(e, "Failed to create account. Please try again."));
      }
    } finally {
      setLoading(false);
    }
  }

  const ruleItems = [
    { ok: rules.length, label: "At least 8 characters" },
    { ok: rules.upper, label: "One uppercase letter" },
    { ok: rules.lower, label: "One lowercase letter" },
    { ok: rules.digit, label: "One number" },
  ];

  return (
    <div className="page mx-auto max-w-md pb-16">
      <div className="rounded-[var(--radius)] bg-white p-8">
        <p className="mb-2 text-center font-mono text-xs uppercase tracking-widest text-light-charcoal">
          Account
        </p>
        <h1 className="mb-8 text-center font-serif text-2xl md:text-3xl">Create Account</h1>

        <form className="grid gap-4" onSubmit={handleRegister}>
          {error && <p className="rounded-xl bg-red/10 p-3 text-sm text-red">{error}</p>}
          {infoMessage && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              {infoMessage}
            </p>
          )}

          <div>
            <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">
              Full name
            </label>
            <input
              type="text"
              required
              maxLength={100}
              autoComplete="name"
              className="field"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">Email</label>
            <input
              type="email"
              required
              autoComplete="email"
              className="field"
              placeholder="you@example.com"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">
              Phone (optional)
            </label>
            <input
              type="tel"
              maxLength={20}
              autoComplete="tel"
              className="field"
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">
              Password
            </label>
            <input
              type="password"
              required
              autoComplete="new-password"
              className="field"
              placeholder="••••••••"
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
            />

            {form.password.length > 0 && (
              <ul className="mt-2 grid gap-1">
                {ruleItems.map((r) => (
                  <li
                    key={r.label}
                    className={`flex items-center gap-1.5 text-xs ${
                      r.ok ? "text-green" : "text-light-charcoal"
                    }`}
                  >
                    <span aria-hidden="true">{r.ok ? "✓" : "○"}</span>
                    {r.label}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">
              Confirm password
            </label>
            <input
              type="password"
              required
              autoComplete="new-password"
              className="field"
              placeholder="••••••••"
              value={form.confirmPassword}
              onChange={(e) => set("confirmPassword", e.target.value)}
            />
            {form.confirmPassword.length > 0 && !passwordsMatch && (
              <p className="mt-1.5 text-xs text-red">Passwords do not match</p>
            )}
          </div>

          {requireOtp && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
              <label className="mb-1.5 block text-xs font-semibold tracking-wide text-charcoal">
                Mã xác thực OTP (6 chữ số)
              </label>
              <input
                type="text"
                required
                maxLength={6}
                placeholder="123456"
                className="field text-center font-mono text-lg tracking-widest"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              />
              <p className="mt-1.5 text-xs text-light-charcoal">
                Vui lòng nhập mã OTP đã được gửi tới <strong>{form.email}</strong> để xác minh quyền sở hữu tài khoản.
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-blue-100 pt-2 text-xs">
                <span className="text-light-charcoal">Chưa nhận được mã?</span>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCountdown > 0 || resending}
                  className="font-medium text-black underline disabled:cursor-not-allowed disabled:opacity-50 hover:no-underline"
                >
                  {resendCountdown > 0 ? `Gửi lại sau (${resendCountdown}s)` : resending ? "Đang gửi..." : "Gửi lại mã OTP"}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="btn btn-secondary btn-large mt-2 w-full"
          >
            {loading ? "Creating account…" : requireOtp ? "Verify & Activate Account" : "Create Account"}
          </button>
        </form>
      </div>

      <p className="mt-6 text-center text-xs tracking-wide text-light-charcoal">
        Already have an account?
        <Link href="/login" className="ml-1 font-medium text-black underline hover:no-underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
