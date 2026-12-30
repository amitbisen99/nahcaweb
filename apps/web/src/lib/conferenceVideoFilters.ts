// Keyword and year filtering for the conference video lists (admin and member
// portal). Both pages get every video they may see and narrow it down here.

export const CONFERENCE_YEARS = Array.from({ length: 11 }, (_, i) => String(2030 - i));

export interface ConferenceVideoFilterValues {
  q: string;
  year: string;
}

export function readConferenceVideoFilters(params: {
  q?: string | string[];
  year?: string | string[];
}): ConferenceVideoFilterValues {
  const first = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value) ?? "";
  return { q: first(params.q).trim(), year: first(params.year) };
}

export function filterConferenceVideos<T>(videos: T[], { q, year }: ConferenceVideoFilterValues): T[] {
  const needle = q.toLowerCase();
  return videos.filter((video) => {
    const { title, category, year: videoYear } = video as { title?: unknown; category?: unknown; year?: unknown };
    if (year && String(videoYear ?? "") !== year) return false;
    return !needle || `${title ?? ""} ${category ?? ""}`.toLowerCase().includes(needle);
  });
}
