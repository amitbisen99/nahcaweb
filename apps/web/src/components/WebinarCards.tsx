"use client";

import Link from "next/link";
import { useState } from "react";
import type { CmsWebinar } from "@/lib/cms";
import { formatDate } from "@/lib/formatDate";
import { timeLabel } from "@/lib/schedule";
import { SpeakerAvatarStack } from "./SpeakerCards";
import { RevealGroup, RevealItem } from "./Reveal";

const CARD_IMAGES = [
  "/chaplaincy/puja.jpg",
  "/chaplaincy/colorful-palm-leaf-books.jpg",
  "/chaplaincy/lotus-flower-candle-holder.webp",
  "/brand/temple-home.jpg",
  "/brand/hero-temple.jpg",
];

const EXCERPT_LENGTH = 50;

function excerptOf(html: string, max = EXCERPT_LENGTH): string {
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export function WebinarCards({ webinars }: { webinars: CmsWebinar[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <RevealGroup className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {webinars.map((webinar, index) => {
        const imageSrc = webinar.featuredImageUrl
          ? `${process.env.NEXT_PUBLIC_API_URL}${webinar.featuredImageUrl}`
          : CARD_IMAGES[index % CARD_IMAGES.length];
        const speakers = webinar.speakers ?? [];
        const isOpen = openIndex === index;
        const when = [webinar.date ? formatDate(webinar.date) : null, timeLabel(webinar)].filter(Boolean).join(" · ");

        return (
        <RevealItem
          key={webinar.id}
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          aria-label={`${webinar.title} — tap for details`}
          onClick={() => setOpenIndex((cur) => (cur === index ? null : index))}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setOpenIndex((cur) => (cur === index ? null : index));
            }
          }}
          className="group relative aspect-square cursor-pointer overflow-hidden rounded-2xl border border-black/10"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- may be an uploaded file from an arbitrary host, not in next.config.js image patterns */}
          <img
            src={imageSrc}
            alt={webinar.title}
            className={`absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 ${isOpen ? "scale-105" : ""}`}
          />

          {webinar.access === "members_only" && (
            <span className="absolute left-4 top-4 z-10 inline-block w-fit rounded-full bg-brand px-2.5 py-1 text-xs font-semibold text-white">
              Members Only
            </span>
          )}

          {/* Default state: title label over a bottom gradient */}
          <div
            className={`absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent transition-opacity duration-300 group-hover:opacity-0 ${isOpen ? "opacity-0" : "opacity-100"}`}
          />
          <div
            className={`absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-6 transition-opacity duration-300 group-hover:opacity-0 ${isOpen ? "opacity-0" : "opacity-100"}`}
          >
            <div className="min-w-0">
              <h3 className="font-heading text-lg font-semibold text-white">{webinar.title}</h3>
              <p className="mt-1 text-[13px] font-medium text-white/85">{when}</p>
            </div>
            {speakers.length > 0 && <SpeakerAvatarStack speakers={speakers} />}
          </div>

          {/* Mobile-only tap hint — hover already communicates affordance on desktop */}
          {!isOpen && (
            <span className="absolute right-4 top-4 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-lg leading-none text-white backdrop-blur-sm transition-opacity duration-300 group-hover:opacity-0 lg:hidden">
              +
            </span>
          )}

          {/* Hover (desktop) / tap (mobile) state: short excerpt + Read more */}
          <div
            className={`absolute inset-0 flex flex-col justify-center overflow-hidden bg-navy/95 p-6 transition-opacity duration-300 group-hover:opacity-100 ${isOpen ? "opacity-100" : "opacity-0"}`}
          >
            <h3 className="font-heading text-[20px] font-semibold text-white">{webinar.title}</h3>
            <p className="mt-1 text-[13px] font-medium text-white/70">{when}</p>
            {webinar.description && (
              <p className="mt-2 text-[15px] leading-snug text-white/90">
                {excerptOf(webinar.description)}
              </p>
            )}
            {speakers.length > 0 && (
              <div className="mt-3">
                <SpeakerAvatarStack speakers={speakers} />
              </div>
            )}
            <Link
              href={`/events/webinars/${webinar.id}`}
              className="mt-3 inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-brand hover:text-white"
              onClick={(e) => e.stopPropagation()}
            >
              Read more →
            </Link>
          </div>
        </RevealItem>
        );
      })}
    </RevealGroup>
  );
}
