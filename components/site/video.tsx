"use client";

import { useState } from "react";

export function youtubeId(url: string) {
  return url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/)?.[1] ?? null;
}

/** Loads YouTube only after a click, so the page stays fast and sets no cookies. */
export function Video({ url, title, poster }: { url: string; title: string; poster: string }) {
  const [playing, setPlaying] = useState(false);
  const id = youtubeId(url);
  if (!id) {
    return (
      <a href={url} target="_blank" rel="noopener" className="btn btn-line">
        Watch the demo
      </a>
    );
  }
  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-night">
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
          title={`${title} demo video`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          className="absolute inset-0 size-full"
        />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 size-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={poster} alt="" loading="lazy" className="size-full object-cover opacity-45 transition-opacity duration-500 group-hover:opacity-60" />
          <span className="absolute inset-0 grid place-items-center">
            <span className="btn btn-light text-lg">Play the demo video</span>
          </span>
        </button>
      )}
    </div>
  );
}
