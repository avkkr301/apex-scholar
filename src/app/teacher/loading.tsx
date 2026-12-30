export default function TeacherLoading() {
  return (
    <div className="min-h-screen bg-[#F7F8FC]">
      <div className="h-16 w-full bg-[#0B1221]" />
      <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <div className="h-36 animate-pulse rounded-3xl bg-[#13214A]/90" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-white shadow-sm" />
          ))}
        </div>
        <div className="h-60 animate-pulse rounded-3xl bg-white shadow-sm" />
      </div>
    </div>
  );
}
