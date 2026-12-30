export default function RootLoading() {
  return (
    <div className="min-h-screen bg-[#F7F8FC]">
      <div className="h-16 w-full animate-pulse bg-[#0B1221]" />
      <div className="h-24 w-full animate-pulse bg-[#13214A]" />
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-14 sm:px-6 lg:px-8">
        <div className="h-12 w-2/3 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-5 w-1/2 animate-pulse rounded-xl bg-slate-200" />
        <div className="grid gap-5 pt-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-3xl bg-slate-200/80" />
          ))}
        </div>
      </div>
    </div>
  );
}
