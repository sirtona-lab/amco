import { Outlet } from "react-router-dom";
import AppLayout from "../../layout/AppLayout";

const siteMenu = [
  { to: "/site", label: "Material Requests" },
  { to: "/site/request-material", label: "Request Material" },
  { to: "/site/mrf-siv", label: "MRF → SIV" },
];

export default function SiteLayout() {
  return (
    <AppLayout sectionTitle="Site" items={siteMenu}>
      <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6">
        <Outlet />
      </div>
    </AppLayout>
  );
}
