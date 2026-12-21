import { open, readText } from "./zip.js";

const OPS = "http://www.idpf.org/2007/ops";

export async function readBook(bytes) {
  const entries = open(bytes);

  const mimetype = entries.get("mimetype");
  if (!mimetype) throw new Error("No mimetype entry: this is a zip, but it is not an EPUB.");
  const declared = (await readText(bytes, mimetype)).trim();
  if (declared !== "application/epub+zip") {
    throw new Error(`The mimetype entry says "${declared}", not "application/epub+zip".`);
  }

  const containerEntry = entries.get("META-INF/container.xml");
  if (!containerEntry) throw new Error("No META-INF/container.xml: there is no package to follow.");
  const containerDoc = parseXml(await readText(bytes, containerEntry), "container.xml");
  const opfPath = containerDoc.getElementsByTagName("rootfile")[0]?.getAttribute("full-path");
  if (!opfPath) throw new Error("container.xml names no rootfile.");

  const opfEntry = entries.get(opfPath);
  if (!opfEntry) throw new Error(`The package ${opfPath} is missing from the zip.`);
  const opfDoc = parseXml(await readText(bytes, opfEntry), opfPath);

  const version = opfDoc.getElementsByTagName("package")[0]?.getAttribute("version") ?? "unknown";
  const base = dirOf(opfPath);

  const manifest = new Map();
  for (const item of opfDoc.getElementsByTagName("item")) {
    const id = item.getAttribute("id");
    const href = item.getAttribute("href");
    if (!id || !href) continue;
    manifest.set(id, {
      id,
      href,
      path: resolvePath(base, href),
      mediaType: item.getAttribute("media-type") ?? "",
      properties: (item.getAttribute("properties") ?? "").split(/\s+/).filter(Boolean),
      node: item,
    });
  }

  const spineElement = opfDoc.getElementsByTagName("spine")[0];
  const spine = [];
  for (const ref of opfDoc.getElementsByTagName("itemref")) {
    const item = manifest.get(ref.getAttribute("idref"));
    if (item) spine.push({ path: item.path, item, node: ref });
  }

  const ncxId = spineElement?.getAttribute("toc");
  const navItem = [...manifest.values()].find((item) => item.properties.includes("nav")) ?? null;
  const ncxItem =
    manifest.get(ncxId) ??
    [...manifest.values()].find((item) => item.mediaType.includes("dtbncx")) ??
    null;

  const toc = navItem
    ? await tocFromNav(bytes, entries, navItem)
    : ncxItem
      ? await tocFromNcx(bytes, entries, ncxItem)
      : { entries: [], pages: 0, doc: null };

  const layout = [...opfDoc.getElementsByTagName("meta")]
    .filter((meta) => meta.getAttribute("property") === "rendition:layout")
    .map((meta) => meta.textContent?.trim())
    .find(Boolean);

  return {
    bytes,
    entries,
    opfPath,
    opfDoc,
    version,
    base,
    manifest,
    spine,
    spinePaths: spine.map((entry) => entry.path),
    navItem,
    ncxItem,
    toc,
    encrypted: entries.has("META-INF/encryption.xml"),
    layout: layout ?? "reflowable",
  };
}

async function tocFromNav(bytes, entries, navItem) {
  const entry = entries.get(navItem.path);
  if (!entry) return { entries: [], pages: 0, doc: null };

  const doc = parseXml(await readText(bytes, entry), navItem.path);
  const navs = [...doc.getElementsByTagName("nav")];
  const tocNav = navs.find((nav) => typeOf(nav) === "toc") ?? navs[0];
  const pageNav = navs.find((nav) => typeOf(nav) === "page-list");

  const links = tocNav ? [...tocNav.getElementsByTagName("a")] : [];
  return {
    entries: links.map((link) => ({
      label: collapse(link.textContent),
      ...splitHref(navItem.path, link.getAttribute("href") ?? ""),
    })),
    pages: pageNav ? pageNav.getElementsByTagName("a").length : 0,
    doc,
    basePath: navItem.path,
  };
}

async function tocFromNcx(bytes, entries, ncxItem) {
  const entry = entries.get(ncxItem.path);
  if (!entry) return { entries: [], pages: 0, doc: null };

  const doc = parseXml(await readText(bytes, entry), ncxItem.path);
  const points = [...doc.getElementsByTagName("navPoint")];
  return {
    entries: points.map((point) => {
      const label = point.getElementsByTagName("text")[0]?.textContent ?? "";
      const src = point.getElementsByTagName("content")[0]?.getAttribute("src") ?? "";
      return { label: collapse(label), ...splitHref(ncxItem.path, src) };
    }),
    pages: doc.getElementsByTagName("pageTarget").length,
    doc,
    basePath: ncxItem.path,
  };
}

function typeOf(element) {
  return element.getAttributeNS(OPS, "type") ?? element.getAttribute("epub:type") ?? "";
}

export function parseXml(source, what) {
  const doc = new DOMParser().parseFromString(source, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) {
    throw new Error(`${what} is not well-formed XML, so the book cannot be followed.`);
  }
  return doc;
}

export function serialize(doc) {
  return new XMLSerializer().serializeToString(doc);
}

export function dirOf(path) {
  const at = path.lastIndexOf("/");
  return at === -1 ? "" : path.slice(0, at);
}

export function resolvePath(base, reference) {
  const raw = decodeURIComponent((reference ?? "").split("#")[0]);
  if (!raw) return "";
  const parts = raw.startsWith("/")
    ? raw.slice(1).split("/")
    : base
      ? [...base.split("/"), ...raw.split("/")]
      : raw.split("/");
  const out = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}

export function splitHref(baseFile, href) {
  const [rawPath, fragment = ""] = (href ?? "").split("#");
  return {
    file: resolvePath(dirOf(baseFile), rawPath),
    fragment: decodeURIComponent(fragment),
  };
}

export function collapse(text) {
  return (text ?? "").replace(/\s+/g, " ").trim();
}
