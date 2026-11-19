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

export function getAlbumPhotos(albums: LafAlbum[], albumId?: string) {
  const selectedAlbums = albumId
    ? albums.filter((album) => album.id === albumId)
    : albums;

  return selectedAlbums.flatMap((album) =>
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
