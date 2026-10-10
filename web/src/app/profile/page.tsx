"use client";

// web/src/app/profile/page.tsx
// Port từ client/src/views/ProfileView.vue
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import RequireAuth from "@/components/layout/RequireAuth";
import { useAuthStore } from "@/stores/useAuthStore";
import { useCartStore } from "@/stores/useCartStore";
import { toast } from "@/stores/useToastStore";
import { getApiErrorMessage } from "@/lib/api";
import type { Address } from "@/lib/types";

function ProfileForm() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const logout = useAuthStore((s) => s.logout);

  const [form, setForm] = useState({ name: "", phone: "" });
  const [address, setAddress] = useState<Address>({
    street: "",
    ward: "",
    district: "",
    city: "",
  });
  const [saving, setSaving] = useState(false);

  // Điền form khi user về (hoặc đổi)
  useEffect(() => {
    if (!user) return;
    setForm({ name: user.name || "", phone: user.phone || "" });
    const saved = typeof user.address === "object" && user.address ? user.address : null;
    setAddress({
      street: saved?.street || "",
      ward: saved?.ward || "",
      district: saved?.district || "",
      city: saved?.city || "",
    });
  }, [user]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      // Địa chỉ trống thì gửi undefined — tránh ghi object rỗng vào DB
      const hasAddress = Object.values(address).some((v) => v && v.trim());
      await updateProfile({
        name: form.name,
        phone: form.phone || undefined,
        address: hasAddress ? address : undefined,
      });
      toast.success("Profile updated.");
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Could not save your profile"));
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    await logout();
    useCartStore.getState().clearLocalCart();
    toast.success("Signed out.");
    router.push("/");
  }

  return (
    <div className="page mx-auto max-w-2xl pb-12">
      <div className="mb-6">
        <p className="mb-2 font-mono text-xs uppercase tracking-widest text-light-charcoal">
          Account
        </p>
        <h1 className="font-serif text-2xl md:text-3xl">Profile</h1>
      </div>

      <form className="grid gap-2.5" onSubmit={handleSave}>
        <section className="rounded-[var(--radius)] bg-white p-6">
          <h2 className="mb-5 font-mono text-xs uppercase tracking-widest">Details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                Full name
              </label>
              <input
                type="text"
                required
                maxLength={100}
                className="field"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                Email
              </label>
              {/* Email là khoá định danh tài khoản — server không cho đổi */}
              <input type="email" disabled className="field opacity-60" value={user?.email || ""} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                Phone
              </label>
              <input
                type="tel"
                maxLength={20}
                className="field"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>
        </section>

        <section className="rounded-[var(--radius)] bg-white p-6">
          <h2 className="mb-5 font-mono text-xs uppercase tracking-widest">Default address</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                Street address
              </label>
              <input
                type="text"
                className="field"
                value={address.street || ""}
                onChange={(e) => setAddress({ ...address, street: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                Apartment, suite, etc.
              </label>
              <input
                type="text"
                className="field"
                value={address.ward || ""}
                onChange={(e) => setAddress({ ...address, ward: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">City</label>
              <input
                type="text"
                className="field"
                value={address.city || ""}
                onChange={(e) => setAddress({ ...address, city: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                State / Province
              </label>
              <input
                type="text"
                className="field"
                value={address.district || ""}
                onChange={(e) => setAddress({ ...address, district: e.target.value })}
              />
            </div>
          </div>
        </section>

        <div className="flex flex-col gap-3 sm:flex-row">
          <button type="submit" disabled={saving} className="btn btn-secondary btn-large">
            {saving ? "Saving…" : "Save Changes"}
          </button>
          <button
            type="button"
            className="btn btn-outline-black btn-large"
            onClick={handleLogout}
          >
            Sign Out
          </button>
        </div>
      </form>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <RequireAuth>
      <ProfileForm />
    </RequireAuth>
  );
}
