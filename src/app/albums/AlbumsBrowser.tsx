"use client";

import { ArrowRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import {
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { AlbumCard, type DisplayAlbum } from "./AlbumCard";
import {
  albumPhotoPageSize,
  type AlbumsPagePhoto,
} from "./albumPhotos";
import {
  JustifiedGallery,
  justifiedLayoutEnabled,
} from "./JustifiedGallery";
import { ArchiveImage as Image } from "../ArchiveImage";
import { overlayIconButton } from "../design";
import { useI18n } from "../i18n/I18nProvider";

type AlbumsPageView = "albums" | "photos";
type PhotoLayout = "masonry" | "justified";

const layoutChangeEvent = "laf:photo-layout-change";

function layoutFromUrl(): PhotoLayout {
  return justifiedLayoutEnabled &&
    new URLSearchParams(window.location.search).get("layout") === "justified"
    ? "justified"
    : "masonry";
}

function subscribeToLayout(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(layoutChangeEvent, onChange);

  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(layoutChangeEvent, onChange);
  };
}

type LoadedPhotoPage = {
  page: number;
  photos: AlbumsPagePhoto[];
  total: number;
};

type AlbumPhotosResponse = LoadedPhotoPage & {
  hasMore: boolean;
  pageSize: number;
};

export function AlbumsBrowser({
  albumCards,
  albums,
  defaultView,
  initialAlbumId,
  initialView,
  photoSeed,
  photos,
  totalPhotos,
}: {
  albumCards?: DisplayAlbum[];
  albums: DisplayAlbum[];
  defaultView: AlbumsPageView;
  initialAlbumId?: string;
  initialView: AlbumsPageView;
  photoSeed?: string;
  photos: AlbumsPagePhoto[];
  totalPhotos: number;
}) {
  const { t } = useI18n();
  // Keep the first seed for the whole visit so later pages continue the same order.
  const [stablePhotoSeed] = useState(photoSeed);
  const [view, setView] = useState(initialView);
  // Masonry is the default. When the justified layout is enabled, it lives in
  // the URL (?layout=justified) so a link keeps it.
  const layout = useSyncExternalStore<PhotoLayout>(
    subscribeToLayout,
    layoutFromUrl,
    () => "masonry",
  );
  const [albumId, setAlbumId] = useState(initialAlbumId);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const initialPhotoKey = photoPageKey(initialAlbumId);
  const [photoPages, setPhotoPages] = useState<Record<string, LoadedPhotoPage>>(
    () => ({
      [initialPhotoKey]: { page: 1, photos, total: totalPhotos },
    }),
  );
  const [loadingKey, setLoadingKey] = useState<string>();
  const [loadErrorKey, setLoadErrorKey] = useState<string>();
  const currentPhotoKey = photoPageKey(albumId);
  const currentPhotoPage = photoPages[currentPhotoKey];
  const filteredPhotos = currentPhotoPage?.photos ?? [];
  const activePhoto =
    activeIndex === null ? undefined : filteredPhotos[activeIndex];

  const loadPhotoPage = useCallback(
    async (nextAlbumId: string | undefined, page: number) => {
      const key = photoPageKey(nextAlbumId);
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(albumPhotoPageSize),
      });

      if (nextAlbumId) {
        params.set("album", nextAlbumId);
      } else if (stablePhotoSeed) {
        params.set("seed", stablePhotoSeed);
      }

      setLoadingKey(key);
      setLoadErrorKey(undefined);

      try {
        const response = await fetch(`/api/album-photos?${params}`);

        if (!response.ok) {
          throw new Error(`Photo request failed with ${response.status}.`);
        }

        const data = (await response.json()) as AlbumPhotosResponse;

        setPhotoPages((currentPages) => {
          const currentPage = currentPages[key];
          const nextPhotos =
            page > 1 && currentPage
              ? [...currentPage.photos, ...data.photos]
              : data.photos;

          return {
            ...currentPages,
            [key]: {
              page: data.page,
              photos: nextPhotos,
              total: data.total,
            },
          };
        });
      } catch {
        setLoadErrorKey(key);
      } finally {
        setLoadingKey((currentKey) =>
          currentKey === key ? undefined : currentKey,
        );
      }
    },
    [stablePhotoSeed],
  );

  const syncFromUrl = useCallback(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedView = params.get("view");
    const nextView =
      requestedView === "albums" || requestedView === "photos"
        ? requestedView
        : defaultView;
    const requestedAlbumId = params.get("album") ?? undefined;
    const nextAlbumId =
      nextView === "photos" &&
      albums.some((album) => album.id === requestedAlbumId)
        ? requestedAlbumId
        : undefined;

    setView(nextView);
    setAlbumId(nextAlbumId);
    setActiveIndex(null);

    if (nextView === "photos" && !photoPages[photoPageKey(nextAlbumId)]) {
      void loadPhotoPage(nextAlbumId, 1);
    }
  }, [albums, defaultView, loadPhotoPage, photoPages]);

  useEffect(() => {
    window.addEventListener("popstate", syncFromUrl);

    return () => window.removeEventListener("popstate", syncFromUrl);
  }, [syncFromUrl]);

  function updateLayout(nextLayout: PhotoLayout) {
    const url = new URL(window.location.href);

    if (nextLayout === "masonry") {
      url.searchParams.delete("layout");
    } else {
      url.searchParams.set("layout", nextLayout);
    }

    window.history.replaceState({}, "", url);
    window.dispatchEvent(new Event(layoutChangeEvent));
    setActiveIndex(null);
  }

  useEffect(() => {
    if (activeIndex === null) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActiveIndex(null);
      }

      if (event.key === "ArrowLeft") {
        setActiveIndex((index) =>
          index === null
            ? index
            : (index - 1 + filteredPhotos.length) % filteredPhotos.length,
        );
      }

      if (event.key === "ArrowRight") {
        setActiveIndex((index) =>
          index === null ? index : (index + 1) % filteredPhotos.length,
        );
      }
    }

    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeIndex, filteredPhotos.length]);

  function updateUrl(nextView: AlbumsPageView, nextAlbumId?: string) {
    const url = new URL(window.location.href);

    if (nextView === defaultView) {
      url.searchParams.delete("view");
    } else {
      url.searchParams.set("view", nextView);
    }

    if (nextView === "photos" && nextAlbumId) {
      url.searchParams.set("album", nextAlbumId);
    } else {
      url.searchParams.delete("album");
    }

    window.history.pushState({}, "", url);
    setView(nextView);
    setAlbumId(nextView === "photos" ? nextAlbumId : undefined);
    setActiveIndex(null);

    if (
      nextView === "photos" &&
      !photoPages[photoPageKey(nextAlbumId)]
    ) {
      void loadPhotoPage(nextAlbumId, 1);
    }
  }

  function showPreviousPhoto() {
    setActiveIndex((index) =>
      index === null
        ? index
        : (index - 1 + filteredPhotos.length) % filteredPhotos.length,
    );
  }

  function showNextPhoto() {
    setActiveIndex((index) =>
      index === null ? index : (index + 1) % filteredPhotos.length,
    );
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h2 className="text-[22px] font-semibold leading-tight text-ink">
          {t("common.albums")}
        </h2>
        <div
          aria-label={t("albums.pageView")}
          className="inline-flex w-fit rounded-full border border-border bg-surface p-0.5 text-xs font-medium shadow-card"
          role="group"
        >
          <ViewButton
            active={view === "photos"}
            label={t("albums.viewPhotos")}
            onClick={() => updateUrl("photos", albumId)}
          />
          <ViewButton
            active={view === "albums"}
            label={t("albums.viewAlbums")}
            onClick={() => updateUrl("albums")}
          />
        </div>

        {justifiedLayoutEnabled && view === "photos" && (
          <div
            aria-label={t("albums.photoLayout")}
            className="inline-flex w-fit rounded-full border border-border bg-surface p-0.5 text-xs font-medium shadow-card"
            role="group"
          >
            <ViewButton
              active={layout === "masonry"}
              label={t("album.viewMasonry")}
              onClick={() => updateLayout("masonry")}
            />
            <ViewButton
              active={layout === "justified"}
              label={t("album.viewJustified")}
              onClick={() => updateLayout("justified")}
            />
          </div>
        )}

        <Link
          className="ml-auto inline-flex h-9 items-center gap-2 rounded-[7px] border border-border-strong bg-surface px-3 text-xs font-medium text-ink transition hover:bg-hover"
          href="/albums"
        >
          {t("common.viewAll")}
          <ArrowRight aria-hidden="true" size={14} strokeWidth={1.8} />
        </Link>
      </div>

      {view === "albums" ? (
        <div className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-4">
          {(albumCards ?? albums).map((album) => (
            <AlbumCard album={album} key={album.id} />
          ))}
        </div>
      ) : (
        <>
          <div className="mb-6 w-full border-b border-border pb-4">
            <div
              aria-label={t("albums.filterByAlbum")}
              className="flex w-full flex-wrap gap-1.5"
              role="group"
            >
              <FilterButton
                active={!albumId}
                count={photos.length}
                label={t("albums.allPhotos")}
                onClick={() => updateUrl("photos")}
              />
              {albums.map((album) => (
                <FilterButton
                  active={albumId === album.id}
                  count={album.count}
                  key={album.id}
                  label={album.title}
                  onClick={() => updateUrl("photos", album.id)}
                />
              ))}
            </div>
          </div>

          {layout === "justified" ? (
            <JustifiedGallery
              onOpenPhoto={setActiveIndex}
              photos={filteredPhotos}
              showAlbumCaption={!albumId}
            />
          ) : (
            <BalancedMasonry
              onOpenPhoto={setActiveIndex}
              photos={filteredPhotos}
              showAlbumCaption={!albumId}
            />
          )}

          {loadingKey === currentPhotoKey && filteredPhotos.length === 0 && (
            <p className="py-12 text-center text-sm text-muted">
              {t("albums.loadingPhotos")}
            </p>
          )}

          {loadErrorKey === currentPhotoKey && filteredPhotos.length === 0 && (
            <div className="py-10 text-center">
              <p className="text-sm text-muted">{t("albums.loadError")}</p>
              <button
                className="mt-4 h-9 cursor-pointer rounded-[7px] border border-border-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-hover"
                onClick={() => void loadPhotoPage(albumId, 1)}
                type="button"
              >
                {t("albums.tryAgain")}
              </button>
            </div>
          )}

          {currentPhotoPage &&
            currentPhotoPage.photos.length < currentPhotoPage.total && (
              <div className="mt-6 flex min-h-12 items-center justify-center">
                {loadErrorKey === currentPhotoKey ? (
                <button
                  className="h-9 cursor-pointer rounded-[7px] border border-border-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-hover"
                  onClick={() =>
                    void loadPhotoPage(albumId, currentPhotoPage.page + 1)
                  }
                  type="button"
                >
                  {t("albums.tryAgain")}
                </button>
                ) : loadingKey === currentPhotoKey ? (
                  <p className="text-sm text-muted" role="status">
                    {t("albums.loadingPhotos")}
                  </p>
                ) : (
                  <AutoLoadSentinel
                    onVisible={() =>
                      void loadPhotoPage(albumId, currentPhotoPage.page + 1)
                    }
                  />
                )}
              </div>
            )}
        </>
      )}

      {activePhoto && (
        <div className="fixed inset-0 z-50 bg-black text-white">
          <div className="absolute inset-0">
            <Image
              alt={activePhoto.title}
              className="object-contain"
              fill
              priority
              sizes="100vw"
              src={activePhoto.src}
            />
          </div>

          <div className="absolute left-5 top-5 max-w-[calc(100%-6rem)] rounded-full bg-black/50 px-4 py-2 text-sm text-white/80 backdrop-blur-md">
            {activePhoto.albumTitle}
          </div>
          <button
            aria-label={t("album.closeSlideshow")}
            className={`absolute right-5 top-5 size-11 ${overlayIconButton}`}
            onClick={() => setActiveIndex(null)}
            type="button"
          >
            <X aria-hidden="true" size={22} strokeWidth={1.8} />
          </button>

          {filteredPhotos.length > 1 && (
            <>
              <button
                aria-label={t("album.previousImage")}
                className={`absolute left-5 top-1/2 size-12 -translate-y-1/2 ${overlayIconButton}`}
                onClick={showPreviousPhoto}
                type="button"
              >
                <ChevronLeft aria-hidden="true" size={28} strokeWidth={1.7} />
              </button>
              <button
                aria-label={t("album.nextImage")}
                className={`absolute right-5 top-1/2 size-12 -translate-y-1/2 ${overlayIconButton}`}
                onClick={showNextPhoto}
                type="button"
              >
                <ChevronRight aria-hidden="true" size={28} strokeWidth={1.7} />
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}

function photoPageKey(albumId?: string) {
  return albumId ?? "__all__";
}

function AutoLoadSentinel({ onVisible }: { onVisible: () => void }) {
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sentinel = sentinelRef.current;

    if (!sentinel) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) {
          return;
        }

        observer.disconnect();
        onVisible();
      },
      { rootMargin: "600px 0px" },
    );

    observer.observe(sentinel);

    return () => observer.disconnect();
  }, [onVisible]);

  return <div aria-hidden="true" className="h-px w-full" ref={sentinelRef} />;
}

function ViewButton({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-pressed={active}
      className={`h-8 cursor-pointer rounded-full px-3 transition ${
        active ? "bg-chip text-ink" : "text-muted hover:bg-hover hover:text-ink"
      }`}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

function BalancedMasonry({
  onOpenPhoto,
  photos,
  showAlbumCaption,
}: {
  onOpenPhoto: (index: number) => void;
  photos: AlbumsPagePhoto[];
  showAlbumCaption: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const columnCount = useMasonryColumnCount(containerRef, photos.length);
  const columns = useMemo(() => {
    const nextColumns: Array<
      Array<{ index: number; photo: AlbumsPagePhoto }>
    > = Array.from({ length: columnCount }, () => []);
    const columnHeights = Array.from({ length: columnCount }, () => 0);

    photos.forEach((photo, index) => {
      const shortestColumnHeight = Math.min(...columnHeights);
      const shortestColumnIndex = columnHeights.indexOf(shortestColumnHeight);
      const aspectRatio =
        photo.width && photo.height ? photo.width / photo.height : 4 / 3;

      nextColumns[shortestColumnIndex].push({ index, photo });
      columnHeights[shortestColumnIndex] += 1 / aspectRatio;
    });

    return nextColumns;
  }, [columnCount, photos]);

  return (
    <div className="flex w-full items-start gap-1" ref={containerRef}>
      {columns.map((column, columnIndex) => (
        <div className="flex min-w-0 flex-1 flex-col gap-1" key={columnIndex}>
          {column.map(({ index, photo }) => (
            <button
              className="group relative block w-full cursor-pointer overflow-hidden rounded-[12px] bg-media text-left [contain:content]"
              key={photo.id}
              onClick={() => onOpenPhoto(index)}
              type="button"
            >
              {/* Native dimensions preserve each thumbnail's masonry aspect ratio. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={photo.title}
                className="block h-auto w-full"
                height={photo.height}
                loading="lazy"
                src={photo.thumbSrc}
                width={photo.width}
              />
              {/* Pexels-style hover: thin dark strips at top and bottom, middle stays bright. */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(0,0,0,0.1),rgba(0,0,0,0)_20%,rgba(0,0,0,0)_80%,rgba(0,0,0,0.3))] opacity-0 transition-opacity duration-100 ease-linear group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
              />
              {showAlbumCaption && (
                <span className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-3 px-4 pb-3 text-sm font-medium text-white opacity-0 transition-[transform,opacity] duration-[250ms] group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100">
                  {photo.albumTitle}
                </span>
              )}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

function useMasonryColumnCount(
  containerRef: RefObject<HTMLDivElement | null>,
  photoCount: number,
) {
  const [columnCount, setColumnCount] = useState(() =>
    Math.max(1, Math.min(3, photoCount)),
  );

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }
    const masonryContainer = container;

    function updateColumnCount(width: number) {
      const responsiveColumnCount =
        width >= 1020 ? 3 : width >= 540 ? 2 : 1;

      setColumnCount(Math.max(1, Math.min(responsiveColumnCount, photoCount)));
    }

    const observer = new ResizeObserver(([entry]) => {
      updateColumnCount(entry.contentRect.width);
    });

    function onWindowResize() {
      updateColumnCount(masonryContainer.getBoundingClientRect().width);
    }

    observer.observe(masonryContainer);
    window.addEventListener("resize", onWindowResize);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onWindowResize);
    };
  }, [containerRef, photoCount]);

  return columnCount;
}

function FilterButton({
  active,
  count,
  label,
  onClick,
}: {
  active: boolean;
  count: number;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-pressed={active}
      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition ${
        active
          ? "border-ink bg-ink text-page"
          : "border-border bg-surface text-muted hover:border-border-strong hover:text-ink"
      }`}
      onClick={onClick}
      type="button"
    >
      <span>{label}</span>
      <span className={`text-[11px] ${active ? "text-page/65" : "text-faint"}`}>
        {count}
      </span>
    </button>
  );
}
