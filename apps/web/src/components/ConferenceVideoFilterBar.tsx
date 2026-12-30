import Link from "next/link";
import { CONFERENCE_YEARS, ConferenceVideoFilterValues } from "@/lib/conferenceVideoFilters";

const FIELD_CLASS = "rounded-lg border border-ink/20 bg-white px-3 py-1.5 text-sm focus:border-brand focus:outline-none";

export function ConferenceVideoFilterBar({
  filters,
  basePath,
}: {
  filters: ConferenceVideoFilterValues;
  // Where "Clear filters" goes: the list page without its query string.
  basePath: string;
}) {
  return (
    <form
      // Re-create the fields when the filters change, so "Clear filters" empties them.
      key={`${filters.q}|${filters.year}`}
      className="flex flex-wrap items-end gap-3 rounded-xl border border-ink/10 bg-white p-4"
    >
      <label className="flex min-w-48 flex-1 flex-col gap-1">
        <span className="text-xs font-medium text-black">Keyword</span>
        <input type="search" name="q" defaultValue={filters.q} placeholder="Title or category" className={FIELD_CLASS} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-black">Year</span>
        <select name="year" defaultValue={filters.year} className={FIELD_CLASS}>
          <option value="">All years</option>
          {CONFERENCE_YEARS.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="rounded-lg bg-brand px-4 py-1.5 text-sm font-semibold text-white hover:bg-brand-dark">
        Search
      </button>
      {(filters.q || filters.year) && (
        <Link href={basePath} className="py-1.5 text-sm text-black hover:text-brand">
          Clear filters
        </Link>
      )}
    </form>
  );
}
