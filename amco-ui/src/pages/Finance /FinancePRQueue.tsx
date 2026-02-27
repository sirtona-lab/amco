import PRQueue from "../Procurement/PRQueue";

export default function FinancePRQueue() {
  return (
    <PRQueue
      initialTab="my"
      initialStage="FinanceBudget"
      hideTabSwitch
      stageLocked
      header="Budget Approval Queue"
      description="Review purchase requisitions awaiting budget confirmation before they move to field procurement."
    />
  );
}

