import AppLayout from "../../layout/AppLayout";
import { Outlet } from "react-router-dom";

const MENU: { to: string; label: string }[] = [
  { to: "/logistics", label: "Dashboard" },
  { to: "/logistics/items", label: "Items" },
  { to: "/logistics/vendors", label: "Vendors" },
  { to: "/logistics/purchase-request", label: "Purchase Request" },
  { to: "/logistics/request-material", label: "Request Material" },
  { to: "/logistics/stock-requests", label: "Stock Requests" },
  { to: "/logistics/stock-received", label: "Stock Received" },
  { to: "/logistics/stock-returned", label: "Stock Returned" },
  { to: "/logistics/stock-monitoring", label: "Stock Monitoring & Control" },
  { to: "/logistics/all-movement", label: "All Movements" },
  { to: "/logistics/fixed-asset", label: "Fixed Asset" },
  { to: "/logistics/report", label: "Reports" },
];

export default function Logistics() {
  return (
    <AppLayout sectionTitle="Logistics" items={MENU}>
      <main className="flex-1 overflow-y-auto bg-gray-50">
        <Outlet />
      </main>
    </AppLayout>
  );
}
