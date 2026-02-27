import React, { createContext, useContext, useMemo, useState } from "react";
import type { Role } from "../workflow/types";

type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  site?: string;
};

type AuthCtx = {
  user: User | null;
  role: Role | null;
  login: (email: string, password: string) => boolean;
  logout: () => void;
  hasRole: (...roles: Role[]) => boolean;
};



const AuthContext = createContext<AuthCtx | undefined>(undefined);

const LS_KEY = "amco.auth.user";

function generateId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Demo users (swap with API when backend is ready) */
const DEMO_USERS: Record<string, { name: string; role: Role; password: string; site?: string }> = {
  "site.eng@amco.com": { name: "Site Engineer", role: "Operations", password: "amco", site: "Project A" },
  "workshop@amco.com": { name: "Workshop Supervisor", role: "Operations", password: "amco", site: "Workshop" },
  "store@amco.com": { name: "Store Keeper", role: "StoreKeeper", password: "amco", site: "Central Store" },
  "logistics@amco.com": { name: "Logistics Manager", role: "LogisticsManager", password: "amco" },
  "plant@amco.com": { name: "Plant Manager", role: "PlantManager", password: "amco" },
  "proc@amco.com": { name: "Procurement Officer", role: "ProcurementOfficer", password: "amco" },
  "office@amco.com": { name: "Office Manager", role: "OfficeManager", password: "amco" },
  "dceo@amco.com": { name: "Deputy CEO Service", role: "DeputyCEO", password: "amco" },
  "ceo@amco.com": { name: "CEO", role: "CEO", password: "amco" },
  "fin.officer@amco.com": { name: "Finance Officer", role: "FinanceBudget", password: "amco" },
  "fin.manager@amco.com": { name: "Finance & Admin Manager", role: "FinancePayment", password: "amco" },
  "field.proc@amco.com": { name: "Field Procurement Officer", role: "FieldProcurement", password: "amco" },
  "qa@amco.com": { name: "Logistics Manager", role: "LogisticsManager", password: "amco" },
  "inventory@amco.com": { name: "Inventory Manager", role: "InventoryManager", password: "amco" },
};

function loadUser(): User | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => loadUser());

  const value = useMemo<AuthCtx>(() => {
    const login = (email: string, password: string) => {
      const rec = DEMO_USERS[email.toLowerCase()];
      if (!rec || rec.password !== password) return false;
      const u: User = {
        id: generateId(),
        name: rec.name,
        email: email.toLowerCase(),
        role: rec.role,
        site: rec.site,
      };
      setUser(u);
      localStorage.setItem(LS_KEY, JSON.stringify(u));
      return true;
    };

    const logout = () => {
      setUser(null);
      localStorage.removeItem(LS_KEY);
    };

    const hasRole = (...roles: Role[]) => !!user && roles.includes(user.role);

    return { user, role: user?.role ?? null, login, logout, hasRole };
  }, [user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
