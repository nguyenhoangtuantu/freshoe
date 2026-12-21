"use client";

// web/src/app/login/page.tsx
// Port từ client/src/views/LoginView.vue
// Tích hợp quên mật khẩu bằng OTP 6 số tại chỗ (Phương án A)
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuthStore } from "@/stores/useAuthStore";
import { useCartStore } from "@/stores/useCartStore";
import { toast } from "@/stores/useToastStore";
import api, { getApiErrorCode, getApiErrorMessage } from "@/lib/api";

type ViewMode = "login" | "forgot_request" | "forgot_verify" | "forgot_reset";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const login = useAuthStore((s) => s.login);

  const [view, setView] = useState<ViewMode>("login");

  // Form states
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  const [resendCountdown, setResendCountdown] = useState(0);
  const [resending, setResending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Countdown timer cho nút gửi lại mã OTP
  useEffect(() => {
    if (resendCountdown <= 0) return;
    const timer = setTimeout(() => setResendCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCountdown]);

  // ================= 1. XỬ LÝ ĐĂNG NHẬP =================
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

  // ================= 2. XỬ LÝ GỬI MÃ OTP QUÊN MẬT KHẨU =================
  async function handleSendForgotOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const trimmed = email.trim();
    if (!trimmed) {
      setError("Please enter your email address");
      return;
    }

    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email: trimmed });
      toast.success("Verification code sent to your email.");
      setOtp("");
      setResendCountdown(60);
      setView("forgot_verify");
    } catch (e) {
      const code = getApiErrorCode(e);
      if (code === "GUEST_ACCOUNT") {
        setError(
          "This email was used for guest checkout and has no password yet. Please create an account to set a password.",
        );
      } else {
        setError(getApiErrorMessage(e, "Could not send verification code. Please try again."));
      }
    } finally {
      setLoading(false);
    }
  }

  // ================= 3. GỬI LẠI MÃ OTP =================
  async function handleResendForgotOtp() {
    if (resendCountdown > 0 || resending) return;
    setResending(true);
    setError("");
    try {
      await api.post("/auth/forgot-password", { email: email.trim() });
      setOtp("");
      setResendCountdown(60);
      toast.success("A new verification code has been sent.");
    } catch (e) {
      setError(getApiErrorMessage(e, "Could not resend code. Please try again."));
    } finally {
      setResending(false);
    }
  }

  function clearResetForm() {
    setOtp("");
    setResetToken("");
    setNewPassword("");
    setConfirmNewPassword("");
    setError("");
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (loading || resending || otp.length !== 6) return;
    setLoading(true);
    setError("");
    try {
      const { data } = await api.post("/auth/verify-reset-otp", { email: email.trim(), otp });
      if (!data.resetToken) throw new Error("Missing reset token");
      setResetToken(data.resetToken);
      setOtp("");
      setView("forgot_reset");
    } catch (e) {
      setError(getApiErrorMessage(e, "Could not verify the code. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      await api.post("/auth/reset-password", {
        email: email.trim(),
        resetToken,
        newPassword,
      });

      toast.success("Password reset successfully. Please sign in with your new password.");
      setPassword("");
      clearResetForm();
      setView("login");
    } catch (e) {
      if (getApiErrorCode(e) === "INVALID_RESET_TOKEN") {
        clearResetForm();
        setView("forgot_request");
        setError("Your verification has expired. Request a new code.");
      } else {
        setError(getApiErrorMessage(e, "Failed to reset password. Please try again."));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page mx-auto max-w-md pb-16">
      <div className="rounded-[var(--radius)] bg-white p-8 border border-stroke shadow-sm">
        <p className="mb-2 text-center font-mono text-xs uppercase tracking-widest text-light-charcoal">
          Account
        </p>

        {/* ================= VIEW 1: ĐĂNG NHẬP THƯỜNG ================= */}
        {view === "login" && (
          <>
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
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="password"
                    className="block text-xs tracking-wide text-light-charcoal"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setError("");
                      setView("forgot_request");
                    }}
                    className="text-xs text-light-charcoal underline hover:text-black transition-colors"
                  >
                    Forgot password?
                  </button>
                </div>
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
          </>
        )}

        {/* ================= VIEW 2: YÊU CẦU MÃ OTP ================= */}
        {view === "forgot_request" && (
          <>
            <h1 className="mb-2 text-center font-serif text-2xl md:text-3xl">Reset Password</h1>
            <p className="mb-6 text-center text-xs text-light-charcoal leading-relaxed">
              Enter your email address and we will send a 6-digit verification code to reset your password.
            </p>

            <form className="grid gap-4" onSubmit={handleSendForgotOtp}>
              {error && <p className="rounded-xl bg-red/10 p-3 text-sm text-red">{error}</p>}

              <div>
                <label
                  htmlFor="forgot-email"
                  className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
                >
                  Email address
                </label>
                <input
                  id="forgot-email"
                  disabled={loading}
                  type="email"
                  required
                  autoComplete="email"
                  className="field"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <button
                type="submit"
                disabled={loading || !email.trim()}
                className="btn btn-secondary btn-large mt-2 w-full"
              >
                {loading ? "Sending code…" : "Send Verification Code"}
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setError("");
                  setView("login");
                }}
                className="mt-2 text-center text-xs text-light-charcoal underline hover:text-black"
              >
                ← Back to Sign In
              </button>
            </form>
          </>
        )}

        {/* ================= VIEW 3: XÁC MINH OTP ================= */}
        {view === "forgot_verify" && (
          <>
            <h1 className="mb-2 text-center font-serif text-2xl md:text-3xl">Verify Your Email</h1>
            <p className="mb-5 text-center text-xs text-light-charcoal leading-relaxed">
              Enter the 6-digit code sent to <strong className="text-black">{email}</strong>.
            </p>

            <form className="grid gap-4" onSubmit={handleVerifyOtp}>
              {error && <p className="rounded-xl bg-red/10 p-3 text-sm text-red">{error}</p>}

              <div>
                <label
                  htmlFor="reset-otp"
                  className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
                >
                  6-digit verification code
                </label>
                <input
                  id="reset-otp"
                  type="text"
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  disabled={loading || resending}
                  maxLength={6}
                  placeholder="123456"
                  className="field text-center font-mono text-lg tracking-widest"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-light-charcoal pt-1">
                <span>Didn&apos;t receive code?</span>
                <button
                  type="button"
                  disabled={loading || resendCountdown > 0 || resending}
                  onClick={handleResendForgotOtp}
                  className="underline hover:text-black disabled:opacity-50 disabled:no-underline"
                >
                  {resending
                    ? "Resending…"
                    : resendCountdown > 0
                    ? `Resend in ${resendCountdown}s`
                    : "Resend code"}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading || resending || otp.length !== 6}
                className="btn btn-secondary btn-large mt-2 w-full"
              >
                {loading ? "Verifying…" : "Verify Code"}
              </button>

              <button
                type="button"
                disabled={loading || resending}
                onClick={() => {
                  clearResetForm();
                  setView("login");
                }}
                className="mt-2 text-center text-xs text-light-charcoal underline hover:text-black"
              >
                ← Back to Sign In
              </button>
            </form>
          </>
        )}

        {view === "forgot_reset" && resetToken && (
          <>
            <h1 className="mb-5 text-center font-serif text-2xl md:text-3xl">Set New Password</h1>
            <form className="grid gap-4" onSubmit={handleResetPassword}>
              {error && <p className="rounded-xl bg-red/10 p-3 text-sm text-red">{error}</p>}

              <div>
                <label
                  htmlFor="new-password"
                  className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
                >
                  New password (at least 6 characters)
                </label>
                <input
                  id="new-password"
                  type="password"
                  required
                  autoComplete="new-password"
                  className="field"
                  placeholder="••••••••"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-new-password"
                  className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
                >
                  Confirm new password
                </label>
                <input
                  id="confirm-new-password"
                  type="password"
                  required
                  autoComplete="new-password"
                  className="field"
                  placeholder="••••••••"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                />
                {confirmNewPassword.length > 0 && newPassword !== confirmNewPassword && (
                  <p className="mt-1 text-xs text-red">Passwords do not match</p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading || newPassword.length < 6 || newPassword !== confirmNewPassword}
                className="btn btn-secondary btn-large mt-2 w-full"
              >
                {loading ? "Updating password…" : "Reset Password"}
              </button>

              <button
                type="button"
                disabled={loading || resending}
                onClick={() => {
                  clearResetForm();
                  setView("login");
                }}
                className="mt-2 text-center text-xs text-light-charcoal underline hover:text-black"
              >
                ← Back to Sign In
              </button>
            </form>
          </>
        )}
      </div>

      {view === "login" && (
        <>
          <p className="mt-6 text-center text-xs tracking-wide text-light-charcoal">
            Don&apos;t have an account?
            <Link
              href={searchParams.get("redirect") === "/checkout" ? "/register?redirect=/checkout" : "/register"}
              className="ml-1 font-medium text-black underline hover:no-underline"
            >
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
        </>
      )}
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
