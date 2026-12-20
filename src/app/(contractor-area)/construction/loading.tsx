export default function ContractorLoading() {
  return (
    <div className="animate-pulse space-y-6 p-4 lg:p-6">
      <div className="space-y-2">
        <div className="h-7 w-52 rounded-lg bg-gray-200/80" />
        <div className="h-4 w-72 max-w-full rounded-md bg-gray-100" />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 rounded-2xl border border-gray-100 bg-white p-5">
            <div className="h-3 w-20 rounded bg-gray-100" />
            <div className="mt-3 h-7 w-14 rounded bg-gray-200/80" />
          </div>
        ))}
      </div>
      <div className="h-64 rounded-2xl border border-gray-100 bg-white" />
    </div>
  );
}
