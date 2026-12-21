"use client";

import { useRef, useState } from "react";
import api, { getApiErrorMessage } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { toast } from "@/stores/useToastStore";
import { download } from "./ReportExport";

type Preview = { line: number; title?: string; error?: string; price?: number; stock?: number };

export default function ProductImport({ onImported }: { onImported: () => Promise<void> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<File>();
  const [rows, setRows] = useState<Preview[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const errors = rows.filter(row => row.error).length;

  async function processFile(input: File, confirm: boolean) {
    setError("");
    if (!input.name.toLowerCase().endsWith(".xlsx") || input.size > 2 * 1024 * 1024) {
      setError("Select an .xlsx file up to 2 MB.");
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post<{ created?: number; rows?: Preview[] }>(
        "/admin/products/import/" + (confirm ? "confirm" : "preview"), input,
        { headers: { "Content-Type": "application/octet-stream" } },
      );
      if (data.created) {
        dialog.current?.close();
        toast.success(`Added ${data.created} products.`);
        await onImported();
      } else {
        setRows(data.rows ?? []);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Import failed. Please check the file and try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-outline-black btn-sm" disabled={busy} onClick={() => {
        setFile(undefined);
        setRows([]);
        setError("");
        dialog.current?.showModal();
      }}>↑ Import</button>
      <dialog ref={dialog} aria-label="Import products" onCancel={e => { if (busy) e.preventDefault(); }}
        className="m-auto w-[94vw] max-w-2xl max-h-[90dvh] rounded-[var(--radius)] backdrop:bg-black/45">
        <div className="grid gap-4 p-6 text-xs bg-white">
          <h2 className="font-serif text-2xl">Import Products</h2>
          <p>Fill in the Products sheet. See Example for sizes, discounts and image links.
            Import up to 100 new products per file. Existing products won’t be changed.</p>
          <button type="button" className="justify-self-start underline font-semibold" disabled={busy}
            onClick={async () => {
              try {
                await download("products/import/template", {}, "FreshShoe-import.xlsx");
              } catch {
                setError("Could not download the template.");
              }
            }}>Download Excel template</button>
          <label className="grid gap-2 rounded-xl border border-dashed border-stroke p-4">
            Excel workbook (.xlsx, max 2 MB)
            <input type="file" accept=".xlsx" disabled={busy} className="max-w-full file:mr-3 file:cursor-pointer"
              onChange={e => {
                const selected = e.target.files?.[0];
                e.target.value = "";
                if (!selected) return;
                setFile(selected);
                setRows([]);
                void processFile(selected, false);
              }} />
            {file && <span className="break-all">{file.name}</span>}
          </label>
          {rows.length > 0 && (
            <>
              <p className={errors ? "text-red" : "text-green"} role="status">
                {errors ? `Fix ${errors} invalid rows and select the file again. Nothing was imported.`
                  : `${rows.length} ready to import. Products will be active immediately.`}
              </p>
              <div className="max-h-64 overflow-auto">
                <table className="w-full text-left">
                  <thead className="sticky top-0 bg-white"><tr>
                    <th>Row</th><th>Product</th><th>Price</th><th>Stock</th>
                  </tr></thead>
                  <tbody>{rows.map(row => (
                    <tr key={row.line} className="border-t border-stroke">
                      <td className="py-2 pr-3">{row.line}</td>
                      <td className="break-words pr-2">{row.title}
                        {row.error && <span className="block text-red">{row.error}</span>}</td>
                      <td className="pr-3">{row.price != null && formatPrice(row.price)}</td>
                      <td>{row.stock}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </>
          )}
          {error && <p role="alert" className="text-red">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-stroke pt-4">
            <button className="btn btn-outline-black btn-sm" disabled={busy}
              onClick={() => dialog.current?.close()}>Cancel</button>
            <button className="btn btn-secondary btn-sm" disabled={!file || !rows.length || !!errors || busy}
              onClick={() => file && processFile(file, true)}>
              {busy ? "Processing…" : "Confirm Import"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
