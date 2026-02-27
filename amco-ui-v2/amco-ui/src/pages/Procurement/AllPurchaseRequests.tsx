import PRQueue from "./PRQueue";
import { useAuth } from "../../context/AuthContext";

export default function AllPurchaseRequests() {
  const { role } = useAuth();
  const allowCreateRoles = new Set(["InventoryManager", "StoreKeeper", "OfficeManager"]);
  const isOffice = role === "OfficeManager";

  return (
    <PRQueue
      allowCreate={allowCreateRoles.has(role ?? "")}
      header={isOffice ? "Office Purchase Requests" : undefined}
      description={
        isOffice
          ? "Create, track, and manage the office procurement requests you submit."
          : undefined
      }
    />
  );
}
