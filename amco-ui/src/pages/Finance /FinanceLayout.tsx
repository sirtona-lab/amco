import { Outlet } from "react-router-dom";

import AppLayout from "../../layout/AppLayout";

const item = [
  { to: "/finance", label: "Dashboard" },
  { to: "/finance/budget", label: "Budget Allocation & Reallocation" },
  { to: "/finance/procurement", label: "Procurement" },
  { to: "/finance/all-pr", label: "All Purchase Requests" },
  { to: "/finance/pr-queue", label: "PR Budget Approvals" },
  { to: "/finance/stock-requests", label: "Stock Requests (View)" },
  { to: "/finance/stock-received", label: "Stock Received (View)" },
  { to: "/finance/stock-returned", label: "Stock Returned (View)" },
  { to: "/finance/stock-monitoring", label: "Stock Monitoring & Control (View)" },
  { to: "/finance/accounts-payable", label: "Accounts Payable" },
  { to: "/finance/operating-expenses", label: "Operating Expenses" },
  { to: "/finance/payroll", label: "Payroll Management" },
  { to: "/finance/accounts-receivable", label: "Accounts Receivable" },
  { to: "/finance/taxes", label: "Taxes & Government Fees" },
  { to: "/finance/reports", label: "Reports" },
];

export default function FinanceLayout() {


  return (
    <AppLayout sectionTitle="Finance" items={item}>
    

        {/* content area */}
        <main className="flex-1 bg-gray-50 overflow-y-auto overscroll-auto">
          {/* topbar */}
          <div className="flex items-center justify-between p-4 border-b bg-white">
            <input
              placeholder="Type here to search"
              className="w-80 bg-gray-100 rounded-lg px-3 py-2 text-sm outline-none"
            />
            <div className="flex items-center gap-3">
            
              <div className="w-9 h-9 rounded-full bg-[#357482] text-cyan-800 grid place-items-center text-sm">FM</div>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          <div className="p-4 md:p-6">
            <Outlet />
          </div>
          </div>
        </main>
      
    </AppLayout>
  );
}
