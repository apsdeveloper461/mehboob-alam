"use client";

import { useEffect, useRef, useState, ViewTransition, type ReactNode } from "react";
import type { Film, ProjectFilm } from "@/lib/films";

const play = (video: HTMLVideoElement) => void video.play().catch(() => {});

function PlayMark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 12 14" fill="currentColor" className={className} aria-hidden="true">
      <path d="M0 1.2v11.6a1 1 0 0 0 1.5.86l10-5.8a1 1 0 0 0 0-1.72l-10-5.8A1 1 0 0 0 0 1.2Z" />
    </svg>
  );
}

/** A silent film over the cover of a card, while a mouse rests on it. The cover is back as soon as it leaves. */
export function FilmPeek({ film }: { film: ProjectFilm }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const video = ref.current;
    const card = video?.closest("a");
    const line = (navigator as { connection?: { saveData?: boolean } }).connection;
    if (!video || !card || line?.saveData || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    video.muted = true;
    const stop = new AbortController();
    const start = () => {
      if (!video.src) video.src = film.small;
      video.currentTime = 0;
      play(video);
    };
    const rest = () => video.pause();
    card.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && start(), { signal: stop.signal });
    card.addEventListener("pointerleave", rest, { signal: stop.signal });
    card.addEventListener("focus", () => card.matches(":focus-visible") && start(), { signal: stop.signal });
    card.addEventListener("blur", rest, { signal: stop.signal });
    return () => stop.abort();
  }, [film.small]);

  return (
    <>
      <video
        ref={ref}
        muted
        loop
        playsInline
        preload="none"
        tabIndex={-1}
        aria-hidden="true"
        onPlaying={() => setOn(true)}
        onPause={() => setOn(false)}
        className={`pointer-events-none absolute inset-0 size-full object-cover transition-opacity duration-500 ${on ? "" : "opacity-0"}`}
      />
      <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-md bg-night/85 px-2 py-1 text-sm font-semibold leading-none text-white tabular-nums md:bottom-3.5 md:left-3.5">
        <PlayMark className="h-2.5" />
        <span className="sr-only">Film, </span>
        {film.length}
      </span>
    </>
  );
}

type FilmPlayerProps = {
  title: string;
  film: Film;
  /** The picture people see before the film. */
  children: ReactNode;
  /** Where links and the watch button go. Leave it out when a parent has it. */
  id?: string;
  /** The shape, like aspect-video. */
  className: string;
};

/** A picture with a film behind it. The picture stays until someone presses play, and returns at the end. */
export function FilmPlayer({ title, film, children, id, className }: FilmPlayerProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const [watching, setWatching] = useState(false);

  const watch = () => {
    const video = ref.current;
    if (!video) return;
    if (!video.src) {
      const line = (navigator as { connection?: { saveData?: boolean } }).connection;
      video.src = film.phone && (innerWidth < 768 || line?.saveData) ? film.phone : film.src;
    }
    play(video);
    setWatching(true);
    // The button is about to go, so the keyboard moves on to the player.
    video.focus({ preventScroll: true });
  };

  return (
    <div id={id} className={`cover relative overflow-hidden bg-night ${className}`}>
      {children}
      <video
        ref={ref}
        controls={watching}
        playsInline
        preload="none"
        tabIndex={watching ? 0 : -1}
        aria-label={`${title}, a ${film.seconds} second film`}
        onEnded={() => setWatching(false)}
        className={`absolute inset-0 size-full object-cover transition-opacity duration-500 ${watching ? "" : "pointer-events-none opacity-0"}`}
      >
        <track kind="captions" src={film.captions} srcLang="en" label="English" />
      </video>
      {!watching && (
        <button type="button" onClick={watch} className="group absolute inset-0 flex size-full items-end justify-end p-3 md:p-6">
          {/* The whole picture is the button, so on phones this label can stay small. */}
          <span className="btn btn-light max-md:min-h-0 max-md:gap-2 max-md:px-3 max-md:py-2 max-md:text-sm md:text-lg">
            <PlayMark className="h-3 md:h-3.5" />
            {/* Phones show the button above the picture on the same screen, so here the length is enough. */}
            <span className="max-md:sr-only">Watch the film</span>
            <span className="font-normal tabular-nums">{film.length}</span>
          </span>
        </button>
      )}
    </div>
  );
}

/** The cover of a project page when there is a film. */
export function FilmCover({ slug, title, film, children }: { slug: string; title: string; film: Film; children: ReactNode }) {
  return (
    <ViewTransition name={`cover-${slug}`} share="cover" default="none">
      <FilmPlayer id="film" title={title} film={film} className="aspect-[16/10] scroll-mb-4">
        {children}
      </FilmPlayer>
    </ViewTransition>
  );
}

/**
 * Goes to the film and plays it. Sits at the top of the home page and of project pages:
 * LinkedIn drops the #film from links, so people land there.
 */
export function WatchButton({ length, look = "btn-light" }: { length: string; look?: "btn-light" | "btn-line" }) {
  const watch = () => {
    const cover = document.getElementById("film");
    if (!cover) return;
    // On a low screen the film doesn't fit below the bar at the top. Its controls, at the bottom, matter more.
    cover.scrollIntoView({ block: cover.offsetHeight + 96 > innerHeight ? "end" : "start" });
    // The picture is a play button until the film runs. After that only the scroll is left to do.
    cover.querySelector("button")?.click();
  };

  return (
    <button type="button" onClick={watch} data-magnet className={`btn ${look}`}>
      <PlayMark className="h-3" />
      Watch the film
      <span className="font-normal tabular-nums">{length}</span>
    </button>
  );
}
