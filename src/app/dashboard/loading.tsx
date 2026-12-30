export default function DashboardLoading() {
  return (
    <div className="min-h-screen bg-[#F7F8FC]">
      <div className="h-16 w-full border-b border-slate-200 bg-white" />
      <div className="mx-auto flex max-w-[1400px] gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="hidden h-[75vh] w-68 shrink-0 animate-pulse rounded-3xl bg-white p-4 shadow-sm lg:block" />
        <div className="flex-1 space-y-5">
          <div className="h-32 animate-pulse rounded-3xl bg-[#0B1221]/90" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-white shadow-sm" />
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="h-44 animate-pulse rounded-3xl bg-white shadow-sm" />
            <div className="h-44 animate-pulse rounded-3xl bg-white shadow-sm" />
          </div>
        </div>
      </div>
    </div>
  );
}
