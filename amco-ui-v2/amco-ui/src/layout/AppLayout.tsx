import { NavLink, useNavigate } from "react-router-dom";
import { useEffect, useState, type PropsWithChildren, type ReactNode } from "react";
import { useAuth } from "../context/AuthContext";
import type { Role } from "../workflow/types";
import logoUrl from "../assets/amco-white.png";
import clsx from "clsx";
import { NotificationBell } from "../components/NotificationBell";

const SvgIcon = ({ d }: { d: string }) => (
  <svg
    viewBox="0 0 24 24"
    className="h-4 w-4"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);

const NAV_ICONS: Record<string, ReactNode> = {
  Dashboard: <SvgIcon d="M4 12h6V4H4v8zm10 8h6V10h-6v10zm0-14h6V4h-6v2zm-10 6h6v8H4v-8z" />,
  "All PRs": (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M6 5h12M6 12h12M6 19h12" strokeLinecap="round" />
      <circle cx="4" cy="5" r=".9" fill="currentColor" />
      <circle cx="4" cy="12" r=".9" fill="currentColor" />
      <circle cx="4" cy="19" r=".9" fill="currentColor" />
    </svg>
  ),
  Items: <SvgIcon d="M4 7l8-4 8 4-8 4-8-4zm0 6l8 4 8-4" />,
  Vendors: (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="8" cy="7" r="3" />
      <circle cx="16" cy="7" r="3" />
      <path d="M2 21c0-3.314 2.686-6 6-6" />
      <path d="M22 21c0-3.314-2.686-6-6-6" />
    </svg>
  ),
  Reports: <SvgIcon d="M4 19V5h4v14H4zm6 0v-9h4v9h-4zm6 0V9h4v10h-4z" />,
  "Stock Monitoring & Control": (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
      <polyline points="4 17 9 11 13 15 20 7" />
      <polyline points="4 7 4 17 20 17" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  "Field Procurement Workspace": (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M5 5h14v14H5z" />
      <path d="M9 9h6v6H9z" />
    </svg>
  ),
};

const getNavIcon = (label: string) => NAV_ICONS[label] ?? (
  <span className="font-semibold">{label.charAt(0).toUpperCase()}</span>
);

type Item = { to: string; label: string };

type AppLayoutProps = {
  sectionTitle: string;
  items: Item[];
  topbarRight?: ReactNode;
};

const MOBILE_MENU_ID = "app-mobile-menu";

export default function AppLayout({ sectionTitle, items, children }: PropsWithChildren<AppLayoutProps>) {
  const { logout, user } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("app.sidebar.collapsed") === "1";
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("app.sidebar.collapsed", collapsed ? "1" : "0");
  }, [collapsed]);

  const role = user?.role ?? null;

  const MENU_OVERRIDES: Record<string, Partial<Record<Role, string[]>>> = {
    Procurement: {
      ProcurementOfficer: [
        "Dashboard",
        "All PRs",
      
        "Items",
        "Vendors",
        "Site & Reorder Requests",
        "Office Purchase Requests",
        "Proforma",
        "Reports",
        "Daily Activity Log",
        "Purchase Request",
        "Field Procurement Workspace",
        "Field Procurement Item Tracker",
        "Stock Monitoring & Control",
      ],
      LogisticsOfficer: ["Dashboard", "All PRs", "Vendors", "Purchase Request", "Stock Monitoring & Control"],
      LogisticsManager: ["Dashboard", "All PRs", "Vendors", "Purchase Request", "Stock Monitoring & Control"],
      OfficeManager: ["Dashboard", "All PRs", "Office Requests", "Stock Monitoring & Control", "Reports"],
      PlantManager: ["Dashboard", "All PRs", "Stock Monitoring & Control"],
      FieldProcurement: ["Field Procurement Workspace", "Field Procurement Item Tracker"],
      DeputyCEO: ["All PRs", "Reports", "Stock Monitoring & Control"],
      CEO: ["All PRs", "Reports", "Stock Monitoring & Control"],
    },
    Finance: {
      FinanceBudget: [
        "Dashboard",
        "PR Budget Approvals",
        "All Purchase Requests",
        "Budget Allocation & Reallocation",
        "Stock Requests (View)",
        "Stock Received (View)",
        "Stock Returned (View)",
        "Stock Monitoring & Control (View)",
        "Reports",
      ],
      FinancePayment: [
        "Dashboard",
        "All Purchase Requests",
        "Accounts Payable",
        "Procurement",
        "Stock Requests (View)",
        "Stock Received (View)",
        "Stock Returned (View)",
        "Stock Monitoring & Control (View)",
      ],
      DeputyCEO: [
        "Dashboard",
        "Budget Allocation & Reallocation",
        "All Purchase Requests",
        "PR Budget Approvals",
        "Reports",
      ],
      CEO: [
        "Dashboard",
        "Budget Allocation & Reallocation",
        "All Purchase Requests",
        "PR Budget Approvals",
        "Reports",
      ],
    },
    Inventory: {
      InventoryManager: [
        "Dashboard",
        "Items",
        "Purchase Request",
        "Request Material",
        "Stock Requests",
        "Stock Received",
        "Stock Returned",
        "Stock Monitoring & Control",
        "Fixed Asset",
        "Reports",
      ],
      StoreKeeper: ["Stock Requests", "Stock Received", "Stock Returned", "Stock Monitoring & Control"],
      LogisticsOfficer: [
        "Dashboard",
        "Items",
        "Vendors",
        "Purchase Request",
        "Request Material",
        "Stock Requests",
        "Stock Received",
        "Stock Returned",
        "Stock Monitoring & Control",
        "Fixed Asset",
        "Reports",
      ],
      LogisticsManager: [
        "Dashboard",
        "Items",
        "Vendors",
        "Purchase Request",
        "Request Material",
        "Stock Requests",
        "Stock Received",
        "Stock Returned",
        "Stock Monitoring & Control",
        "Fixed Asset",
        "Reports",
      ],
      PlantManager: [
        "Dashboard",
        "Items",
        "Purchase Request",
        "Request Material",
        "Stock Requests",
        "Stock Received",
        "Stock Returned",
        "Stock Monitoring & Control",
        "Fixed Asset",
        "Reports",
      ],
      FinanceBudget: ["Stock Requests", "Stock Received", "Stock Monitoring & Control"],
      FinancePayment: ["Stock Requests", "Stock Received", "Stock Monitoring & Control"],
      DeputyCEO: ["Stock Requests", "Stock Received", "Stock Monitoring & Control"],
      CEO: ["Stock Requests", "Stock Received", "Stock Monitoring & Control"],
      Operations: ["Request Material"],
    },
  };

  const overrideLabels = MENU_OVERRIDES[sectionTitle]?.[role as Role];
  const filteredItems = overrideLabels
    ? items.filter((it) => overrideLabels.includes(it.label))
    : role === "Operations"
    ? items.filter((it) => ["Material Requests", "Request Material", "Dashboard"].includes(it.label))
    : items;

  const initials = (() => {
    if (!user?.name) return user?.email?.slice(0, 2)?.toUpperCase() ?? "";
    const parts = user.name.trim().split(/\s+/);
    return parts
      .map((part) => part.charAt(0).toUpperCase())
      .slice(0, 2)
      .join("");
  })();

  const displayName = user?.name ?? user?.email ?? "";

  const handleLogout = () => {
    logout();
    nav("/");
  };

  const NavItems = ({
    onItemClick,
    variant,
    collapsed: navCollapsed = false,
  }: {
    onItemClick?: () => void;
    variant: "dark" | "light";
    collapsed?: boolean;
  }) => (
    <nav
      className={clsx(
        "mt-4 flex flex-1 flex-col space-y-1 overflow-y-auto pr-1 text-sm",
        navCollapsed && "items-center space-y-2 pr-0",
      )}
    >
      {filteredItems.map((it) => (
        <NavLink
          key={it.to}
          to={it.to}
          end={it.to.split("/").filter(Boolean).length <= 1}
          onClick={() => {
            onItemClick?.();
          }}
          aria-label={navCollapsed ? it.label : undefined}
          className={({ isActive }) => {
            const base =
              "rounded-lg px-3 py-2 transition font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";
            if (variant === "dark") {
              return [
                base,
                isActive
                  ? "bg-cyan-600 text-white shadow-sm"
                  : "text-white/85 hover:bg-white/20 hover:text-[#0f2f48]",
              ].join(" ");
            }
            return [
              base,
              isActive
                ? "bg-cyan-500 text-white"
                : "text-slate-700 hover:bg-slate-100 hover:text-slate-900",
            ].join(" ");
          }}
        >
          <span
            className={clsx("flex items-center gap-3", navCollapsed && "justify-center")}
            aria-hidden={navCollapsed ? true : undefined}
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 text-xs">
              {getNavIcon(it.label)}
            </span>
            {!navCollapsed && <span>{it.label}</span>}
          </span>
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen w-full bg-slate-100 md:bg-slate-100">
      <div className="flex min-h-screen flex-col overflow-hidden bg-white md:flex-row">
        {/* Mobile top bar */}
        <div className="md:hidden border-b border-slate-200 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <button
              onClick={() => setOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm"
              aria-controls={MOBILE_MENU_ID}
              aria-expanded={open}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
              Menu
            </button>
            <div className="flex items-center gap-3">
              <NotificationBell />
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-sm font-semibold text-white">
                  {initials}
                </div>
                <div className="leading-tight">
                  <div className="text-sm font-semibold text-slate-800">{displayName}</div>
                  {role && <div className="text-[11px] uppercase tracking-wide text-slate-500">{role}</div>}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop sidebar */}
        <aside
          className={clsx(
            "hidden flex-shrink-0 flex-col gap-4 border-r border-slate-200 bg-[#0f2f48] px-4 py-5 text-white transition-all md:flex",
            collapsed ? "w-[90px] px-3" : "w-[270px]",
          )}
        >
          <div
            className={clsx(
              "flex w-full",
              collapsed ? "flex-col items-center gap-4" : "flex-col gap-3",
            )}
          >
            <img
              src={logoUrl}
              alt="AMCO"
              className={clsx("mx-auto h-16 w-auto transition-all", collapsed && "h-10")}
            />
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              className="mx-auto flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-white hover:bg-white/20"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {collapsed ? (
                  <>
                    <polyline points="9 18 15 12 9 6" />
                    <polyline points="5 18 11 12 5 6" opacity="0.4" />
                  </>
                ) : (
                  <>
                    <polyline points="15 18 9 12 15 6" />
                    <polyline points="19 18 13 12 19 6" opacity="0.4" />
                  </>
                )}
              </svg>
              <span className="sr-only">{collapsed ? "Expand" : "Collapse"}</span>
            </button>
          </div>
          {!collapsed && (
            <div>
              <div className="text-xs uppercase tracking-wider text-white/70 ">{sectionTitle}</div>
              <div className="mt-3 flex items-center gap-3 rounded-xl bg-white/10 px-3 py-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-sm font-semibold text-[#0f2f48]">
                  {initials}
                </div>
                <div className="leading-tight">
                  <div className="font-semibold text-white">{displayName}</div>
                  {role && <div className="text-[11px] uppercase tracking-wide text-white/70">{role}</div>}
                </div>
              </div>
            </div>
          )}

          <NavItems variant="dark" collapsed={collapsed} />

          <button
            onClick={handleLogout}
            className={clsx(
              "flex items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-sm font-medium text-cyan-800 hover:bg-white/20 hover:text-cyan-800",
              collapsed && "text-xs",
            )}
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-cyan-800"
            >
              <path d="M5 12h14" />
              <path d="M12 5l7 7-7 7" />
              <path d="M5 5v14" opacity="0.4" />
            </svg>
            {!collapsed && <span>Logout</span>}
          </button>
        </aside>

        {/* Main content */}
        <main className="flex-1 overflow-y-auto bg-slate-50">
          <div className="min-h-full w-full overflow-x-auto px-3 py-4 sm:px-4 sm:py-6 lg:px-5 xl:px-6 2xl:px-6">
            <div className="mb-4 hidden justify-end md:flex">
              <NotificationBell />
            </div>
            {children}
          </div>
        </main>
      </div>

      {/* Mobile drawer */}
      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setOpen(false)} />
          <aside
            id={MOBILE_MENU_ID}
            className="fixed inset-y-0 left-0 z-50 w-72 max-w-[82vw] translate-x-0 transform bg-white shadow-xl transition md:hidden"
          >
            <div className="flex items-center justify-between border-b px-4 py-3">
              <div className="flex items-center gap-2">
                <img src={logoUrl} alt="AMCO" className="h-7" />
                <span className="font-semibold text-[#357482]">Menu</span>
              </div>
              <button
                aria-label="Close menu"
                onClick={() => setOpen(false)}
                className="rounded p-2 hover:bg-slate-100"
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div className="flex h-full flex-col">
              <div className="border-b px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-sm font-semibold text-white">
                    {initials}
                  </div>
                  <div className="leading-tight">
                    <div className="font-semibold text-slate-900">{displayName}</div>
                    {role && <div className="text-xs uppercase tracking-wide text-slate-500">{role}</div>}
                  </div>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto px-3">
                <NavItems variant="light" onItemClick={() => setOpen(false)} />
              </div>
              <div className="border-t px-4 py-3">
                <button
                  onClick={() => {
                    setOpen(false);
                    handleLogout();
                  }}
                  className="w-full rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-600"
                >
                  Logout
                </button>
              </div>
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
