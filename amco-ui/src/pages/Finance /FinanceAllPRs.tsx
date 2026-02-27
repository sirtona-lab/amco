import PRQueue from "../Procurement/PRQueue";

export default function FinanceAllPRs() {
  return (
    <PRQueue
      initialTab="all"
      header="All Purchase Requisitions"
      description="Full visibility into every purchase requisition across the organization."
    />
  );
}

