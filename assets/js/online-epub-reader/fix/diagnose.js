import { readBook } from "./book.js";
import { readText } from "./zip.js";

export async function diagnose(bytes, name) {
  const book = await readBook(bytes);

  const byFile = new Map();
  for (const item of book.toc.entries) {
    const record = byFile.get(item.file) ?? { path: item.file, entries: [], fragments: 0, labels: [] };
    record.entries.push(item);
    if (item.fragment) record.fragments += 1;
    record.labels.push(item.label);
    byFile.set(item.file, record);
  }

  const files = [];
  for (const record of byFile.values()) {
    files.push({
      path: record.path,
      entries: record.entries.length,
      fragments: record.fragments,
      characters: await charactersIn(bytes, book, record.path),
      inSpine: book.spinePaths.includes(record.path),
      first: record.labels[0] ?? "",
    });
  }
  files.sort((a, b) => b.entries - a.entries);

  const chunked = files.filter((file) => file.entries > 1);
  const splittable = chunked.reduce((total, file) => total + file.entries, 0);

  return {
    name,
    version: book.version,
    spineCount: book.spinePaths.length,
    tocCount: book.toc.entries.length,
    tocSource: book.navItem ? "nav" : book.ncxItem ? "ncx" : "none",
    pageListCount: book.toc.pages,
    files,
    chunked: chunked.length,
    splittable,
    entriesNotInSpine: files.filter((file) => !file.inSpine).length,
    encrypted: book.encrypted,
    layout: book.layout,
    verdict: verdictFor({
      encrypted: book.encrypted,
      layout: book.layout,
      tocCount: book.toc.entries.length,
      chunked: chunked.length,
      splittable,
      spineCount: book.spinePaths.length,
    }),
  };
}

function verdictFor({ encrypted, layout, tocCount, chunked, splittable, spineCount }) {
  if (encrypted) {
    return {
      kind: "refuse",
      line: "This book carries an encryption entry. A DRM'd file cannot be read, and so it cannot be re-cut either.",
    };
  }
  if (layout === "pre-paginated") {
    return {
      kind: "refuse",
      line: "This is a fixed-layout book. Its pages are pinned to a screen, so there are no chapters to cut apart.",
    };
  }
  if (tocCount === 0) {
    return {
      kind: "rename",
      line: `No contents list at all, over ${spineCount} spine files. That wants a contents list built from the book's own headings, which is not what this page does yet.`,
    };
  }
  if (chunked === 0) {
    return {
      kind: "clean",
      line: `One file per chapter already: ${tocCount} entries over ${spineCount} spine files, none of them sharing a page. Nothing to fix.`,
    };
  }
  return {
    kind: "cut",
    line:
      chunked === spineCount
        ? `Every one of the ${spineCount} spine files holds more than one contents entry: ${splittable} entries start inside a page instead of at its beginning.`
        : `${chunked} of the ${spineCount} spine files hold more than one contents entry: ${splittable} entries start inside a page instead of at its beginning.`,
  };
}

async function charactersIn(bytes, book, path) {
  const entry = book.entries.get(path);
  if (!entry) return null;
  try {
    const html = await readText(bytes, entry);
    return html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&[a-z]+;|&#\d+;/gi, " ")
      .replace(/\s+/g, " ")
      .trim().length;
  } catch {
    return null;
  }
}
