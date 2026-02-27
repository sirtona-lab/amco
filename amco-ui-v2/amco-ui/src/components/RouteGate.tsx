import type { ReactNode } from "react";
import { useAuth } from "../context/AuthContext";
import type { Role } from "../workflow/types";

export default function RoleGate({ allow, children }: { allow: Role[]; children: ReactNode }) {
  const { role } = useAuth();
  if (!role || !allow.includes(role)) return null;
  return <>{children}</>;
}
