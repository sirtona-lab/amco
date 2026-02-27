
import { Routes, Route, Link } from "react-router-dom";

// Sidebar items
const menuItems = [
  { path: "/finance", label: "Dashboard" },
  { path: "/finance/budget", label: "Budget Allocation & Reallocation" },
  { path: "/finance/procurement", label: "Procurement Project/Reorder Procurement " },
  { path: "/finance/accounts-payable", label: "Accounts Payable" },
  { path: "/finance/operating-expenses", label: "Operating Expenses)" },
  { path: "/finance/payroll", label: "Payroll Management" },
  { path: "/finance/accounts-receivable", label: "Accounts Receivable)" },
  { path: "/finance/taxes", label: "Taxes & Government Fees" },
  { path: "/finance/reports", label: "Reports" },
];

// Sidebar component
const Sidebar = () => (
  <aside className="w-64 h-screen bg-[#357482] text-cyan-800 flex flex-col">
    <div className="p-6 text-2xl font-bold border-b border-teal-700">
      AMCO Finance
    </div>
    <nav className="flex-1 overflow-y-auto">
      <ul>
        {menuItems.map((item) => (
          <li key={item.path}>
            <Link
              to={item.path}
              className="block px-4 py-2 hover:bg-[#285c64] transition"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
    <div className="p-4 border-t border-teal-700">
      <button className="w-full bg-red-600 hover:bg-red-700 px-3 py-2 rounded">
        Logout
      </button>
    </div>
  </aside>
);

// Dashboard (Main Overview)
const FinanceDashboard = () => (
  <div className="p-6 space-y-6">
    <h1 className="text-3xl font-bold text-gray-800 mb-6">Finance Dashboard</h1>

    {/* Summary cards */}
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      <div className="bg-white shadow p-4 rounded">
        <h3 className="text-gray-500">Budget Allocation</h3>
        <p className="text-2xl font-bold">ETB 2,000,000</p>
      </div>
      <div className="bg-white shadow p-4 rounded">
        <h3 className="text-gray-500">Pending Payments</h3>
        <p className="text-2xl font-bold text-red-600">ETB 450,000</p>
      </div>
      <div className="bg-white shadow p-4 rounded">
        <h3 className="text-gray-500">Revenue Collected</h3>
        <p className="text-2xl font-bold text-green-600">ETB 1,200,000</p>
      </div>
    </div>

    {/* Analytics section */}
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="bg-white shadow p-4 rounded">
        <h3 className="font-semibold text-gray-700 mb-2">Accounts Payable</h3>
        <ul className="space-y-2">
          <li className="flex justify-between">
            <span>Vendors</span> <span className="text-red-600">ETB 300,000</span>
          </li>
          <li className="flex justify-between">
            <span>Subcontractors</span>{" "}
            <span className="text-red-600">ETB 100,000</span>
          </li>
          <li className="flex justify-between">
            <span>Utilities</span> <span className="text-red-600">ETB 50,000</span>
          </li>
        </ul>
      </div>
      <div className="bg-white shadow p-4 rounded">
        <h3 className="font-semibold text-gray-700 mb-2">Accounts Receivable</h3>
        <ul className="space-y-2">
          <li className="flex justify-between">
            <span>Advance Collections</span>{" "}
            <span className="text-green-600">ETB 400,000</span>
          </li>
          <li className="flex justify-between">
            <span>Final Collections</span>{" "}
            <span className="text-green-600">ETB 600,000</span>
          </li>
          <li className="flex justify-between">
            <span>Retention</span>{" "}
            <span className="text-green-600">ETB 200,000</span>
          </li>
        </ul>
      </div>
    </div>
  </div>
);

// Stub pages
const Budget = () => <div className="p-6">📊 Budget Allocation & Reallocation Page</div>;
const Procurement = () => <div className="p-6">📑 Procurement Project/Reorder Procurement Page</div>;
const AccountsPayable = () => <div className="p-6">💸 Accounts Payable Page</div>;
const OperatingExpenses = () => <div className="p-6">🧾 Operating Expenses Page</div>;
const Payroll = () => <div className="p-6">👥 Payroll Management Page</div>;
const AccountsReceivable = () => <div className="p-6">💰 Accounts Receivable Page</div>;
const Taxes = () => <div className="p-6">📌 Taxes & Government Fees Page</div>;
const Reports = () => <div className="p-6">📂 Reports Page</div>;

// Main Finance Module
export default function Finance() {
  return (
    <div className="flex h-screen">
      <Sidebar />
      <main className="flex-1 bg-gray-100 overflow-y-auto">
        <Routes>
          <Route path="/finance" element={<FinanceDashboard />} />
          <Route path="/finance/budget" element={<Budget />} />
          <Route path="/finance/procurement" element={<Procurement />} />
          <Route path="/finance/accounts-payable" element={<AccountsPayable />} />
          <Route path="/finance/operating-expenses" element={<OperatingExpenses />} />
          <Route path="/finance/payroll" element={<Payroll />} />
          <Route path="/finance/accounts-receivable" element={<AccountsReceivable />} />
          <Route path="/finance/taxes" element={<Taxes />} />
          <Route path="/finance/reports" element={<Reports />} />
        </Routes>
      </main>
    </div>
  );
}
