"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type JustifiedPhoto = {
  albumTitle?: string;
  height?: number;
  id: string;
  thumbSrc: string;
  title: string;
  width?: number;
};

type RowItem = {
  aspectRatio: number;
  index: number;
  photo: JustifiedPhoto;
};

type Row = {
  height: number;
  items: Array<RowItem & { width: number }>;
};

// The justified layout is built but switched off for now: no toggle is shown and
// Masonry is the only layout. Set to true to bring back the Masonry / Justified
// switch on the home page and the album page (Masonry stays the default).
export const justifiedLayoutEnabled = false;

// Space between photos, in pixels (both between rows and inside a row).
const gap = 4;

// A row may be this much taller or shorter than the target height (0.2 = ±20%).
const rowHeightTolerance = 0.2;

function targetRowHeight(containerWidth: number) {
  if (containerWidth >= 1100) {
    return 360;
  }

  if (containerWidth >= 700) {
    return 300;
  }

  return 200;
}

/**
 * Packs photos into rows of equal height that exactly fill the container width
 * (the Google Photos look). Photos keep their aspect ratio; nothing is cropped
 * except by sub-pixel rounding.
 *
 * Each row aims for the target height, give or take rowHeightTolerance. Photos
 * are added until the row's height drops into that band, then the row closes.
 * If adding a photo would push the row below the band, the row closes on
 * whichever choice (with or without it) lands closer to the target. The last
 * row stays at the target height instead of stretching to fill the width.
 *
 * Very wide photos (panoramas) get a full row to themselves. Mixed into a row
 * with portraits they would force that row far below the band. A panorama that
 * arrives mid-row waits until the row in progress closes, so it moves down by
 * at most one row.
 */
function buildRows(
  photos: JustifiedPhoto[],
  containerWidth: number,
  targetHeight: number,
): Row[] {
  const rows: Row[] = [];
  let current: RowItem[] = [];
  let aspectSum = 0;
  const pendingPanoramas: RowItem[] = [];
  const minHeight = targetHeight * (1 - rowHeightTolerance);
  const maxHeight = targetHeight * (1 + rowHeightTolerance);
  // A photo this wide fills a whole row at no more than the tallest allowed row.
  const panoramaAspectRatio = containerWidth / maxHeight;

  function heightFor(sum: number, count: number) {
    return (containerWidth - gap * (count - 1)) / sum;
  }

  function flushPanoramas() {
    pendingPanoramas.splice(0).forEach((item) => {
      const height = containerWidth / item.aspectRatio;

      rows.push({ height, items: [{ ...item, width: containerWidth }] });
    });
  }

  function flush(height: number) {
    rows.push({
      height,
      items: current.map((item) => ({
        ...item,
        width: item.aspectRatio * height,
      })),
    });
    current = [];
    aspectSum = 0;
    flushPanoramas();
  }

  photos.forEach((photo, index) => {
    const aspectRatio =
      photo.width && photo.height ? photo.width / photo.height : 4 / 3;
    const item: RowItem = { aspectRatio, index, photo };

    if (aspectRatio >= panoramaAspectRatio) {
      pendingPanoramas.push(item);

      if (current.length === 0) {
        flushPanoramas();
      }

      return;
    }

    const nextSum = aspectSum + aspectRatio;
    const nextHeight = heightFor(nextSum, current.length + 1);

    // Still taller than the band with this photo: keep filling the row.
    if (nextHeight > maxHeight) {
      current.push(item);
      aspectSum = nextSum;
      return;
    }

    // Inside the band: this photo completes the row.
    if (nextHeight >= minHeight) {
      current.push(item);
      aspectSum = nextSum;
      flush(nextHeight);
      return;
    }

    // Too short with this photo. Close on whichever choice is nearer the target.
    if (
      current.length > 0 &&
      Math.abs(heightFor(aspectSum, current.length) - targetHeight) <
        Math.abs(nextHeight - targetHeight)
    ) {
      flush(heightFor(aspectSum, current.length));
      current = [item];
      aspectSum = aspectRatio;
      return;
    }

    current.push(item);
    aspectSum = nextSum;
    flush(nextHeight);
  });

  if (current.length > 0) {
    flush(Math.min(targetHeight, heightFor(aspectSum, current.length)));
  }

  flushPanoramas();

  return rows;
}

export function JustifiedGallery({
  onOpenPhoto,
  photos,
  showAlbumCaption = false,
}: {
  onOpenPhoto: (index: number) => void;
  photos: JustifiedPhoto[];
  showAlbumCaption?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    setContainerWidth(Math.floor(container.getBoundingClientRect().width));

    const observer = new ResizeObserver(([entry]) => {
      setContainerWidth(Math.floor(entry.contentRect.width));
    });

    observer.observe(container);

    return () => observer.disconnect();
  }, []);

  const rows = useMemo(
    () =>
      containerWidth > 0
        ? buildRows(photos, containerWidth, targetRowHeight(containerWidth))
        : [],
    [containerWidth, photos],
  );

  return (
    <div className="flex w-full flex-col gap-1" ref={containerRef}>
      {rows.map((row) => (
        <div className="flex gap-1" key={row.items[0].photo.id}>
          {row.items.map(({ index, photo, width }) => (
            <button
              className="group relative block shrink-0 cursor-pointer overflow-hidden rounded-[8px] bg-media text-left [contain:content]"
              key={photo.id}
              onClick={() => onOpenPhoto(index)}
              style={{ height: row.height, width }}
              type="button"
            >
              {/* Thumbnails are cached by the archive; native sizing keeps the aspect ratio accurate. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={photo.title}
                className="block h-full w-full object-cover"
                height={photo.height}
                loading="lazy"
                src={photo.thumbSrc}
                width={photo.width}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(0,0,0,0.1),rgba(0,0,0,0)_20%,rgba(0,0,0,0)_80%,rgba(0,0,0,0.3))] opacity-0 transition-opacity duration-100 ease-linear group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
              />
              {showAlbumCaption && photo.albumTitle && (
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
