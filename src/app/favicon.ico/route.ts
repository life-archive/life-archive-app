// Browsers and crawlers probe /favicon.ico directly, so serve the same
// per-archive icon as /icon instead of returning a 404.
export { GET } from "../icon/route";
