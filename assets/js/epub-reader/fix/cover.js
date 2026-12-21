import { readBook, dirOf, serialize } from "./book.js";
import { extract, readText, writeZip } from "./zip.js";

const OPF = "http://www.idpf.org/2007/opf";
const JPEG = "image/jpeg";
const QUALITY = 0.85;

export const DEFAULT_FRAME = { width: 1600, height: 2400 };

export async function inspect(bytes) {
  const book = await readBook(bytes);
  const cover = findCover(book);
  if (!cover) {
    return {
      book,
      cover: null,
      frame: { ...DEFAULT_FRAME },
      facts: { version: book.version, spineCount: book.spine.length, title: titleOf(book) },
    };
  }

  const entry = book.entries.get(cover.item.path);
  if (!entry) {
    throw new Error(`The package names ${cover.item.href} as the cover, but that file is not in the archive.`);
  }

  const data = await extract(bytes, entry);
  const size = imageSize(data);
  const frame = size.width && size.height ? size : { ...DEFAULT_FRAME };

  return {
    book,
    cover,
    frame,
    facts: {
      version: book.version,
      spineCount: book.spine.length,
      title: titleOf(book),
      path: cover.item.path,
      href: cover.item.href,
      data,
      mediaType: cover.item.mediaType,
      bytes: data.length,
      width: size.width,
      height: size.height,
      rule: cover.rule,
      svg: cover.item.mediaType === "image/svg+xml",
    },
  };
}

export function findCover(book) {
  const items = [...book.manifest.values()];
  const image = (item) => item.mediaType.startsWith("image/");

  const declared = items.find((item) => item.properties.includes("cover-image"));
  if (declared) return { item: declared, rule: "cover-image" };

  const metaId = [...book.opfDoc.getElementsByTagName("meta")]
    .filter((meta) => (meta.getAttribute("name") ?? "").toLowerCase() === "cover")
    .map((meta) => meta.getAttribute("content"))
    .find(Boolean);
  if (metaId) {
    const named = items.find((item) => item.id === metaId);
    if (named) return { item: named, rule: "meta" };
  }

  const byName = items.find(
    (item) =>
      image(item) &&
      (item.id.toLowerCase().includes("cover") || (item.href.split("/").pop() ?? "").toLowerCase().includes("cover")),
  );
  if (byName) return { item: byName, rule: "name" };

  const first = items.find(image);
  if (first) return { item: first, rule: "first-image" };

  return null;
}

function titleOf(book) {
  for (const tag of ["title", "dc:title"]) {
    const node = book.opfDoc.getElementsByTagName(tag)[0];
    const text = node?.textContent?.replace(/\s+/g, " ").trim();
    if (text) return text;
  }
  return "";
}

export async function fitPicture(blob, frame) {
  const source = await decode(blob);
  const canvas = makeCanvas(frame.width, frame.height);
  const context = canvas.getContext("2d");

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, frame.width, frame.height);

  const scale = Math.max(frame.width / source.width, frame.height / source.height);
  const width = source.width * scale;
  const height = source.height * scale;
  context.drawImage(source.image, (frame.width - width) / 2, (frame.height - height) / 2, width, height);

  const out = await encode(canvas, JPEG, QUALITY);
  return { bytes: out, source: { width: source.width, height: source.height } };
}

async function decode(blob) {

  try {
    const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
    if (bitmap.width && bitmap.height) return { image: bitmap, width: bitmap.width, height: bitmap.height };
  } catch {

  }

  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.decoding = "async";
    await new Promise((ok, no) => {
      image.onload = ok;
      image.onerror = () => no(new Error("This file is not an image the browser can read."));
      image.src = url;
    });
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height) throw new Error("This image has no pixels to draw.");
    return { image, width, height };
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

function makeCanvas(width, height) {
  if (typeof OffscreenCanvas === "function") return new OffscreenCanvas(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function encode(canvas, type, quality) {
  const blob =
    typeof canvas.convertToBlob === "function"
      ? await canvas.convertToBlob({ type, quality })
      : await new Promise((ok) => canvas.toBlob(ok, type, quality));
  if (!blob) throw new Error("The browser could not encode the picture.");
  return new Uint8Array(await blob.arrayBuffer());
}

export async function setCover(bytes, picture, { name = "book.epub" } = {}) {
  const book = await readBook(bytes);
  const cover = findCover(book);

  const replacing = cover && cover.item.mediaType === JPEG;
  const oldName = cover?.item.href.split("/").pop() ?? "";
  const coverPath = replacing
    ? cover.item.path
    : uniquePath(book, cover ? dirOf(cover.item.path) : book.base, "cover.jpg");
  const coverName = coverPath.split("/").pop();

  const opf = book.opfDoc;
  let rewrites = 0;

  if (!replacing) {
    const href = relativeTo(book.base, coverPath);
    const id = uniqueId(book, "cover-image");
    const manifest = opf.getElementsByTagName("manifest")[0];
    if (!manifest) throw new Error("The package has no manifest, so there is nowhere to declare a cover.");

    if (cover) {

      const properties = cover.item.properties.filter((property) => property !== "cover-image");
      if (properties.length) cover.item.node.setAttribute("properties", properties.join(" "));
      else cover.item.node.removeAttribute("properties");
    }

    const item = opf.createElementNS(OPF, "item");
    item.setAttribute("id", id);
    item.setAttribute("href", href);
    item.setAttribute("media-type", JPEG);
    item.setAttribute("properties", "cover-image");
    manifest.appendChild(item);

    const metadata = opf.getElementsByTagName("metadata")[0];
    const existing = [...opf.getElementsByTagName("meta")].find(
      (meta) => (meta.getAttribute("name") ?? "").toLowerCase() === "cover",
    );
    if (existing) existing.setAttribute("content", id);
    else if (metadata) {
      const meta = opf.createElementNS(OPF, "meta");
      meta.setAttribute("name", "cover");
      meta.setAttribute("content", id);
      metadata.appendChild(meta);
    }
  }

  stampModified(opf);

  const files = [];
  const touched = new Set([book.opfPath, coverPath]);

  for (const [entryName, entry] of book.entries) {
    if (entryName === "mimetype") continue;

    if (entryName === book.opfPath) {
      files.push({ name: entryName, data: withDeclaration(serialize(opf)) });
      continue;
    }

    if (entryName === coverPath) {
      files.push({ name: entryName, data: picture });
      continue;
    }

    const data = await extract(bytes, entry);

    if (!replacing && oldName && /xhtml|html|css/i.test(entryName)) {
      const text = new TextDecoder("utf-8").decode(data);
      if (text.includes(oldName)) {
        rewrites += 1;
        touched.add(entryName);
        files.push({ name: entryName, data: text.split(oldName).join(coverName) });
        continue;
      }
    }

    files.push({ name: entryName, data });
  }

  if (!replacing) files.push({ name: coverPath, data: picture });

  files.unshift({ name: "mimetype", data: "application/epub+zip", store: true });

  const written = await writeZip(files);
  const summary = {
    added: !replacing,
    rewrites,
    coverPath,
    mediaType: JPEG,
    bytesBefore: bytes.length,
    bytesAfter: written.length,
    modified: modifiedStamp(opf),
  };

  await verify(bytes, written, { coverPath, picture, touched, added: !replacing });

  return { name: outputName(name), bytes: written, summary };
}

async function verify(before, after, { coverPath, picture, touched, added }) {
  const was = await readBook(before);
  const now = await readBook(after);

  if (now.entries.size !== was.entries.size + (added ? 1 : 0)) {
    throw new Error(`The archive came back with ${now.entries.size} entries, not ${was.entries.size + (added ? 1 : 0)}.`);
  }

  const mimetype = now.entries.get("mimetype");
  if (!mimetype || mimetype.method !== 0) throw new Error("The mimetype entry is not the stored first entry.");
  if ((await readText(after, mimetype)).trim() !== "application/epub+zip") {
    throw new Error("The mimetype entry does not say application/epub+zip.");
  }

  for (const [entryName, entry] of was.entries) {
    if (entryName === "mimetype" || touched.has(entryName)) continue;
    const entryNow = now.entries.get(entryName);
    if (!entryNow) throw new Error(`${entryName} is missing from the book that came out.`);
    if (!sameBytes(await extract(before, entry), await extract(after, entryNow))) {
      throw new Error(`${entryName} changed, and only the cover and the package were meant to.`);
    }
  }

  const coverNow = now.entries.get(coverPath);
  if (!coverNow) throw new Error("The new cover is not in the book that came out.");
  if (!sameBytes(await extract(after, coverNow), picture)) throw new Error("The cover in the book is not the picture that was written.");

  const found = findCover(now);
  if (!found || found.item.path !== coverPath) {
    throw new Error("The book came out with its cover declared somewhere other than the picture that was written.");
  }
}

function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  for (let at = 0; at < a.length; at += 1) if (a[at] !== b[at]) return false;
  return true;
}

function outputName(name) {
  return `${name.replace(/\.epub$/i, "")}-cover.epub`;
}

function uniquePath(book, dir, base) {
  const stem = base.replace(/\.[^.]+$/, "");
  const extension = base.slice(stem.length);
  for (let n = 1; n < 100; n += 1) {
    const name = n === 1 ? base : `${stem}-${n}${extension}`;
    const path = dir ? `${dir}/${name}` : name;
    if (!book.entries.has(path)) return path;
  }
  throw new Error("There is no free name left for the new cover.");
}

function uniqueId(book, base) {
  for (let n = 1; n < 100; n += 1) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (!book.manifest.has(id)) return id;
  }
  throw new Error("There is no free id left for the new cover.");
}

function relativeTo(fromDir, toPath) {
  const from = fromDir ? fromDir.split("/") : [];
  const to = toPath.split("/");
  let at = 0;
  while (at < from.length && at < to.length && from[at] === to[at]) at += 1;
  return [...from.slice(at).map(() => ".."), ...to.slice(at)].join("/");
}

function modifiedStamp(opf) {
  return (
    [...opf.getElementsByTagName("meta")].find((meta) => meta.getAttribute("property") === "dcterms:modified")
      ?.textContent ?? ""
  );
}

function stampModified(opf) {
  const metadata = opf.getElementsByTagName("metadata")[0];
  if (!metadata) return;
  const stamp = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const existing = [...opf.getElementsByTagName("meta")].find(
    (meta) => meta.getAttribute("property") === "dcterms:modified",
  );
  if (existing) {
    existing.textContent = stamp;
    return;
  }
  const meta = opf.createElementNS(OPF, "meta");
  meta.setAttribute("property", "dcterms:modified");
  meta.textContent = stamp;
  metadata.appendChild(meta);
}

function withDeclaration(xml) {

  const body = xml.replace(/^\s*<\?xml[^>]*\?>\s*/i, "");
  return `<?xml version="1.0" encoding="utf-8"?>\n${body}`;
}

export function imageSize(bytes) {
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }

  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let at = 2;
    while (at + 9 < bytes.length) {
      if (bytes[at] !== 0xff) {
        at += 1;
        continue;
      }
      const marker = bytes[at + 1];
      const length = (bytes[at + 2] << 8) | bytes[at + 3];
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: (bytes[at + 5] << 8) | bytes[at + 6], width: (bytes[at + 7] << 8) | bytes[at + 8] };
      }
      at += 2 + length;
    }
    return { width: 0, height: 0 };
  }

  if (bytes.length > 10 && new TextDecoder().decode(bytes.subarray(0, 3)) === "GIF") {
    return { width: bytes[6] | (bytes[7] << 8), height: bytes[8] | (bytes[9] << 8) };
  }

  return { width: 0, height: 0 };
}
