// src/pages/Inventory/Inventory.tsx

import "jspdf-autotable";
import AppLayout from "./../../layout/AppLayout";
import { Outlet } from "react-router-dom";



/* ------------ Generic UI bits ------------ */
const item = [
  { to: "/inventory", label: "Dashboard" },
  { to: "/inventory/items", label: "Items" },
  { to: "/inventory/vendors", label: "Vendors" },
  { to: "/inventory/purchase-request", label: "Purchase Request" },
  { to: "/inventory/request-material", label: "Request Material" },
  { to: "/inventory/mrf-siv", label: "MRF → SIV" },
  { to: "/inventory/sivs", label: "Stock Issue Vouchers" },
  { to: "/inventory/stock-requests", label: "Stock Requests" },
  { to: "/inventory/stock-received", label: "Stock Received" },
  { to: "/inventory/stock-returned", label: "Stock Returned" },
  { to: "/inventory/all-movement", label: "Stock Monitoring & Control" },
  { to: "/inventory/fixed-asset", label: "Fixed Asset" },
  { to: "/inventory/report", label: "Reports" },
];


/* ------------ Inventory page ------------ */
export default function Inventory() {
  

  return (
    <AppLayout sectionTitle="Inventory" items={item}>
    
           
   
           {/* content */}
           <main className="flex-1 bg-gray-50 overflow-y-auto space-x-2.5 space-y-2.5" >
             <Outlet/>
           </main>
         
    </AppLayout>
  );
}
