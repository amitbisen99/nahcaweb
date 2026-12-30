import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/Button";
import { auth } from "@/auth";
import { CONTENT_TYPES, ContentTypeKey } from "@/lib/contentTypes";
import { listContent } from "@/lib/adminApi";
import { ContentList } from "@/components/admin/ContentList";
import { ConferenceVideoFilterBar } from "@/components/ConferenceVideoFilterBar";
import { filterConferenceVideos, readConferenceVideoFilters } from "@/lib/conferenceVideoFilters";

export default async function ContentListPage({
  params,
  searchParams,
}: {
  params: Promise<{ type: string }>;
  searchParams: Promise<{ q?: string; year?: string }>;
}) {
  const { type } = await params;
  const config = CONTENT_TYPES[type as ContentTypeKey];
  if (!config) notFound();

  const session = await auth();
  const items = await listContent(config.key, session?.apiToken ?? "");
  // Events come back from the API sorted by event date (soonest first) —
  // fine for the public site, but admins want to see whatever they just
  // added at the top instead of hunting for it by date. id is a reliable
  // stand-in for creation order (auto-increment).
  if (config.key === "events") {
    items.sort((a, b) => Number(b.id) - Number(a.id));
  }

  const isVideos = config.key === "conference-videos";
  const filters = readConferenceVideoFilters(await searchParams);
  const shown = isVideos ? filterConferenceVideos(items, filters) : items;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/content" className="text-sm font-semibold text-brand hover:text-brand-dark">
            ← All Content
          </Link>
          <h1 className="mt-1 font-heading text-3xl font-medium text-heading">{config.label}</h1>
        </div>
        <Button href={`/admin/content/${config.key}/new`}>+ New {config.singularLabel}</Button>
      </div>

      {isVideos && items.length > 0 && (
        <div className="mt-6">
          <ConferenceVideoFilterBar filters={filters} basePath={`/admin/content/${config.key}`} />
        </div>
      )}

      <div className="mt-8">
        {items.length > 0 && shown.length === 0 ? (
          <p className="text-sm text-black">No videos match your search.</p>
        ) : (
          <ContentList config={config} items={shown} />
        )}
      </div>
    </div>
  );
}
