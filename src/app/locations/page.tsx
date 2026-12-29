import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";
import { LocationsDirectoryClient } from "@/components/LocationsDirectoryClient";
import { ALL_INDIA_LOCATIONS, INDIA_STATES_AND_UTS } from "@/lib/india-locations";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "All-India Online Classes & Test Series by State & City",
  description:
    "Find live interactive online classes and proctored CBT online test series across all 28 Indian states, 8 Union Territories, and 200+ major student cities including Delhi, Patna, Lucknow, Jaipur, Mumbai, Pune, Bengaluru, Hyderabad, Chennai, and Kolkata.",
  path: "/locations",
});

export default function LocationsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC]">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 rounded-3xl bg-gradient-to-br from-[#060B18] via-[#13214A] to-[#2B4EFF] p-6 text-white shadow-xl sm:p-10">
          <span className="inline-block rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#0B1221]">
            Pan-India Coverage • {INDIA_STATES_AND_UTS.length} States &amp; UTs • {ALL_INDIA_LOCATIONS.length}+ Locations
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Online Live Classes &amp; Test Series Across Every State &amp; City in India
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-indigo-100 sm:text-base">
            Select your state or city to explore live teacher-led batches, bilingual mock exams,
            regional competitive test patterns, and our free Daily 50-Question SSC CGL practice quiz.
          </p>
        </div>

        <LocationsDirectoryClient />
      </main>
      <SiteFooter />
    </div>
  );
}
