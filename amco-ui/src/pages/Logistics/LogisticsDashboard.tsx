import { useAuth } from "../../context/AuthContext";
import LogisticsManagerDashboard from "./LogisticsManagerDashboard";
import LogisticsOfficerDashboard from "./LogisticsOfficerDashboard";

export default function LogisticsDashboard() {
  const { user } = useAuth();
  if (user?.role === "LogisticsManager") {
    return <LogisticsManagerDashboard />;
  }
  return <LogisticsOfficerDashboard />;
}
