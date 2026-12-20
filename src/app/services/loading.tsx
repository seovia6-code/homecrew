export default function ServicesLoading() {
  return (
    <div className="mx-auto max-w-7xl animate-pulse space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="h-12 w-full max-w-xl rounded-2xl bg-slate-100" />
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-40 rounded-2xl border border-slate-100 bg-white p-5" />
        ))}
      </div>
    </div>
  );
}
