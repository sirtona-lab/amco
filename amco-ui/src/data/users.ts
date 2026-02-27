export type User = {
    email: string;
    password: string;
    role: "InventoryOfficer" | "FinanceManager" | "ProcurementOfficer";
  };
  
export const fakeUsers: User[] = [
    { email: "inventory@amcointeriordesign.com", password: "1234", role: "InventoryOfficer" },
    { email: "finance@amcointeriordesign.com", password: "1234", role: "FinanceManager" },
    { email: "procurement@amcointeriordesign.com", password: "1234", role: "ProcurementOfficer" },
  ];
  