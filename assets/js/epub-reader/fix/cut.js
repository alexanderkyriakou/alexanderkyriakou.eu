import { readBook, parseXml, serialize, dirOf, splitHref } from "./book.js";
import { extract, readText, writeZip } from "./zip.js";

const OPF = "http://www.idpf.org/2007/opf";

export async function planChanges(bytes) {
  const arranged = await arrange(bytes);
  return {
    pagesBefore: arranged.pagesBefore,
    pagesAfter: arranged.pagesAfter,
    filesCut: arranged.partsByFile.size,
    unchanged: arranged.pagesBefore - arranged.partsByFile.size,

    characters: arranged.allParts.reduce((total, part) => total + part.textCharacters, 0),
    changes: [...arranged.partsByFile].map(([from, parts]) => ({
      from,
      pages: parts.map((part) => ({ path: part.path, label: part.label ?? "" })),
    })),
  };
}

export async function rebuild(bytes, name) {
  const arranged = await arrange(bytes);
  const { book, partsByFile, allParts, navDoc, ncxDoc } = arranged;

  const opf = book.opfDoc;
  const spineNode = opf.getElementsByTagName("spine")[0];

  for (const [oldPath, parts] of partsByFile) {
    const spineEntry = book.spine.find((entry) => entry.path === oldPath);
    const manifestItem = spineEntry?.item;
    if (!manifestItem) continue;

    const manifestNode = manifestItem.node.parentNode;
    const anchorNode = spineEntry.node;

    for (const part of parts) {
      const item = opf.createElementNS(OPF, "item");
      item.setAttribute("id", part.id);
      item.setAttribute("href", relativeTo(book.base, part.path));
      item.setAttribute("media-type", "application/xhtml+xml");
      manifestNode.insertBefore(item, manifestItem.node);

      const itemref = opf.createElementNS(OPF, "itemref");
      itemref.setAttribute("idref", part.id);
      spineNode.insertBefore(itemref, anchorNode);
    }

    manifestItem.node.remove();
    anchorNode.remove();
  }

  stampModified(opf);

  const output = [{ name: "mimetype", data: "application/epub+zip", store: true }];
  const replaced = new Map([
    [book.opfPath, withDeclaration(serialize(opf))],
    ...(navDoc ? [[book.navItem.path, withDeclaration(serialize(navDoc))]] : []),
    ...(ncxDoc ? [[book.ncxItem.path, withDeclaration(serialize(ncxDoc))]] : []),
  ]);

  for (const [entryName, entry] of book.entries) {
    if (entryName === "mimetype") continue;
    if (partsByFile.has(entryName)) continue;
    const replacement = replaced.get(entryName);
    output.push({
      name: entryName,
      data: replacement ?? (await extract(bytes, entry)),
    });
  }

  for (const part of allParts) {
    output.push({ name: part.path, data: withDeclaration(serialize(part.doc)) });
  }

  const zip = await writeZip(output);

  return {

    name: `${name.replace(/\.epub$/i, "")} - chapters fixed.epub`,
    bytes: zip,
    summary: {
      pagesBefore: arranged.pagesBefore,
      pagesAfter: arranged.pagesAfter,
      filesCut: partsByFile.size,
      unchanged: arranged.pagesBefore - partsByFile.size,
      newFiles: allParts.length,
      bytesBefore: bytes.length,
      bytesAfter: zip.length,
      textCharacters: allParts.reduce((total, part) => total + part.textCharacters, 0),
    },
  };
}

async function arrange(bytes) {
  const book = await readBook(bytes);

  if (book.encrypted) throw new Error("This book is encrypted, so it cannot be rebuilt.");
  if (book.layout === "pre-paginated") {
    throw new Error("This is a fixed-layout book: there are no chapters to cut apart.");
  }

  const byFile = new Map();
  for (const entry of book.toc.entries) {
    if (!book.spinePaths.includes(entry.file)) continue;
    if (!byFile.has(entry.file)) byFile.set(entry.file, []);
    byFile.get(entry.file).push(entry);
  }

  if (![...byFile.values()].some((entries) => entries.length > 1)) {
    throw new Error("Nothing to cut: no spine file holds more than one contents entry.");
  }

  const usedIds = new Set([...book.manifest.keys()]);
  const partsByFile = new Map();
  const linkMap = new Map();
  const allParts = [];
  let counter = 0;

  for (const path of book.spinePaths) {
    const entries = byFile.get(path);
    if (!entries || entries.length < 2) continue;

    const doc = parseXml(await readText(bytes, book.entries.get(path)), path);
    const parts = splitDocument(doc, entries, path, () => {
      let id = `section-${String(counter + 1).padStart(3, "0")}`;
      while (usedIds.has(id)) id += "-a";
      usedIds.add(id);
      counter += 1;
      return { id, path: `${dirOf(path) ? `${dirOf(path)}/` : ""}${id}.xhtml` };
    });

    if (!parts) continue;

    for (const part of parts.list) allParts.push(part);
    partsByFile.set(path, parts.list);

    const byFragment = new Map();
    for (const [fragment, part] of parts.byFragment) byFragment.set(fragment, part.path);
    linkMap.set(path, { byFragment, fallback: parts.list[0].path });
  }

  if (!allParts.length) {
    throw new Error(
      "The contents entries do not point at anything inside their files, so there is nothing to cut on.",
    );
  }

  for (const part of allParts) rewriteHrefs(part.doc, part.path, linkMap);

  const navDoc = book.navItem
    ? parseXml(await readText(bytes, book.entries.get(book.navItem.path)), book.navItem.path)
    : null;
  if (navDoc) rewriteHrefs(navDoc, book.navItem.path, linkMap);

  const ncxDoc = book.ncxItem
    ? parseXml(await readText(bytes, book.entries.get(book.ncxItem.path)), book.ncxItem.path)
    : null;
  if (ncxDoc) rewriteNcxSources(ncxDoc, book.ncxItem.path, linkMap);

  const spineOrder = [];
  for (const path of book.spinePaths) {
    const parts = partsByFile.get(path);
    if (parts) spineOrder.push(...parts);
    else spineOrder.push({ path, doc: null });
  }

  return {
    book,
    partsByFile,
    linkMap,
    allParts,
    navDoc,
    ncxDoc,
    spineOrder,
    pagesBefore: book.spinePaths.length,
    pagesAfter: spineOrder.length,
  };
}

function splitDocument(doc, entries, oldPath, nextName) {
  const body = doc.getElementsByTagName("body")[0];
  if (!body) return null;

  const anchors = [];
  for (const entry of entries) {
    const element = findAnchor(doc, entry.fragment);
    if (element) anchors.push({ fragment: entry.fragment, label: entry.label, element });
  }
  if (anchors.length < 2) return null;

  anchors.sort((a, b) =>
    a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
  );

  const topOf = (element) => {
    let node = element;
    while (node.parentNode && node.parentNode !== body) node = node.parentNode;
    return node.parentNode === body ? node : null;
  };

  const cuts = new Map();
  const addCut = (parent, child) => {
    if (!cuts.has(parent)) cuts.set(parent, new Set());
    cuts.get(parent).add(child);
  };

  for (const anchor of anchors) {
    anchor.parent = body;
    anchor.child = topOf(anchor.element);
    if (!anchor.child) anchor.child = null;
  }

  const grouped = new Map();
  for (const anchor of anchors) {
    if (!anchor.child) continue;
    if (!grouped.has(anchor.child)) grouped.set(anchor.child, []);
    grouped.get(anchor.child).push(anchor);
  }

  const wrappers = new Set();
  for (const [wrapper, group] of grouped) {
    if (group.length < 2) continue;
    let deeper = true;
    for (const anchor of group) {
      let child = anchor.element;
      while (child.parentNode && child.parentNode !== wrapper) child = child.parentNode;
      if (child.parentNode !== wrapper) {
        deeper = false;
        break;
      }
      anchor.parent = wrapper;
      anchor.child = child;
    }
    if (deeper) wrappers.add(wrapper);
    else for (const anchor of group) {
      anchor.parent = body;
      anchor.child = wrapper;
    }
  }

  for (const anchor of anchors) if (anchor.child) addCut(anchor.parent, anchor.child);

  const pages = [[]];
  let pageIndex = 0;
  const pageOfAnchor = new Map();

  const record = (node, anchorsHere) => {
    for (const anchor of anchorsHere) pageOfAnchor.set(anchor, pageIndex);
    pages[pageIndex].push(node);
  };

  const anchorsIn = (node) => anchors.filter((anchor) => node.contains(anchor.element));

  for (const node of [...body.childNodes]) {
    if (cuts.get(body)?.has(node) && pages[pageIndex].length) {
      pages.push([]);
      pageIndex += 1;
    }

    if (wrappers.has(node)) {
      let shell = node.cloneNode(false);
      record(shell, []);
      for (const child of [...node.childNodes]) {
        const here = anchorsIn(child);
        if (cuts.get(node)?.has(child) && shell.childNodes.length) {
          pages.push([]);
          pageIndex += 1;
          shell = node.cloneNode(false);
          pages[pageIndex].push(shell);
        }
        shell.appendChild(child.cloneNode(true));
        for (const anchor of here) pageOfAnchor.set(anchor, pageIndex);
      }
      continue;
    }

    const clone = node.cloneNode(true);
    record(clone, anchorsIn(node));
  }

  const filled = pages.filter((page) => page.length);
  if (filled.length < 2) return null;

  const list = filled.map((nodes) => {
    const partDoc = doc.cloneNode(true);
    const partBody = partDoc.getElementsByTagName("body")[0];
    while (partBody.firstChild) partBody.removeChild(partBody.firstChild);
    for (const node of nodes) partBody.appendChild(node);
    const name = nextName();
    return { id: name.id, path: name.path, doc: partDoc };
  });

  const surviving = pages.map((page, index) => ({ page, index })).filter(({ page }) => page.length);
  const pageToPart = new Map(surviving.map(({ index }, part) => [index, list[part]]));

  const byFragment = new Map();
  for (const anchor of anchors) {
    if (!anchor.fragment) continue;
    const part = pageToPart.get(pageOfAnchor.get(anchor));
    if (part) byFragment.set(anchor.fragment, part);
  }

  const textBefore = textOf(body);
  const textAfter = list.reduce((total, part) => total + textOf(part.doc.getElementsByTagName("body")[0]), "");
  if (textBefore.replace(/\s+/g, " ").trim() !== textAfter.replace(/\s+/g, " ").trim()) {
    throw new Error(
      `Cutting ${oldPath} would have changed its text, so nothing was written. This is a bug worth reporting.`,
    );
  }

  for (const anchor of anchors) {
    const part = pageToPart.get(pageOfAnchor.get(anchor));
    if (part && !part.label && anchor.fragment) part.label = anchor.label ?? "";
  }

  for (const part of list) {
    part.textCharacters = textOf(part.doc.getElementsByTagName("body")[0]).replace(/\s+/g, " ").trim().length;
  }

  return { list, byFragment };
}

function findAnchor(doc, fragment) {
  if (!fragment) return null;
  const id = fragment.replace(/^#/, "");
  for (const element of doc.getElementsByTagName("*")) {
    if (element.getAttribute("id") === id) return element;
  }
  for (const element of doc.getElementsByTagName("a")) {
    if (element.getAttribute("name") === id) return element;
  }
  return null;
}

function rewriteHrefs(doc, baseFile, linkMap) {
  for (const anchor of doc.getElementsByTagName("a")) {
    const href = anchor.getAttribute("href");
    if (!href || href.startsWith("#") || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(href)) continue;
    const { file, fragment } = splitHref(baseFile, href);
    const target = linkMap.get(file);
    if (!target) continue;
    const next = (fragment && target.byFragment.get(fragment)) || target.fallback;
    anchor.setAttribute(
      "href",
      `${relativeTo(dirOf(baseFile), next)}${fragment ? `#${fragment}` : ""}`,
    );
  }
}

function rewriteNcxSources(doc, baseFile, linkMap) {
  for (const content of doc.getElementsByTagName("content")) {
    const src = content.getAttribute("src");
    if (!src) continue;
    const { file, fragment } = splitHref(baseFile, src);
    const target = linkMap.get(file);
    if (!target) continue;
    const next = (fragment && target.byFragment.get(fragment)) || target.fallback;
    content.setAttribute("src", `${relativeTo(dirOf(baseFile), next)}${fragment ? `#${fragment}` : ""}`);
  }
}

function relativeTo(fromDir, toPath) {
  const from = fromDir ? fromDir.split("/") : [];
  const to = toPath.split("/");
  let at = 0;
  while (at < from.length && at < to.length && from[at] === to[at]) at += 1;
  return [...from.slice(at).map(() => ".."), ...to.slice(at)].join("/");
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

function textOf(node) {
  return node ? node.textContent ?? "" : "";
}
