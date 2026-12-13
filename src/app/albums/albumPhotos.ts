import type { LafAlbum, LafAlbumFile } from "@/lib/life";

export const albumPhotoPageSize = 32;

const imageExtensions = new Set(["gif", "jpg", "jpeg", "png", "svg", "webp"]);
const thumbnailExtensions = new Set(["jpg", "jpeg", "png", "webp"]);

export type AlbumsPagePhoto = {
  albumId: string;
  albumTitle: string;
  id: string;
  src: string;
  thumbSrc: string;
  title: string;
  width?: number;
  height?: number;
};

export function getAlbumPhotos(
  albums: LafAlbum[],
  albumId?: string,
  shuffleSeed?: string,
) {
  const selectedAlbums = albumId
    ? albums.filter((album) => album.id === albumId)
    : albums;

  const photos = selectedAlbums.flatMap((album) =>
    album.files.filter(isImageFile).map((file) => ({
      albumId: album.id,
      albumTitle: album.title,
      id: `${album.id}:${file.id}`,
      src: albumFileSrc(file),
      thumbSrc: albumPreviewSrc(file, 960),
      title: `${album.title} photo: ${humanizeFilename(file.filename)}`,
      width: file.width,
      height: file.height,
    })),
  );

  // A single album keeps its own order; only the mixed all-albums view shuffles.
  return albumId || !shuffleSeed ? photos : shuffleWithSeed(photos, shuffleSeed);
}

export function isValidPhotoSeed(
  value: string | null | undefined,
): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(value);
}

// The same seed always gives the same order, so paged requests stay consistent
// with the first page the server rendered.
function shuffleWithSeed<T>(items: T[], seed: string) {
  const random = seededRandom(seed);
  const shuffled = [...items];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));

    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex],
      shuffled[index],
    ];
  }

  return shuffled;
}

// FNV-1a hash of the seed string feeding a mulberry32 generator.
function seededRandom(seed: string) {
  let hash = 2166136261;

  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  let state = hash >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function isImageFile(file: LafAlbumFile) {
  return imageExtensions.has(file.extension);
}

function albumFileSrc(file: LafAlbumFile) {
  return `/life-albums/${file.relativePath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

function albumThumbnailSrc(file: LafAlbumFile, width: number) {
  return `/life-album-thumbs/${width}/${file.relativePath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

function albumPreviewSrc(file: LafAlbumFile, width: number) {
  return thumbnailExtensions.has(file.extension)
    ? albumThumbnailSrc(file, width)
    : albumFileSrc(file);
}

function humanizeFilename(filename: string) {
  return filename
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
