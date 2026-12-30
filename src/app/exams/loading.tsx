export default function ExamsLoading() {
  return (
    <div className="min-h-screen bg-[#F7F8FC]">
      <div className="h-16 w-full border-b border-slate-200 bg-white" />
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <div className="h-36 animate-pulse rounded-3xl bg-[#0B1221]/90" />
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-60 animate-pulse rounded-3xl bg-white shadow-sm" />
          ))}
        </div>
      </div>
    </div>
  );
}
