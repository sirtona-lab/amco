import { motion } from "framer-motion";
import { ChevronRight, Banknote, CircleDot } from "lucide-react";
import clsx from "clsx";
import { type ReactNode } from "react";

export function StatPill({ color, children }: { color: "teal"|"amber"|"emerald"|"indigo"|"gray"; children: ReactNode }) {
  const map = {
    teal:    "bg-teal-50 text-teal-700 ring-1 ring-teal-200",
    amber:   "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
    emerald: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    indigo:  "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200",
    gray:    "bg-gray-100 text-gray-700 ring-1 ring-gray-200",
  } as const;
  return <span className={clsx("inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium", map[color])}>{children}</span>;
}

export function StatusDots({
  steps,
  activeIndex
}: { steps: string[]; activeIndex: number }) {
  return (
    <div className="flex items-center gap-2">
      {steps.map((s, i) => (
        <div key={s} className="flex items-center gap-1">
          <CircleDot
            size={12}
            className={clsx(
              i <= activeIndex ? "text-[#357482]" : "text-gray-300"
            )}
          />
          <span className={clsx("text-[11px]",
            i <= activeIndex ? "text-gray-800" : "text-gray-400"
          )}>
            {s}
          </span>
          {i < steps.length - 1 && <span className="mx-1 h-0.5 w-4 bg-gray-200" />}
        </div>
      ))}
    </div>
  );
}

export function PrettyCard({
  onClick,
  title,
  subtitle,
  amount,
  right,
  footer,
  badges,
}: {
  onClick?: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  amount?: ReactNode;
  right?: ReactNode;
  footer?: ReactNode;      // e.g., <StatusDots/>
  badges?: ReactNode;      // e.g., <StatPill/>
}) {
  return (
    <motion.button
      onClick={onClick}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.99 }}
      className="w-full text-left rounded-2xl border bg-white/90 backdrop-blur-sm hover:shadow-lg transition p-4 ring-1 ring-gray-100"
    >
      <div className="flex items-start gap-3">
        <div className="h-9 w-9 rounded-xl bg-[#357482]/10 grid place-items-center">
          <Banknote className="text-[#357482]" size={18} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-semibold text-gray-900 truncate">{title}</div>
              {subtitle && <div className="text-xs text-gray-500 truncate">{subtitle}</div>}
            </div>
            {amount && <div className="text-right font-semibold text-gray-900">{amount}</div>}
          </div>
          {badges && <div className="mt-2 flex flex-wrap gap-1">{badges}</div>}
          {footer && <div className="mt-3">{footer}</div>}
        </div>
        <ChevronRight className="text-gray-300 shrink-0" />
      </div>
      {right && <div className="mt-3">{right}</div>}
    </motion.button>
  );
}

export function CardGrid({
  children
}: { children: ReactNode }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {children}
    </div>
  );
}
