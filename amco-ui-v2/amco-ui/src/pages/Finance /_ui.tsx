import { useNavigate, Link } from "react-router-dom";
import { useState, useEffect } from "react";
import clsx from "clsx";


export const fmt = (n: number) => n.toLocaleString("en-ET");
export const today = () => new Date().toISOString().slice(0, 10);
export const nextDate = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toISOString().slice(0,10); };
export const Badge = ({ ok, label }: { ok: boolean; label: string }) => (
  <span className={clsx("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium",
    ok ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-600")}>{label}</span>
);
export function Modal({ title, onClose, children }:{ title:string; onClose:()=>void; children:React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="w-full max-w-4xl bg-white rounded-2xl shadow-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b">
            <div className="text-lg font-semibold">{title}</div>
            <button onClick={onClose} className="rounded-lg px-3 py-1.5 bg-gray-100 hover:bg-gray-200">Close</button>
          </div>
          <div className="max-h-[70vh] overflow-y-auto">{children}</div>
        </div>
      </div>
    </div>
  );
}


export function BackButton({ className = "" }: { className?: string }) {
  const nav = useNavigate();
  return (
    <button
      onClick={() => nav(-1)}
      className={clsx("px-3 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-sm", className)}
      aria-label="Go back"
    >
      ← Back
    </button>
  );
}

/** Debounced search input */
export function DebouncedSearch({
  value,
  onChange,
  placeholder = "Search...",
  delay = 250,
  setSearch,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  delay?: number;
  setSearch: (v: string) => void;
}) {
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);
  useEffect(() => { const t = setTimeout(() => onChange(local), delay); return () => clearTimeout(t); }, [local, delay, onChange,setSearch]);
  return (
    <input
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      placeholder={placeholder}
      className="rounded border px-3 py-2 text-sm w-full"
    />
  );
}

/** Page toolbar with Back + Search + All Transactions */
export function FinanceToolbar({
  title,
  search,
  setSearch,
  right,
}: {
  title: string;
  search: string;
  setSearch: (v: string) => void;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <BackButton />
      <h2 className="text-xl font-semibold ml-1">{title}</h2>

      <div className="ml-auto w-full sm:w-[320px]">
        <DebouncedSearch value={search} setSearch={setSearch} placeholder="Search..." onChange={setSearch}  />
      </div>

      <Link to="/finance/transactions" className="px-3 py-2 rounded-lg bg-[#357482] text-white text-sm">
        All Transactions
      </Link>

      {right}
    </div>
  );
}
