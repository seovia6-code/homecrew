export default function DashboardLoading() {
  return (
    <div className="animate-pulse space-y-6 p-4 lg:p-6">
      <div className="space-y-2">
        <div className="h-7 w-52 rounded-lg bg-slate-200/80" />
        <div className="h-4 w-80 max-w-full rounded-md bg-slate-100" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-28 rounded-2xl border border-slate-100 bg-white p-5">
            <div className="h-3 w-20 rounded bg-slate-100" />
            <div className="mt-3 h-7 w-16 rounded bg-slate-200/80" />
          </div>
        ))}
      </div>
      <div className="h-72 rounded-2xl border border-slate-100 bg-white" />
    </div>
  );
}
