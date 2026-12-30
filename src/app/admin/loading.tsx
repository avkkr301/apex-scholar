export default function AdminLoading() {
  return (
    <div className="min-h-screen bg-[#F7F8FC]">
      <div className="h-16 w-full bg-[#0B1221]" />
      <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex gap-2 overflow-hidden">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 w-28 animate-pulse rounded-xl bg-white shadow-sm" />
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-white shadow-sm" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-3xl bg-white shadow-sm" />
      </div>
    </div>
  );
}
