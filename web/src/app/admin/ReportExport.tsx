"use client";

import { useRef, useState } from "react";
import api from "@/lib/api";
import { toast } from "@/stores/useToastStore";

type Report = "revenue" | "products" | "categories" | "orders";
const titles = { revenue: "Revenue", products: "Products", categories: "Categories", orders: "Orders" };

export async function download(path: string, params: Record<string, string>, fallback: string) {
  const { data, headers } = await api.get<Blob>("/admin/" + path, { params, responseType: "blob" });
  if (!data.size || !data.type.includes(path.endsWith(".pdf") ? "pdf" : "spreadsheetml")) {
    throw new Error("Unexpected file type");
  }
  const href = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = href;
  a.download = headers["content-disposition"]?.match(/filename="([^"]+)"/)?.[1] || fallback;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}

export function InvoiceButton({ id, number }: { id: number; number: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" disabled={busy} aria-label={`Invoice PDF for ${number}`}
      className="block mt-1 text-xs font-normal underline text-light-charcoal hover:text-black"
      onClick={async () => {
        setBusy(true);
        try {
          await download(`orders/${id}/invoice.pdf`, {}, `FreshShoe-${number}.pdf`);
        } catch {
          toast.error("Could not download this invoice. Please try again.");
        } finally {
          setBusy(false);
        }
      }}>
      {busy ? "Preparing…" : "Invoice PDF"}
    </button>
  );
}

export default function ReportExport({ report, search = "", status = "all" }: {
  report: Report; search?: string; status?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  const dates = report === "orders" || report === "revenue";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const kind = String(fields.get("kind") || report);
    const format = String(fields.get("format") || "xlsx");
    const params: Record<string, string> = {};
    if (dates && from) params.from = from;
    if (dates && to) params.to = to;
    if (report === "orders") params.status = String(fields.get("status"));
    if (report === "revenue") params.group = String(fields.get("group"));
    if (fields.get("filtered")) params.q = search;
    setBusy(true);
    setError("");
    try {
      await download(`reports/${kind}.${format}`, params, `FreshShoe-${kind}.${format}`);
      dialog.current?.close();
    } catch {
      setError("Could not export the report. Check the filters and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-outline-black btn-sm whitespace-nowrap"
        onClick={() => { setError(""); dialog.current?.showModal(); }}>
        ↓ Export{report === "revenue" ? " Revenue" : ""}
      </button>
      <dialog ref={dialog} aria-label={`Export ${titles[report]}`}
        onCancel={e => { if (busy) e.preventDefault(); }}
        className="m-auto w-[94vw] max-w-md max-h-[90dvh] rounded-[var(--radius)] backdrop:bg-black/45">
        <form onSubmit={submit} className="grid gap-4 p-6 text-xs text-black bg-white">
          <h2 className="font-serif text-2xl">Export {titles[report]}</h2>
          {report === "products" && (
            <>
              <label>Report
                <select className="field mt-1" name="kind">
                  <option value="products">Products &amp; pricing</option>
                  <option value="inventory">Inventory by size</option>
                </select>
              </label>
              {search && <label className="flex gap-2 items-center break-all">
                <input type="checkbox" name="filtered" defaultChecked />
                Only titles containing “{search}”
              </label>}
              <p>Includes active and paused products across all pages.</p>
            </>
          )}
          {report === "categories" && <p>All categories with their active product counts.</p>}
          {report === "orders" && (
            <label>Status
              <select name="status" className="field mt-1 capitalize" defaultValue={status}>
                {["all", "pending", "confirmed", "shipping", "delivered", "cancelled"].map(s =>
                  <option key={s} value={s}>{s === "all" ? "All statuses" : s}</option>)}
              </select>
            </label>
          )}
          {dates && (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <label>From<input className="field mt-1" type="date" max={to || undefined}
                  value={from} onChange={e => setFrom(e.target.value)} /></label>
                <label>To<input className="field mt-1" type="date" min={from || undefined}
                  value={to} onChange={e => setTo(e.target.value)} /></label>
              </div>
              <p className="text-light-charcoal">Order date in Vietnam (UTC+7), inclusive. Leave blank for all dates.
                {report === "revenue" && " Cancelled orders are excluded."}</p>
            </>
          )}
          {report === "revenue" && (
            <div className="grid grid-cols-2 gap-3">
              <label>Group by
                <select className="field mt-1" name="group" defaultValue="month">
                  <option value="day">Day</option><option value="month">Month</option><option value="year">Year</option>
                </select>
              </label>
              <label>Format
                <select className="field mt-1" name="format">
                  <option value="xlsx">Excel</option><option value="pdf">PDF</option>
                </select>
              </label>
            </div>
          )}
          {error && <p role="alert" className="text-red">{error}</p>}
          <div className="flex justify-end gap-3 border-t border-stroke pt-4">
            <button className="btn btn-outline-black btn-sm" type="button" disabled={busy}
              onClick={() => dialog.current?.close()}>Cancel</button>
            <button className="btn btn-secondary btn-sm" disabled={busy}>
              {busy ? "Preparing…" : report === "revenue" ? "Download" : "Download Excel"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
