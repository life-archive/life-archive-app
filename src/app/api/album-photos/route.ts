import { tryOpenArchive } from "@/lib/life";

import { getArchivePathForRequest } from "../../archiveSelection";
import {
  albumPhotoPageSize,
  getAlbumPhotos,
  isValidPhotoSeed,
} from "../../albums/albumPhotos";

const maximumPageSize = 60;

export async function GET(request: Request) {
  const archiveResult = await tryOpenArchive(getArchivePathForRequest(request));

  if (!archiveResult.ok) {
    return Response.json(
      { error: "The archive could not be opened." },
      { status: 503 },
    );
  }

  const url = new URL(request.url);
  const albumId = url.searchParams.get("album")?.trim() || undefined;
  const requestedSeed = url.searchParams.get("seed");
  const shuffleSeed = isValidPhotoSeed(requestedSeed)
    ? requestedSeed
    : undefined;
  const page = boundedInteger(url.searchParams.get("page"), 1, 1, 100_000);
  const pageSize = boundedInteger(
    url.searchParams.get("pageSize"),
    albumPhotoPageSize,
    1,
    maximumPageSize,
  );
  const albums = archiveResult.archive.getAlbums();

  if (albumId && !albums.some((album) => album.id === albumId)) {
    return Response.json({ error: "Album not found." }, { status: 404 });
  }

  const allPhotos = getAlbumPhotos(albums, albumId, shuffleSeed);
  const start = (page - 1) * pageSize;
  const photos = allPhotos.slice(start, start + pageSize);

  return Response.json({
    hasMore: start + photos.length < allPhotos.length,
    page,
    pageSize,
    photos,
    total: allPhotos.length,
  });
}

function boundedInteger(
  value: string | null,
  fallback: number,
  minimum: number,
  maximum: number,
) {
  const parsed = Number.parseInt(value ?? "", 10);

  return Number.isFinite(parsed)
    ? Math.max(minimum, Math.min(maximum, parsed))
    : fallback;
}
