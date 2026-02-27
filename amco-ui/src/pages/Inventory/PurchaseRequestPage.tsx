import PRQueue from "../Procurement/PRQueue";

export default function PurchaseRequestPage() {
  return (
    <PRQueue
      allowCreate
      initialTab="all"
      header="Purchase Requests"
      description="Inventory can now raise purchase requests directly and push them through the same approval path as material requests."
    />
  );
}

