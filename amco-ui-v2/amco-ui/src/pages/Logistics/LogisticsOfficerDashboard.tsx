const tasks = [
  { title: "Prepare GRN for PR-20251119-003", site: "Project Alpha", due: "Today", status: "Awaiting receipt" },
  { title: "Dispatch items to Site Delta", site: "Central Store", due: "Tomorrow", status: "Packing" },
  { title: "Update vendor bank info", site: "HQ", due: "Dec 1", status: "Pending" },
];

const reminders = [
  { label: "Receipts pending", value: 4 },
  { label: "Followups due", value: 6 },
  { label: "Expiring PRs", value: 2 },
];

export default function LogisticsOfficerDashboard() {
  return (
    <div className="space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Logistics Officer Workspace</h1>
        <p className="text-sm text-slate-500">Track the actions assigned to you today.</p>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        {reminders.map((item) => (
          <div key={item.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-slate-500">{item.label}</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900">{item.value}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Action List</h2>
          <span className="text-xs uppercase tracking-wide text-slate-500">Auto-sync</span>
        </div>
        <div className="mt-4 divide-y divide-slate-100">
          {tasks.map((task) => (
            <div key={task.title} className="py-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-slate-900">{task.title}</p>
                  <p className="text-sm text-slate-500">{task.site}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs uppercase tracking-wide text-slate-500">Due</p>
                  <p className="font-semibold text-slate-900">{task.due}</p>
                </div>
              </div>
              <p className="mt-2 inline-flex rounded-full bg-cyan-50 px-3 py-1 text-xs font-medium text-cyan-700">
                {task.status}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
