import { Link } from "react-router-dom";
import { FinanceToolbar } from "./_ui";
import { CardGrid, PrettyCard, StatPill } from "./_cards";
import { useState } from "react";

export default function OperatingExpenses() {
  const [q, setQ] = useState("");

  // If you want search to filter cards by label, you can add .filter(...) here
  const cards = [
    {
      to: "/finance/loading-unloading",
      title: "Loading & Unloading",
      subtitle: "Requests from Plant • Manager approves • Officer pays & files proof",
      stats: (
        <>
          <StatPill color="teal">Live</StatPill>
          <StatPill color="gray">2 pending</StatPill>
        </>
      ),
    },
    {
      to: "/finance/petty-cash",
      title: "Petty Cash Payments",
      subtitle: "Office • Workshop • Procurement small-value expenses",
      stats: (
        <>
          <StatPill color="amber">Review</StatPill>
          <StatPill color="gray">3 logged</StatPill>
        </>
      ),
    },
    {
      to: "/finance/petty-cash-replenishments",
      title: "Petty Cash Replenishments",
      subtitle: "Officer notified • Manager approves • Officer marks replenished",
      stats: (
        <>
          <StatPill color="teal">Due soon</StatPill>
          <StatPill color="gray">ETB 80k</StatPill>
        </>
      ),
    },
    {
      to: "/finance/car-expenses",
      title: "Car Expenses",
      subtitle: "Fuel • Cleaning • Tyre • Sudden Maintenance",
      stats: (
        <>
          <StatPill color="amber">Approval</StatPill>
          <StatPill color="gray">1 vendor check</StatPill>
        </>
      ),
    },
  ].filter(c =>
    q.trim()
      ? (c.title + " " + c.subtitle).toLowerCase().includes(q.toLowerCase())
      : true
  );

  return (
    <div className="space-y-6">
      <FinanceToolbar title="Operating Expenses" search={q} setSearch={setQ} />
      <CardGrid>
        {cards.map(c => (
          <Link key={c.to} to={c.to} className="block">
            <PrettyCard
              title={c.title}
              subtitle={c.subtitle}
              badges={c.stats}
              // you can add "right" for small KPIs if you like
            />
          </Link>
        ))}
      </CardGrid>
    </div>
  );
}
