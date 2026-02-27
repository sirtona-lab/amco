import PRQueue from "./PRQueue";

export default function OfficeRequests() {
  return (
    <PRQueue
      allowCreate
      header="Office Purchase Requests"
      description="Submit office procurement requests and monitor their progress."
    />
  );
}
