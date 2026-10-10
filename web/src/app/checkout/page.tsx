"use client";

// web/src/app/checkout/page.tsx — Thanh toán
// Port từ client/src/views/CheckoutView.vue
import { useEffect, useState } from "react";
import Link from "next/link";
import axios from "axios";
import api, { getApiErrorCode, getApiErrorMessage } from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { useCartStore } from "@/stores/useCartStore";
import { toast } from "@/stores/useToastStore";
import { formatPrice } from "@/lib/format";
import LoadingSpinner from "@/components/ui/LoadingSpinner";
import { isDbCartItem, type Address, type CartItem, type Order, type PaymentMethod } from "@/lib/types";

interface Line {
  key: string;
  title: string;
  image: string;
  size: string;
  quantity: number;
  lineTotal: number;
}

/** Gộp shape guest/DB giống CartView */
function toLine(i: CartItem): Line {
  const db = isDbCartItem(i);
  return {
    key: db ? `db-${i.cartItemId}` : `local-${i.productId}-${i.size}`,
    title: db ? i.product.title : i.title,
    image: db ? i.product.images?.[0]?.url || "" : i.image,
    size: i.size,
    quantity: i.quantity,
    lineTotal: db ? i.lineTotal : Number(i.price || 0) * i.quantity,
  };
}

// ==================== VALIDATION HELPERS ====================
function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function isValidPhone(phone: string): boolean {
  const trimmed = phone.trim();
  if (!/^[0-9+\s\-().]{8,20}$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 9 && digits.length <= 15;
}

function validateField(field: string, value: string): string | null {
  const trimmed = (value || "").trim();
  switch (field) {
    case "contact.name":
      if (!trimmed) return "Full name is required";
      if (trimmed.length > 100) return "Full name must be 100 characters or less";
      return null;
    case "contact.email":
      if (!trimmed) return "Email is required";
      if (!isValidEmail(trimmed)) return "Please enter a valid email address (e.g. name@example.com)";
      return null;
    case "contact.phone":
      if (!trimmed) return "Phone number is required";
      if (!isValidPhone(trimmed)) return "Please enter a valid phone number (9–15 digits)";
      return null;
    case "address.name":
      if (!trimmed) return "Recipient name is required";
      if (trimmed.length > 100) return "Recipient name must be 100 characters or less";
      return null;
    case "address.phone":
      if (!trimmed) return "Phone number is required";
      if (!isValidPhone(trimmed)) return "Please enter a valid phone number (9–15 digits)";
      return null;
    case "address.street":
      if (!trimmed) return "Street address is required";
      if (trimmed.length > 200) return "Street address must be 200 characters or less";
      return null;
    case "address.city":
      if (!trimmed) return "City is required";
      if (trimmed.length > 100) return "City must be 100 characters or less";
      return null;
    case "address.ward":
      if (trimmed.length > 100) return "Apartment/suite must be 100 characters or less";
      return null;
    case "address.district":
      if (trimmed.length > 100) return "State / Province must be 100 characters or less";
      return null;
    case "note":
      if (trimmed.length > 500) return "Order note must be 500 characters or less";
      return null;
    default:
      return null;
  }
}

function FieldError({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red">
      <svg className="size-3.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
        <path
          fillRule="evenodd"
          d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z"
          clipRule="evenodd"
        />
      </svg>
      <span>{error}</span>
    </p>
  );
}

export default function CheckoutPage() {
  const user = useAuthStore((s) => s.user);
  const isLoggedIn = !!user;

  // Guest phải chọn "continue as guest" trước khi form hiện ra.
  // Người đã đăng nhập vào thẳng form.
  const [guestConfirmed, setGuestConfirmed] = useState(false);
  const showForm = isLoggedIn || guestConfirmed;

  const [mounted, setMounted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [guestEmail, setGuestEmail] = useState("");

  const [contact, setContact] = useState({ name: "", email: "", phone: "" });
  const [address, setAddress] = useState<Address>({
    name: "",
    phone: "",
    street: "",
    ward: "",
    district: "",
    city: "",
  });
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [note, setNote] = useState("");

  // Validation states
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const [snap, setSnap] = useState(() => readSnapshot());

  function readSnapshot() {
    const s = useCartStore.getState();
    return {
      lines: s.items().map(toLine),
      itemCount: s.itemCount(),
      subtotal: s.subtotal(),
      shippingFee: s.shippingFee(),
      discount: s.discount(),
      total: s.total(),
      hasUnavailableItems: s.hasUnavailableItems(),
      isEmpty: s.isEmpty(),
      loading: s.loading,
      refreshing: s.refreshing,
      appliedCoupon: s.appliedCoupon,
    };
  }

  useEffect(() => {
    setMounted(true);
    const sync = () => setSnap(readSnapshot());
    sync();
    const unsub = useCartStore.subscribe(sync);
    useCartStore.getState().loadCart();
    return unsub;
  }, []);

  // Prefill từ profile khi user đã load xong
  useEffect(() => {
    if (!user) return;
    setAddress((prev) => {
      const saved = typeof user.address === "object" && user.address ? user.address : null;
      return {
        name: prev.name || user.name || "",
        phone: prev.phone || user.phone || "",
        street: prev.street || saved?.street || "",
        ward: prev.ward || saved?.ward || "",
        district: prev.district || saved?.district || "",
        city: prev.city || saved?.city || "",
      };
    });
  }, [user]);

  function handleBlur(field: string, value: string) {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateField(field, value);
    setErrors((prev) => {
      const next = { ...prev };
      if (err) next[field] = err;
      else delete next[field];
      return next;
    });
  }

  function handleContactChange(key: "name" | "email" | "phone", val: string) {
    setContact((prev) => ({ ...prev, [key]: val }));
    const field = `contact.${key}`;
    if (touched[field] || errors[field]) {
      const err = validateField(field, val);
      setErrors((prev) => {
        const next = { ...prev };
        if (err) next[field] = err;
        else delete next[field];
        return next;
      });
    }
  }

  function handleAddressChange(key: keyof Address, val: string) {
    setAddress((prev) => ({ ...prev, [key]: val }));
    const field = `address.${key}`;
    if (touched[field] || errors[field]) {
      const err = validateField(field, val);
      setErrors((prev) => {
        const next = { ...prev };
        if (err) next[field] = err;
        else delete next[field];
        return next;
      });
    }
  }

  function handleNoteChange(val: string) {
    setNote(val);
    if (touched.note || errors.note) {
      const err = validateField("note", val);
      setErrors((prev) => {
        const next = { ...prev };
        if (err) next.note = err;
        else delete next.note;
        return next;
      });
    }
  }

  function validateForm(): Record<string, string> {
    const errs: Record<string, string> = {};

    if (!isLoggedIn) {
      const cNameErr = validateField("contact.name", contact.name);
      if (cNameErr) errs["contact.name"] = cNameErr;

      const cEmailErr = validateField("contact.email", contact.email);
      if (cEmailErr) errs["contact.email"] = cEmailErr;

      const cPhoneErr = validateField("contact.phone", contact.phone);
      if (cPhoneErr) errs["contact.phone"] = cPhoneErr;
    }

    const aNameErr = validateField("address.name", address.name || "");
    if (aNameErr) errs["address.name"] = aNameErr;

    const aPhoneErr = validateField("address.phone", address.phone || "");
    if (aPhoneErr) errs["address.phone"] = aPhoneErr;

    const aStreetErr = validateField("address.street", address.street || "");
    if (aStreetErr) errs["address.street"] = aStreetErr;

    const aCityErr = validateField("address.city", address.city || "");
    if (aCityErr) errs["address.city"] = aCityErr;

    const aWardErr = validateField("address.ward", address.ward || "");
    if (aWardErr) errs["address.ward"] = aWardErr;

    const aDistErr = validateField("address.district", address.district || "");
    if (aDistErr) errs["address.district"] = aDistErr;

    const noteErr = validateField("note", note || "");
    if (noteErr) errs.note = noteErr;

    return errs;
  }

  const isFieldInvalid = (key: string) => !!(touched[key] && errors[key]);
  const fieldClass = (key: string) =>
    `field ${isFieldInvalid(key) ? "!border-red focus:!border-red focus:!ring-1 focus:!ring-red" : ""}`;

  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const formErrors = validateForm();
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors);
      const allTouched: Record<string, boolean> = {
        "address.name": true,
        "address.phone": true,
        "address.street": true,
        "address.city": true,
      };
      if (!isLoggedIn) {
        allTouched["contact.name"] = true;
        allTouched["contact.email"] = true;
        allTouched["contact.phone"] = true;
      }
      setTouched((prev) => ({ ...prev, ...allTouched }));

      setError("Please check the required fields highlighted below.");

      // Scroll to the first error element
      const firstKey = Object.keys(formErrors)[0];
      const fieldIdMap: Record<string, string> = {
        "contact.name": "contact-name",
        "contact.email": "contact-email",
        "contact.phone": "contact-phone",
        "address.name": "address-name",
        "address.phone": "address-phone",
        "address.street": "address-street",
        "address.city": "address-city",
        "address.ward": "address-ward",
        "address.district": "address-district",
        note: "order-note",
      };
      const elementId = fieldIdMap[firstKey];
      if (elementId) {
        const el = document.getElementById(elementId);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        el?.focus();
      }
      return;
    }

    setSubmitting(true);

    const cart = useCartStore.getState();
    const payload = {
      shippingAddress: {
        name: address.name?.trim(),
        phone: address.phone?.trim(),
        street: address.street?.trim(),
        ward: address.ward?.trim() || undefined,
        district: address.district?.trim() || undefined,
        city: address.city?.trim(),
      },
      paymentMethod,
      couponCode: cart.appliedCoupon?.code || undefined,
      note: note?.trim() || undefined,
    };

    try {
      let data;
      if (isLoggedIn) {
        // Giỏ lấy từ DB nên không gửi items
        ({ data } = await api.post("/orders", payload));
      } else {
        ({ data } = await api.post("/orders/guest", {
          ...payload,
          items: cart.guestOrderItems(),
          contact: {
            name: contact.name.trim(),
            email: contact.email.trim(),
            phone: contact.phone.trim(),
          },
        }));
        setGuestEmail(data.guestEmail || contact.email.trim());
      }

      setPlacedOrder(data.order);

      // Sau khi đặt, giỏ đã được clear ở server (user) hoặc không cần nữa (guest)
      if (isLoggedIn) {
        await cart.fetchCart();
      } else {
        cart.clearLocalCart();
      }
      cart.clearCoupon();

      toast.success("Order placed.");
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (axios.isAxiosError(e)) {
        const resData = e.response?.data as
          | { code?: string; errors?: Array<{ field?: string; message?: string }>; error?: string }
          | undefined;

        if (resData?.code === "VALIDATION_ERROR" && Array.isArray(resData.errors)) {
          const serverErrors: Record<string, string> = {};
          const mapping: Record<string, string> = {
            "contact.name": "contact.name",
            "contact.email": "contact.email",
            "contact.phone": "contact.phone",
            "shippingAddress.name": "address.name",
            "shippingAddress.phone": "address.phone",
            "shippingAddress.street": "address.street",
            "shippingAddress.city": "address.city",
            "shippingAddress.ward": "address.ward",
            "shippingAddress.district": "address.district",
          };
          for (const errItem of resData.errors) {
            if (errItem.field) {
              const targetKey = mapping[errItem.field] || errItem.field;
              serverErrors[targetKey] = errItem.message || "Invalid value";
            }
          }
          setErrors((prev) => ({ ...prev, ...serverErrors }));
          setTouched((prev) => ({
            ...prev,
            ...Object.keys(serverErrors).reduce((acc, k) => ({ ...acc, [k]: true }), {}),
          }));
        }
      }

      setError(getApiErrorMessage(e, "We could not place that order. Please try again."));
      // Hết hàng giữa lúc checkout -> reload giỏ để khách thấy
      if (getApiErrorCode(e) === "OUT_OF_STOCK") {
        await cart.loadCart();
      }
    } finally {
      setSubmitting(false);
    }
  }

  // ========== ORDER CONFIRMED ==========
  if (placedOrder) {
    return (
      <div className="page mx-auto max-w-5xl pb-12">
        <div className="mx-auto max-w-xl py-10 text-center">
          <div className="mx-auto mb-6 flex size-16 items-center justify-center rounded-full bg-green/10 text-3xl text-green">
            ✓
          </div>
          <h1 className="mb-3 font-serif text-2xl md:text-3xl">Order confirmed</h1>
          <p className="mb-6 text-sm text-light-charcoal">
            Your order number is{" "}
            <span className="font-medium uppercase tracking-wider text-black">
              {placedOrder.orderNumber}
            </span>
          </p>

          <div className="mb-6 grid gap-2 rounded-[var(--radius)] bg-white p-6 text-left text-sm">
            <div className="flex justify-between">
              <span className="text-light-charcoal">Total</span>
              <span className="font-medium uppercase tracking-wider">
                {formatPrice(placedOrder.total)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-light-charcoal">Payment</span>
              <span>
                {placedOrder.paymentMethod === "cod" ? "Cash on delivery" : "Bank transfer"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-light-charcoal">Items</span>
              <span>{placedOrder.items?.length || 0}</span>
            </div>
          </div>

          {/* Guest: nhắc cách tra cứu đơn sau này */}
          {!isLoggedIn && (
            <div className="mb-6 rounded-[var(--radius)] bg-natural-white p-5 text-left text-sm">
              <p className="mb-2 font-mono text-xs uppercase tracking-widest">
                Keep this for order lookup
              </p>
              <p className="leading-relaxed text-light-charcoal">
                Use order number{" "}
                <span className="font-medium text-black">{placedOrder.orderNumber}</span> together
                with <span className="font-medium text-black">{guestEmail}</span> to check its
                status any time.
              </p>
              <p className="mt-2 text-light-charcoal">
                Create an account with that same email and every past order shows up in your
                history automatically.
              </p>
            </div>
          )}

          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            {isLoggedIn ? (
              <Link href={`/orders/${placedOrder.id}`} className="btn btn-secondary btn-large">
                View Order
              </Link>
            ) : (
              <Link href="/order-lookup" className="btn btn-secondary btn-large">
                Track Order
              </Link>
            )}
            <Link href="/collection" className="btn btn-outline-black btn-large">
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ========== EMPTY CART ==========
  if (mounted && snap.isEmpty && !snap.loading && !snap.refreshing) {
    return (
      <div className="page mx-auto max-w-5xl pb-12">
        <div className="rounded-[var(--radius)] bg-white py-20 text-center">
          <p className="mb-6 font-serif text-2xl">Your cart is empty</p>
          <Link href="/collection" className="btn btn-secondary btn-large mx-auto w-fit">
            Shop Now
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page mx-auto max-w-5xl pb-12">
      <div className="mb-6">
        <p className="mb-2 font-mono text-xs uppercase tracking-widest text-light-charcoal">
          Last step
        </p>
        <h1 className="font-serif text-2xl md:text-3xl">Checkout</h1>
      </div>

      {!mounted || snap.loading || snap.refreshing ? (
        <LoadingSpinner />
      ) : !showForm ? (
        /* ========== SIGN-IN NUDGE (OPTIONAL) ========== */
        <div className="mx-auto max-w-lg">
          <div className="rounded-[var(--radius)] bg-white p-8 text-center">
            <h2 className="mb-2 font-serif text-xl">How would you like to continue?</h2>
            <p className="mb-6 text-sm text-light-charcoal">
              Sign in to save your order history and prefill your address — or check out right now
              without an account.
            </p>

            <div className="grid gap-3">
              <Link
                href="/login?redirect=/checkout"
                className="btn btn-secondary btn-large w-full"
              >
                Sign In to Save History
              </Link>
              <button
                type="button"
                className="btn btn-outline-black btn-large w-full"
                onClick={() => setGuestConfirmed(true)}
              >
                Continue as Guest
              </button>
            </div>

            <p className="mt-5 text-xs text-light-charcoal">
              Guest orders can still be tracked with your order number and email.
            </p>
          </div>
        </div>
      ) : (
        /* ========== CHECKOUT FORM ========== */
        <form noValidate className="grid grid-cols-1 gap-2.5 lg:grid-cols-3" onSubmit={submitOrder}>
          <div className="grid content-start gap-2.5 lg:col-span-2">
            {error && <div className="rounded-xl bg-red/10 p-4 text-sm text-red">{error}</div>}

            {/* Contact (guest only) */}
            {!isLoggedIn && (
              <section className="rounded-[var(--radius)] bg-white p-6">
                <h2 className="mb-5 font-mono text-xs uppercase tracking-widest">Contact</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="contact-name"
                      className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
                    >
                      Full name <span className="text-red">*</span>
                    </label>
                    <input
                      id="contact-name"
                      name="contact.name"
                      type="text"
                      maxLength={100}
                      className={fieldClass("contact.name")}
                      value={contact.name}
                      onChange={(e) => handleContactChange("name", e.target.value)}
                      onBlur={() => handleBlur("contact.name", contact.name)}
                    />
                    <FieldError error={isFieldInvalid("contact.name") ? errors["contact.name"] : undefined} />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-email"
                      className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
                    >
                      Email <span className="text-red">*</span>
                    </label>
                    <input
                      id="contact-email"
                      name="contact.email"
                      type="email"
                      className={fieldClass("contact.email")}
                      placeholder="Used to look your order up later"
                      value={contact.email}
                      onChange={(e) => handleContactChange("email", e.target.value)}
                      onBlur={() => handleBlur("contact.email", contact.email)}
                    />
                    <FieldError error={isFieldInvalid("contact.email") ? errors["contact.email"] : undefined} />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-phone"
                      className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
                    >
                      Phone <span className="text-red">*</span>
                    </label>
                    <input
                      id="contact-phone"
                      name="contact.phone"
                      type="tel"
                      maxLength={20}
                      className={fieldClass("contact.phone")}
                      value={contact.phone}
                      onChange={(e) => handleContactChange("phone", e.target.value)}
                      onBlur={() => handleBlur("contact.phone", contact.phone)}
                    />
                    <FieldError error={isFieldInvalid("contact.phone") ? errors["contact.phone"] : undefined} />
                  </div>
                </div>
              </section>
            )}

            {/* Shipping address */}
            <section className="rounded-[var(--radius)] bg-white p-6">
              <h2 className="mb-5 font-mono text-xs uppercase tracking-widest">
                Shipping address
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="address-name"
                    className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
                  >
                    Recipient <span className="text-red">*</span>
                  </label>
                  <input
                    id="address-name"
                    name="address.name"
                    type="text"
                    maxLength={100}
                    className={fieldClass("address.name")}
                    value={address.name || ""}
                    onChange={(e) => handleAddressChange("name", e.target.value)}
                    onBlur={() => handleBlur("address.name", address.name || "")}
                  />
                  <FieldError error={isFieldInvalid("address.name") ? errors["address.name"] : undefined} />
                </div>
                <div>
                  <label
                    htmlFor="address-phone"
                    className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
                  >
                    Phone <span className="text-red">*</span>
                  </label>
                  <input
                    id="address-phone"
                    name="address.phone"
                    type="tel"
                    maxLength={20}
                    className={fieldClass("address.phone")}
                    value={address.phone || ""}
                    onChange={(e) => handleAddressChange("phone", e.target.value)}
                    onBlur={() => handleBlur("address.phone", address.phone || "")}
                  />
                  <FieldError error={isFieldInvalid("address.phone") ? errors["address.phone"] : undefined} />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="address-street"
                    className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
                  >
                    Street address <span className="text-red">*</span>
                  </label>
                  <input
                    id="address-street"
                    name="address.street"
                    type="text"
                    maxLength={200}
                    className={fieldClass("address.street")}
                    placeholder="Number and street"
                    value={address.street || ""}
                    onChange={(e) => handleAddressChange("street", e.target.value)}
                    onBlur={() => handleBlur("address.street", address.street || "")}
                  />
                  <FieldError error={isFieldInvalid("address.street") ? errors["address.street"] : undefined} />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="address-ward"
                    className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
                  >
                    Apartment, suite, etc.
                  </label>
                  <input
                    id="address-ward"
                    name="address.ward"
                    type="text"
                    maxLength={100}
                    className={fieldClass("address.ward")}
                    value={address.ward || ""}
                    onChange={(e) => handleAddressChange("ward", e.target.value)}
                    onBlur={() => handleBlur("address.ward", address.ward || "")}
                  />
                  <FieldError error={isFieldInvalid("address.ward") ? errors["address.ward"] : undefined} />
                </div>
                <div>
                  <label
                    htmlFor="address-city"
                    className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
                  >
                    City <span className="text-red">*</span>
                  </label>
                  <input
                    id="address-city"
                    name="address.city"
                    type="text"
                    maxLength={100}
                    className={fieldClass("address.city")}
                    value={address.city || ""}
                    onChange={(e) => handleAddressChange("city", e.target.value)}
                    onBlur={() => handleBlur("address.city", address.city || "")}
                  />
                  <FieldError error={isFieldInvalid("address.city") ? errors["address.city"] : undefined} />
                </div>
                <div>
                  <label
                    htmlFor="address-district"
                    className="mb-1.5 block text-xs tracking-wide text-light-charcoal"
                  >
                    State / Province
                  </label>
                  <input
                    id="address-district"
                    name="address.district"
                    type="text"
                    maxLength={100}
                    className={fieldClass("address.district")}
                    value={address.district || ""}
                    onChange={(e) => handleAddressChange("district", e.target.value)}
                    onBlur={() => handleBlur("address.district", address.district || "")}
                  />
                  <FieldError error={isFieldInvalid("address.district") ? errors["address.district"] : undefined} />
                </div>
              </div>
            </section>

            {/* Payment */}
            <section className="rounded-[var(--radius)] bg-white p-6">
              <h2 className="mb-5 font-mono text-xs uppercase tracking-widest">Payment method</h2>
              <div className="grid gap-3">
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors ${
                    paymentMethod === "cod" ? "border-black" : "border-stroke"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="cod"
                    checked={paymentMethod === "cod"}
                    onChange={() => setPaymentMethod("cod")}
                    className="checkbox size-4 rounded-full"
                  />
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider">
                      Cash on delivery
                    </p>
                    <p className="text-xs text-light-charcoal">
                      Pay the courier when your order arrives
                    </p>
                  </div>
                </label>
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors ${
                    paymentMethod === "bank_transfer" ? "border-black" : "border-stroke"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="bank_transfer"
                    checked={paymentMethod === "bank_transfer"}
                    onChange={() => setPaymentMethod("bank_transfer")}
                    className="checkbox size-4 rounded-full"
                  />
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider">Bank transfer</p>
                    <p className="text-xs text-light-charcoal">
                      Transfer details are emailed after you order
                    </p>
                  </div>
                </label>
              </div>
            </section>

            {/* Note */}
            <section className="rounded-[var(--radius)] bg-white p-6">
              <label
                htmlFor="order-note"
                className="mb-1.5 block font-mono text-xs uppercase tracking-widest"
              >
                Order note (optional)
              </label>
              <textarea
                id="order-note"
                name="note"
                rows={3}
                maxLength={500}
                className={`field mt-3 resize-none ${isFieldInvalid("note") ? "!border-red focus:!border-red focus:!ring-1 focus:!ring-red" : ""}`}
                placeholder="Delivery instructions, call before arriving…"
                value={note}
                onChange={(e) => handleNoteChange(e.target.value)}
                onBlur={() => handleBlur("note", note)}
              />
              <FieldError error={isFieldInvalid("note") ? errors.note : undefined} />
            </section>
          </div>

          {/* SUMMARY */}
          <div className="lg:col-span-1">
            <div className="rounded-[var(--radius)] bg-white p-6 lg:sticky lg:top-[calc(var(--header-height)+var(--header-inset)+0.75rem)]">
              <h2 className="mb-4 font-mono text-xs uppercase tracking-widest">
                Order ({snap.itemCount})
              </h2>

              <div className="mb-4 grid max-h-64 gap-3 overflow-y-auto">
                {snap.lines.map((line) => (
                  <div key={line.key} className="flex gap-3">
                    <div className="size-12 flex-shrink-0 overflow-hidden rounded-lg bg-natural-white-25">
                      {line.image && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={line.image}
                          alt={line.title}
                          className="size-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 text-xs">
                      <p className="truncate font-medium uppercase tracking-wider">{line.title}</p>
                      <p className="text-light-charcoal">
                        Size {line.size} × {line.quantity}
                      </p>
                    </div>
                    <span className="text-xs font-medium">{formatPrice(line.lineTotal)}</span>
                  </div>
                ))}
              </div>

              <div className="grid gap-2 border-t border-stroke pt-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-light-charcoal">Subtotal</span>
                  <span>{formatPrice(snap.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-light-charcoal">Shipping</span>
                  <span>{snap.shippingFee === 0 ? "Free" : formatPrice(snap.shippingFee)}</span>
                </div>
                {snap.discount > 0 && (
                  <div className="flex justify-between text-green">
                    <span>Discount ({snap.appliedCoupon?.code})</span>
                    <span>−{formatPrice(snap.discount)}</span>
                  </div>
                )}
                <div className="mt-3 flex justify-between border-t border-stroke pt-3 text-sm font-medium uppercase tracking-wider">
                  <span>Total</span>
                  <span>{formatPrice(snap.total)}</span>
                </div>
              </div>

              {snap.hasUnavailableItems && (
                <div className="mt-4 rounded-xl bg-red/10 p-3 text-xs text-red">
                  Some items in your cart are no longer available. Please review your cart before placing your order.
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || snap.isEmpty || snap.hasUnavailableItems}
                className="btn btn-secondary btn-large mt-5 w-full"
              >
                {submitting ? "Placing order…" : "Place Order"}
              </button>

              <Link
                href="/cart"
                className="mt-4 block text-center text-xs tracking-wide text-light-charcoal underline hover:text-black"
              >
                ← Back to cart
              </Link>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
