"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BookOpenCheck, MapPin, Search, Video } from "lucide-react";
import {
  INDIA_STATES_AND_UTS,
  slugifyLocation,
  type IndiaRegion,
} from "@/lib/india-locations";

const REGIONS: Array<"ALL" | IndiaRegion> = [
  "ALL",
  "North India",
  "Central India",
  "East India",
  "West India",
  "South India",
  "Northeast India",
];

export function LocationsDirectoryClient() {
  const [mode, setMode] = useState<"classes" | "tests">("classes");
  const [region, setRegion] = useState<"ALL" | IndiaRegion>("ALL");
  const [query, setQuery] = useState("");

  const basePath = mode === "classes" ? "/online-classes" : "/online-test-series";
  const prefixLabel = mode === "classes" ? "Online Classes" : "Online Test Series";

  const filteredStates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INDIA_STATES_AND_UTS.filter((st) => {
      if (region !== "ALL" && st.region !== region) return false;
      if (!q) return true;
      return (
        st.name.toLowerCase().includes(q) ||
        st.popularExams.some((e) => e.toLowerCase().includes(q)) ||
        st.cities.some((c) => c.toLowerCase().includes(q))
      );
    }).map((st) => {
      if (!q || st.name.toLowerCase().includes(q)) return st;
      const matchingCities = st.cities.filter((c) => c.toLowerCase().includes(q));
      return matchingCities.length > 0 ? { ...st, cities: matchingCities } : st;
    });
  }, [region, query]);

  return (
    <div className="space-y-6">
      {/* Mode + Search Bar */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="inline-flex rounded-2xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMode("classes")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                mode === "classes"
                  ? "bg-[#2B4EFF] text-white shadow-sm"
                  : "text-slate-600 hover:text-[#0B1221]"
              }`}
            >
              <Video className="h-3.5 w-3.5" /> Online Live Classes
            </button>
            <button
              type="button"
              onClick={() => setMode("tests")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                mode === "tests"
                  ? "bg-[#2B4EFF] text-white shadow-sm"
                  : "text-slate-600 hover:text-[#0B1221]"
              }`}
            >
              <BookOpenCheck className="h-3.5 w-3.5" /> Online Test Series
            </button>
          </div>

          <div className="relative flex-1 lg:max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your city, state, or exam (e.g. Patna, SSC, Pune)..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pr-4 pl-10 text-xs font-semibold outline-none focus:border-[#2B4EFF] focus:bg-white"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {REGIONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRegion(r)}
              className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                region === r
                  ? "bg-[#0B1221] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {r === "ALL" ? "All India (36)" : r}
            </button>
          ))}
        </div>
      </div>

      {/* States & Cities Grid */}
      {filteredStates.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm font-semibold text-slate-500">
          No matching state or city found for &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filteredStates.map((st) => (
            <section
              key={st.slug}
              className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700">
                    {st.region} {st.isUT ? "• Union Territory" : "• State"}
                  </span>
                  <h2 className="mt-0.5 text-lg font-extrabold text-[#0B1221]">
                    <Link href={`${basePath}/${st.slug}`} className="hover:text-[#2B4EFF]">
                      {prefixLabel} in {st.name}
                    </Link>
                  </h2>
                </div>
                <Link
                  href={`${basePath}/${st.slug}`}
                  className="shrink-0 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-extrabold text-[#2B4EFF] hover:bg-indigo-100"
                >
                  Open State →
                </Link>
              </div>

              <p className="mt-1.5 text-[11px] font-medium text-slate-500">
                Focus: {st.popularExams.slice(0, 4).join(" • ")}
              </p>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {st.cities.map((city) => {
                  const slug = slugifyLocation(city);
                  return (
                    <Link
                      key={slug}
                      href={`${basePath}/${slug}`}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-[#2B4EFF] hover:bg-indigo-50 hover:text-[#2B4EFF]"
                    >
                      <MapPin className="h-3 w-3 text-[#2B4EFF]" />
                      {city}
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
