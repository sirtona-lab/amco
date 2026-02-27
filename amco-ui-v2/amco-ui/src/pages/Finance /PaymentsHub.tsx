import { Link } from "react-router-dom";

const Card = ({ to, title, desc }: { to: string; title: string; desc: string }) => (
  <Link to={to} className="block rounded-2xl border bg-white hover:shadow-md transition p-5">
    <div className="text-lg font-semibold text-[#357482]">{title}</div>
    <p className="text-sm text-gray-600 mt-1">{desc}</p>
  </Link>
);

export default function PaymentsHub() {
  const items = [
    { to: "/finance/subcontractors", title: "Subcontractors", desc: "With/Without Agreement workflows" },
    { to: "/finance/credit-vendors", title: "Credit Vendors (AP)", desc: "Scheduled payments from Procurement" },
    { to: "/finance/loans", title: "Loans & Repayments", desc: "Loan ledger and repayments" },
    { to: "/finance/utilities", title: "Utility Expenses", desc: "Electricity, Water, Comms, Waste, etc." },
    { to: "/finance/recurring", title: "Recurring Bills", desc: "Rents, Vehicle maintenance, Insurance, GPS…" },
  ];
  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold">Payments Center</h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map(i => <Card key={i.to} {...i} />)}
      </div>
    </div>
  );
}
