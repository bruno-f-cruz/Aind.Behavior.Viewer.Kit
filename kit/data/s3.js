// Public S3 reads from the browser: listing, and fetching a set of files.

const enc = (key) => key.split("/").map(encodeURIComponent).join("/");

export function parseS3(location) {
  const m = String(location).trim().match(/^s3:\/\/([^/]+)\/(.+?)\/*$/);
  if (!m) throw new Error(`Not an s3:// location: ${location}`);
  return { bucket: m[1], key: m[2], base: `https://${m[1]}.s3.amazonaws.com/` };
}

/** Every key under `prefix` (ListObjectsV2, following continuation tokens). */
export async function listKeys(bucket, prefix, init = {}) {
  const base = `https://${bucket}.s3.amazonaws.com/`;
  const keys = [];
  let token = null;
  do {
    const url = `${base}?list-type=2&prefix=${encodeURIComponent(prefix)}` + (token ? `&continuation-token=${encodeURIComponent(token)}` : "");
    const response = await fetch(url, init);
    if (!response.ok) throw new Error(`S3 listing of ${prefix}: HTTP ${response.status}`);
    const xml = new DOMParser().parseFromString(await response.text(), "application/xml");
    keys.push(...[...xml.getElementsByTagName("Key")].map((k) => k.textContent));
    token = xml.getElementsByTagName("NextContinuationToken")[0]?.textContent ?? null;
  } while (token);
  return keys;
}

/**
 * Fetch the files of one folder that match `wanted` (a RegExp on the path
 * relative to the folder). Paths in `known` are requested at once, before the
 * listing returns; the listing then adds whatever else matches and drops known
 * paths that do not exist. Resolves to {relativePath: Uint8Array}.
 */
export async function fetchFolder(location, { wanted, known = [], priority = "high" } = {}) {
  const { bucket, key, base } = parseS3(location);
  const prefix = key.endsWith("/") ? key : `${key}/`;
  const get = (rel) =>
    fetch(base + enc(prefix + rel), { priority }).then((r) => (r.ok ? r.arrayBuffer().then((b) => new Uint8Array(b)) : null));
  const files = Object.fromEntries(known.map((rel) => [rel, get(rel)]));
  const listed = (await listKeys(bucket, prefix, { priority }))
    .map((k) => k.slice(prefix.length))
    .filter((rel) => !wanted || wanted.test(rel));
  if (!listed.length) throw new Error(`No matching files under ${location}`);
  for (const rel of listed) files[rel] ??= get(rel);
  const entries = await Promise.all(listed.map(async (rel) => [rel, await files[rel]]));
  return Object.fromEntries(entries.filter(([, bytes]) => bytes));
}

/** The ArrayBuffers behind a {path: Uint8Array} map, for postMessage transfer. */
export const buffersOf = (files) => [...new Set(Object.values(files).map((b) => b.buffer))];
