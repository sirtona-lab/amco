import { Outlet } from "react-router-dom";

import AppLayout from "../../layout/AppLayout";

const procurementMenu = [
  {
    title: "Procurement",
    items: [
      { to: "/procurement", label: "Dashboard" },
      { to: "/procurement/all-pr", label: "All PRs" },
      { to: "/procurement/upload", label: "Upload Data (Items & Vendors)" }, // P0
      { to: "/procurement/items", label: "Items" },
      { to: "/procurement/vendors", label: "Vendors" },
      { to: "/procurement/proforma", label: "Proforma" },
      { to: "/procurement/field-queue", label: "Field Procurement Workspace" },
      { to: "/procurement/field-items", label: "Field Procurement Item Tracker" },
      { to: "/procurement/stock-monitoring", label: "Stock Monitoring & Control" },
      { to: "/procurement/reports", label: "Reports" }, // P3
    ],
  },
];
  

export default function ProcurementLayout() {
  

  return (
    <AppLayout sectionTitle="Procurement" items={procurementMenu[0].items}>
    <div className="h-screen w-screen bg-gray-200 p-6">
         
      <div className="h-full w-full bg-white rounded-2xl shadow-lg overflow-hidden flex">
        

        {/* content */}
        <main className="flex-1 bg-gray-50 overflow-y-auto">
          <div className="flex items-center justify-between p-4 border-b bg-white">
            <input placeholder="Global search…" className="w-80 bg-gray-100 rounded-lg px-3 py-2 text-sm outline-none" />
            <div className="w-9 h-9 rounded-full bg-[#357482] text-white grid place-items-center text-sm">PO</div>
          </div>
          <div className="p-4 md:p-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
    </AppLayout>
  );
}
