import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./context/AuthContext";

// Pages
import Login from "./pages/login";
import FinanceLayout from "./pages/Finance /FinanceLayout";
import FinanceDashboard from "./pages/Finance /FinanceDashboard";
import Budget from "./pages/Finance /Budget";
import Reallocations from "./pages/Finance /Reallocations";
import FinanceProcurement from "./pages/Finance /Procurement";
import FinancePRQueue from "./pages/Finance /FinancePRQueue";
import FinanceAllPRs from "./pages/Finance /FinanceAllPRs";
import Subcontractors from "./pages/Finance /Subcontractors";
import CreditVendors from "./pages/Finance /CreditVendors";
import Loans from "./pages/Finance /Loans";
import Utilities from "./pages/Finance /Utilities";
import Recurring from "./pages/Finance /Recurring";
import OperatingExpenses from "./pages/Finance /OperatingExpenses";
import AccountsPayable from "./pages/Finance /AccountsPayable";
import AccountsReceivable from "./pages/Finance /AccountsReceivable";
import Taxes from "./pages/Finance /Taxes";
import Reports from "./pages/Finance /Reports";
import PaymentsHub from "./pages/Finance /PaymentsHub";
import Transactions from "./pages/Finance /Transactions";
import LoadingUnloading from "./pages/Finance /LoadingUnloading";
import PettyCashPayments from "./pages/Finance /PettyCashPayments";
import PettyCashReplenishments from "./pages/Finance /PettyCashReplenishments";
import CarExpenses from "./pages/Finance /CarExpenses";
import PayrollTable from "./pages/Finance /PayrollTable";
import Inventory from "./pages/Inventory/Inventory";
import InventoryDashboard from "./pages/Inventory/InventoryDashboard";
import StockRequests from "./pages/Inventory/StockRequests";
import StockReceived from "./pages/Inventory/StockReceived";
import StockReturned from "./pages/Inventory/StockReturns";
import Monitoring from "./pages/Inventory/Monitoring";
import InventoryStockMonitoring from "./pages/Inventory/StockMonitoring";
import FixedAsset from "./pages/Inventory/Assets";
import InventoryReport from "./pages/Inventory/Reports";
import InventoryPurchaseRequestPage from "./pages/Inventory/PurchaseRequestPage";
import MrfSivPage from "./pages/Inventory/MrfSiv";
import SivList from "./pages/Inventory/SivList";
import SivDetail from "./pages/Inventory/SivDetail";
import ProcurementDashboard from "./pages/Procurement/ProcurementDashboard";
import ProcurementLayout from "./pages/Procurement/ProcurementLayout";
import UploadData from "./pages/Procurement/UploadData";
import SiteReorder from "./pages/Procurement/SiteReorder";
import OfficeRequests from "./pages/Procurement/OfficeRequests";
import Proforma from "./pages/Procurement/Proforma";
import ProcurementReports from "./pages/Procurement/Reports";
import ActivityLog from "./pages/Procurement/ActivityLog";
import type { JSX } from "react";
import type { Role } from "./workflow/types";
import MaterialRequests from "./pages/Procurement/MaterialRequests";
import AllPurchaseRequests from "./pages/Procurement/AllPurchaseRequests";
import FieldProcurementWork from "./pages/Procurement/FieldProcurementWork";
import FieldProcurementItems from "./pages/Procurement/FieldProcurementItems";
import ProcurementStockMonitoring from "./pages/Procurement/StockMonitoring";
import ViewItem from "./pages/Inventory/ViewItem";
import AddItem from "./pages/Inventory/AddItem";
import InventoryDetailPage from "./pages/Inventory/[id]";
import Vendors from "./pages/Procurement/Vendors";
import FinanceStockRequestsView from "./pages/Finance /StockRequestsView";
import FinanceStockReceivedView from "./pages/Finance /StockReceivedView";
import FinanceStockMonitoringView from "./pages/Finance /StockMonitoringView";
import SiteLayout from "./pages/Site/SiteLayout";
import Logistics from "./pages/Logistics/Logistics";
import LogisticsDashboard from "./pages/Logistics/LogisticsDashboard";

const INVENTORY_FULL_ACCESS_ROLES: Role[] = [
  "InventoryManager",
  "StoreKeeper",
  "LogisticsOfficer",
  "LogisticsManager",
  "PlantManager",
  "ProcurementOfficer",
];
const INVENTORY_VIEW_ONLY_ROLES: Role[] = ["FinanceBudget", "FinancePayment", "DeputyCEO", "CEO"];
const INVENTORY_ROLES: Role[] = Array.from(
  new Set([...INVENTORY_FULL_ACCESS_ROLES, ...INVENTORY_VIEW_ONLY_ROLES]),
);
const LOGISTICS_ROLES: Role[] = ["LogisticsManager", "LogisticsOfficer"];
const FINANCE_ROLES: Role[] = ["FinanceBudget", "FinancePayment"];
const STOCK_REQUEST_ROLES: Role[] = [
  ...INVENTORY_ROLES,
  "PlantManager",
  "SiteEngineer",
];
const PROCUREMENT_ROLES: Role[] = [
  "ProcurementOfficer",
  "FieldProcurement",
  "DeputyCEO",
  "CEO",
  "FinanceBudget",
  "FinancePayment",
  "LogisticsManager",
  "LogisticsOfficer",
  "InventoryManager",
  "StoreKeeper",
  "PlantManager",
  "OfficeManager",
];

function ProtectedRoute({ children, role, roles }: { children: JSX.Element; role?: Role; roles?: Role[] }) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/" replace />;
  }

  const allowed = roles ? roles.includes(user.role) : role ? user.role === role : true;

  if (!allowed) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/login" element={<Navigate to="/" replace />} />

      <Route
        path="/inventory/*"
        element={
          <ProtectedRoute roles={INVENTORY_ROLES}>
            <Inventory />
          </ProtectedRoute>
        }
      >
        <Route
          index
          element={
            <ProtectedRoute roles={INVENTORY_FULL_ACCESS_ROLES}>
              <InventoryDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="items"
          element={
            <ProtectedRoute roles={INVENTORY_FULL_ACCESS_ROLES}>
              <ViewItem />
            </ProtectedRoute>
          }
        />
        <Route
          path="items/add"
          element={
            <ProtectedRoute roles={INVENTORY_FULL_ACCESS_ROLES}>
              <AddItem />
            </ProtectedRoute>
          }
        />
        <Route
          path="items/:id"
          element={
            <ProtectedRoute roles={INVENTORY_FULL_ACCESS_ROLES}>
              <InventoryDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="purchase-request"
          element={
            <ProtectedRoute roles={INVENTORY_FULL_ACCESS_ROLES}>
              <InventoryPurchaseRequestPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="request-material"
          element={
            <ProtectedRoute roles={INVENTORY_FULL_ACCESS_ROLES}>
              <MaterialRequests />
            </ProtectedRoute>
          }
        />
        <Route
          path="mrf-siv"
          element={
            <ProtectedRoute roles={[...INVENTORY_ROLES, "Operations", "FinanceBudget", "FinancePayment"]}>
              <MrfSivPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="sivs"
          element={
            <ProtectedRoute roles={[...INVENTORY_ROLES, "FinanceBudget", "FinancePayment", "Operations"]}>
              <SivList />
            </ProtectedRoute>
          }
        />
        <Route
          path="sivs/:id"
          element={
            <ProtectedRoute roles={[...INVENTORY_ROLES, "FinanceBudget", "FinancePayment", "Operations"]}>
              <SivDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="vendors"
          element={
            <ProtectedRoute roles={LOGISTICS_ROLES}>
              <Vendors />
            </ProtectedRoute>
          }
        />
        <Route
          path="stock-requests"
          element={
            <ProtectedRoute roles={STOCK_REQUEST_ROLES}>
              <StockRequests />
            </ProtectedRoute>
          }
        />
        <Route
          path="stock-received"
          element={
            <ProtectedRoute roles={INVENTORY_ROLES}>
              <StockReceived />
            </ProtectedRoute>
          }
        />
        <Route
          path="stock-returned"
          element={
            <ProtectedRoute roles={INVENTORY_FULL_ACCESS_ROLES}>
              <StockReturned />
            </ProtectedRoute>
          }
        />
        <Route
          path="stock-monitoring"
          element={
            <ProtectedRoute roles={INVENTORY_ROLES}>
              <InventoryStockMonitoring />
            </ProtectedRoute>
          }
        />
        <Route
          path="all-movement"
          element={
            <ProtectedRoute roles={INVENTORY_ROLES}>
              <Monitoring />
            </ProtectedRoute>
          }
        />
        <Route
          path="fixed-asset"
          element={
            <ProtectedRoute roles={INVENTORY_FULL_ACCESS_ROLES}>
              <FixedAsset />
            </ProtectedRoute>
          }
        />
        <Route
          path="report"
          element={
            <ProtectedRoute roles={INVENTORY_FULL_ACCESS_ROLES}>
              <InventoryReport />
            </ProtectedRoute>
          }
        />
      </Route>

      <Route
        path="/logistics/*"
        element={
          <ProtectedRoute roles={LOGISTICS_ROLES}>
            <Logistics />
          </ProtectedRoute>
        }
      >
        <Route index element={<LogisticsDashboard />} />
        <Route path="items" element={<ViewItem />} />
        <Route path="items/add" element={<AddItem />} />
        <Route path="items/:id" element={<InventoryDetailPage />} />
        <Route path="purchase-request" element={<InventoryPurchaseRequestPage />} />
        <Route path="request-material" element={<MaterialRequests />} />
        <Route path="vendors" element={<Vendors />} />
        <Route path="stock-requests" element={<StockRequests />} />
        <Route path="stock-received" element={<StockReceived />} />
        <Route path="stock-returned" element={<StockReturned />} />
        <Route path="stock-monitoring" element={<InventoryStockMonitoring />} />
        <Route path="all-movement" element={<Monitoring />} />
        <Route path="fixed-asset" element={<FixedAsset />} />
        <Route path="report" element={<InventoryReport />} />
      </Route>

      <Route
        path="/finance/*"
        element={
          <ProtectedRoute roles={FINANCE_ROLES}>
            <FinanceLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<FinanceDashboard />} />
        <Route path="budget" element={<Budget />} />
        <Route path="reallocations" element={<Reallocations />} />
        <Route path="procurement" element={<FinanceProcurement />} />
        <Route path="pr-queue" element={<FinancePRQueue />} />
        <Route path="all-pr" element={<FinanceAllPRs />} />
        <Route path="stock-requests" element={<FinanceStockRequestsView />} />
        <Route path="stock-received" element={<FinanceStockReceivedView />} />
        <Route path="stock-returned" element={<StockReturned />} />
        <Route path="stock-monitoring" element={<FinanceStockMonitoringView />} />
        <Route path="subcontractors" element={<Subcontractors />} />
        <Route path="credit-vendors" element={<CreditVendors />} />
        <Route path="loans" element={<Loans />} />
        <Route path="utilities" element={<Utilities />} />
        <Route path="recurring" element={<Recurring />} />
        <Route path="operating-expenses" element={<OperatingExpenses />} />
        <Route path="accounts-payable" element={<AccountsPayable />} />
        <Route path="accounts-receivable" element={<AccountsReceivable />} />
        <Route path="taxes" element={<Taxes />} />
        <Route path="reports" element={<Reports />} />
        <Route path="payments-hub" element={<PaymentsHub />} />
        <Route path="transactions" element={<Transactions />} />
        <Route path="loading-unloading" element={<LoadingUnloading />} />
        <Route path="petty-cash-payments" element={<PettyCashPayments />} />
        <Route path="petty-cash-replenishments" element={<PettyCashReplenishments />} />
        <Route path="car-expenses" element={<CarExpenses />} />
        <Route path="payroll" element={<PayrollTable />} />
      </Route>

      <Route
        path="/site/*"
        element={
          <ProtectedRoute roles={["Operations"]}>
            <SiteLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<MaterialRequests />} />
        <Route path="request-material" element={<MaterialRequests />} />
        <Route path="mrf-siv" element={<MrfSivPage />} />
      </Route>

      <Route
        path="/procurement/*"
        element={
          <ProtectedRoute roles={PROCUREMENT_ROLES}>
            <ProcurementLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<ProcurementDashboard />} />
        <Route path="items" element={<ViewItem />} />
        <Route path="items/add" element={<AddItem />} />
        <Route path="items/:id" element={<InventoryDetailPage />} />
        <Route path="vendors" element={<Vendors />} />
        <Route path="upload" element={<UploadData />} />
        <Route path="site-reorder" element={<SiteReorder />} />
        <Route path="office-requests" element={<OfficeRequests />} />
        <Route path="proforma" element={<Proforma />} />
        <Route path="reports" element={<ProcurementReports />} />
        <Route path="activity" element={<ActivityLog />} />
        <Route path="stock-monitoring" element={<ProcurementStockMonitoring />} />
        <Route path="all-pr" element={<AllPurchaseRequests />} />
        <Route path="field-queue" element={<FieldProcurementWork />} />
        <Route path="field-items" element={<FieldProcurementItems />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
