/*
 * License notice for the original MOBI to EPUB converter software, part of the EPUB reader.
 *
 * The contents of this file are subject to the Common Public Attribution License Version 1.0 (the "License"); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://alexanderkyriakou.eu/assets/licenses/CPAL-1-0.txt. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
 *
 * Software distributed under the License is distributed on an "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
 *
 * The Original Code is the MOBI to EPUB converter authored by Alexander Kyriakou, part of the EPUB reader: the PalmDB container parser, the PalmDOC text decompression, the image and cover extraction, the EPUB 3 package writer and the page controller, in ak/epub-reader/mobi-to-epub.html and this bundle, originally published at https://alexanderkyriakou.eu/ak/epub-reader/mobi-to-epub.
 *
 * The Original Developer is not the Initial Developer and is __________. If left blank, the Original Developer is the Initial Developer.
 *
 * The Initial Developer of the Original Code is Alexander Kyriakou. All portions of the code written by Alexander Kyriakou are Copyright (c) 2026 Alexander Kyriakou. All Rights Reserved.
 *
 * Contributor ______________________.
 *
 * No alternative license is offered by the Initial Developer for the Original Code under this source notice.
 *
 * Project scope and attribution: https://alexanderkyriakou.eu/assets/licenses/epub-reader-LICENSE.md
 * SPDX-License-Identifier: CPAL-1.0
 */

(() => {
  "use strict";

  

  const ZIP_EOCD = 0x06054b50;
  const ZIP_CENTRAL = 0x02014b50;
  const ZIP_LOCAL = 0x04034b50;
  const zipEncoder = new TextEncoder();

  const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  async function deflateRaw(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  function dosDateTime(date) {
    const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
    const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
    return { time, date: day };
  }

  async function writeZip(files) {
    const stamp = dosDateTime(new Date());
    const locals = [];
    const central = [];
    let offset = 0;

    for (const file of files) {
      const name = zipEncoder.encode(file.name);
      const raw = typeof file.data === "string" ? zipEncoder.encode(file.data) : file.data;
      const store = file.store === true;
      const body = store ? raw : await deflateRaw(raw);
      const method = store ? 0 : 8;
      const crc = crc32(raw);
      const flags = 0x0800;

      const local = new Uint8Array(30 + name.length);
      const view = new DataView(local.buffer);
      view.setUint32(0, ZIP_LOCAL, true);
      view.setUint16(4, 20, true);
      view.setUint16(6, flags, true);
      view.setUint16(8, method, true);
      view.setUint16(10, stamp.time, true);
      view.setUint16(12, stamp.date, true);
      view.setUint32(14, crc, true);
      view.setUint32(18, body.length, true);
      view.setUint32(22, raw.length, true);
      view.setUint16(26, name.length, true);
      view.setUint16(28, 0, true);
      local.set(name, 30);
      locals.push(local, body);

      const entry = new Uint8Array(46 + name.length);
      const entryView = new DataView(entry.buffer);
      entryView.setUint32(0, ZIP_CENTRAL, true);
      entryView.setUint16(4, 20, true);
      entryView.setUint16(6, 20, true);
      entryView.setUint16(8, flags, true);
      entryView.setUint16(10, method, true);
      entryView.setUint16(12, stamp.time, true);
      entryView.setUint16(14, stamp.date, true);
      entryView.setUint32(16, crc, true);
      entryView.setUint32(20, body.length, true);
      entryView.setUint32(24, raw.length, true);
      entryView.setUint16(28, name.length, true);
      entryView.setUint32(42, offset, true);
      entry.set(name, 46);
      central.push(entry);

      offset += local.length + body.length;
    }

    const centralSize = central.reduce((total, entry) => total + entry.length, 0);
    const end = new Uint8Array(22);
    const endView = new DataView(end.buffer);
    endView.setUint32(0, ZIP_EOCD, true);
    endView.setUint16(8, files.length, true);
    endView.setUint16(10, files.length, true);
    endView.setUint32(12, centralSize, true);
    endView.setUint32(16, offset, true);

    const total = offset + centralSize + end.length;
    const zip = new Uint8Array(total);
    let at = 0;
    for (const chunk of [...locals, ...central, end]) {
      zip.set(chunk, at);
      at += chunk.length;
    }
    return zip;
  }

  

  function decompressRecord(data, out) {
    
    
    
    
    
    
    let at = 0;
    const length = data.length;

    while (at < length) {
      const byte = data[at++];
      if (byte === 0x00) {
        if (at < length) out.push(data[at++]);
      } else if (byte <= 0x08) {
        for (let i = 0; i < byte && at < length; i += 1) out.push(data[at++]);
      } else if (byte <= 0x7f) {
        out.push(byte);
      } else if (byte <= 0xbf) {
        if (at >= length) break;
        const next = data[at++];
        const distance = ((byte & 0x3f) << 5) | (next >> 3);
        const count = (next & 0x07) + 3;
        const start = out.length - distance;
        if (start < 0) continue; 
        for (let i = 0; i < count; i += 1) out.push(out[start + i]);
      } else {
        out.push(0x20);
        out.push(byte - 0x80);
      }
    }
  }

  function decompressRecords(records, textLength) {
    const out = [];
    for (const record of records) decompressRecord(record, out);
    const total = Math.min(out.length, textLength || out.length);
    return Uint8Array.from(out.slice(0, total));
  }

  

  const PALMDOC_HEADER_SIZE = 16;
  const PDB_HEADER_SIZE = 78;
  const PDB_RECORD_INFO_SIZE = 8;
  const COMPRESSION_NONE = 1;
  const COMPRESSION_PALMDOC = 2;
  const COMPRESSION_HUFF = 17480;
  const ENCRYPTION_NONE = 0;
  const EXTH_FLAG = 0x40;

  const decoderCache = new Map();
  function decoderFor(encoding) {
    if (!decoderCache.has(encoding)) {
      decoderCache.set(encoding, new TextDecoder(encoding, { fatal: false }));
    }
    return decoderCache.get(encoding);
  }

  function readCString(bytes, offset, maxLength) {
    let end = offset;
    const limit = Math.min(offset + maxLength, bytes.length);
    while (end < limit && bytes[end] !== 0) end += 1;
    return new TextDecoder("utf-8").decode(bytes.subarray(offset, end));
  }

  function readFourCC(bytes, offset) {
    if (offset + 4 > bytes.length) return "";
    return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
  }

  function encodingFromCodepage(codepage) {
    switch (codepage) {
      case 1252: return "windows-1252";
      case 65001: return "utf-8";
      case 1250: return "windows-1250";
      case 1251: return "windows-1251";
      case 1253: return "windows-1253";
      case 1254: return "windows-1254";
      case 1255: return "windows-1255";
      case 1256: return "windows-1256";
      case 1257: return "windows-1257";
      case 1258: return "windows-1258";
      default: return "windows-1252";
    }
  }

  function languageFromLocale(locale) {
    if (!locale) return "";
    const langId = locale & 0x3ff;
    const map = {
      0x01: "ar", 0x02: "bg", 0x03: "ca", 0x04: "zh", 0x05: "cs", 0x06: "da",
      0x07: "de", 0x08: "el", 0x09: "en", 0x0a: "es", 0x0b: "fi", 0x0c: "fr",
      0x0d: "he", 0x0e: "hu", 0x0f: "is", 0x10: "it", 0x11: "ja", 0x12: "ko",
      0x13: "nl", 0x14: "no", 0x15: "pl", 0x16: "pt", 0x18: "ro", 0x19: "ru",
      0x1a: "hr", 0x1b: "sk", 0x1c: "sq", 0x1d: "sv", 0x1e: "th", 0x1f: "tr",
      0x20: "ur", 0x21: "id", 0x22: "uk", 0x23: "be", 0x24: "sl", 0x25: "et",
      0x26: "lv", 0x27: "lt", 0x29: "fa", 0x2a: "vi", 0x2b: "hy", 0x2c: "az",
      0x2d: "eu", 0x2f: "mk", 0x36: "af", 0x37: "ka", 0x38: "fo", 0x39: "hi",
      0x3e: "ms", 0x3f: "kk", 0x40: "ky", 0x41: "sw", 0x43: "uz", 0x44: "tt",
      0x45: "bn", 0x46: "pa", 0x47: "gu", 0x48: "or", 0x49: "ta", 0x4a: "te",
      0x4b: "kn", 0x4c: "ml", 0x4d: "as", 0x4e: "mr", 0x4f: "sa", 0x50: "mn",
      0x51: "bo", 0x52: "cy", 0x53: "km", 0x54: "lo", 0x56: "gl", 0x57: "kok",
      0x5a: "syr", 0x5d: "iu", 0x5e: "am", 0x60: "ne", 0x61: "fr", 0x62: "hsb",
      0x63: "dsb", 0x64: "tn", 0x65: "xh", 0x66: "zu", 0x67: "tl", 0x68: "quz",
      0x69: "yo", 0x6a: "ha", 0x6b: "rw", 0x6c: "gd", 0x6d: "ba", 0x6e: "lb",
      0x6f: "kl", 0x70: "ig", 0x73: "ii", 0x74: "rn", 0x75: "haw", 0x76: "xh",
      0x77: "so", 0x78: "ii", 0x79: "pap", 0x7a: "arn", 0x7c: "moh", 0x7e: "br",
      0x80: "ug", 0x81: "mi", 0x82: "oc", 0x83: "co", 0x84: "gsw", 0x85: "sah",
      0x86: "qut", 0x87: "rw", 0x88: "wo", 0x8c: "prs", 0x91: "gd", 0x92: "ku",
      0x93: "quc", 0x9c: "qps",
    };
    return map[langId] ?? "";
  }

  function decodeText(data, codepage) {
    return decoderFor(encodingFromCodepage(codepage)).decode(data);
  }

  function readUint32(data) {
    if (data.length < 4) return 0;
    return (data[0] << 24) | (data[1] << 16) | (data[2] << 8) | data[3];
  }

  









  function stripTrailingData(record, flags) {
    if (!(flags & 0x1) || record.length < 2) return record;
    let count = 0;
    for (let i = record.length - 1; i >= 0 && i >= record.length - 4; i -= 1) {
      count += 1;
      if ((record[i] & 0x80) === 0) break;
    }
    if (count <= 0 || count >= record.length) return record;
    return record.subarray(0, record.length - count);
  }

  
















  function repairSplicedUtf8(bytes) {
    const isCont = (b) => b >= 0x80 && b <= 0xbf;
    const isAscii = (b) => b >= 0x20 && b <= 0x7e;
    
    const expected = (b) => (b >= 0xc2 && b <= 0xdf ? 1 : b >= 0xe0 && b <= 0xef ? 2 : b >= 0xf0 && b <= 0xf4 ? 3 : 0);
    const drop = new Set();
    const asciiDecoder = new TextDecoder("utf-8");
    for (let i = 0; i < bytes.length; i += 1) {
      const need = expected(bytes[i]);
      if (!need) continue;
      let have = 0;
      while (have < need && i + 1 + have < bytes.length && isCont(bytes[i + 1 + have])) have += 1;
      if (have >= need) continue; 
      
      
      const gap = [];
      let found = have;
      let j = i + 1 + have;
      let ok = false;
      while (j < bytes.length && j <= i + 12) {
        const b = bytes[j];
        if (isCont(b)) {
          found += 1;
          if (found >= need) { ok = true; break; }
        } else if (isAscii(b) && gap.length < 6) {
          gap.push(j);
        } else break;
        j += 1;
      }
      if (!ok || gap.length === 0) continue;
      
      
      const gapText = String.fromCharCode(...gap.map((p) => bytes[p]));
      const before = asciiDecoder.decode(bytes.subarray(Math.max(0, i - 48), i));
      if (!before.includes(gapText)) continue;
      for (const p of gap) drop.add(p);
    }
    if (drop.size === 0) return bytes;
    const out = new Uint8Array(bytes.length - drop.size);
    let w = 0;
    for (let r = 0; r < bytes.length; r += 1) {
      if (drop.has(r)) continue;
      out[w] = bytes[r];
      w += 1;
    }
    return out;
  }

  function imageKind(data) {
    if (data.length < 4) return null;
    if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return { mediaType: "image/jpeg", extension: "jpg" };
    if (data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) return { mediaType: "image/png", extension: "png" };
    if (data[0] === 0x47 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x38) return { mediaType: "image/gif", extension: "gif" };
    if (data[0] === 0x42 && data[1] === 0x4d) return { mediaType: "image/bmp", extension: "bmp" };
    return null;
  }

  function extractImages(recordData, firstImageIndex, fcisRecord, flisRecord) {
    const images = [];
    if (firstImageIndex === 0xffffffff || firstImageIndex >= recordData.length) return images;
    for (let i = firstImageIndex; i < recordData.length; i += 1) {
      const record = recordData[i];
      if (record.length < 4) continue;
      const kind = imageKind(record);
      if (!kind) continue;
      if (i === fcisRecord || i === flisRecord) continue;
      images.push({ index: i, data: record, mediaType: kind.mediaType, extension: kind.extension });
    }
    return images;
  }

  function formatAuthorName(name) {
    
    const trimmed = (name ?? "").trim();
    if (!trimmed) return trimmed;
    const commaAt = trimmed.indexOf(",");
    if (commaAt === -1) return trimmed;
    const surname = trimmed.slice(0, commaAt).trim();
    const firstname = trimmed.slice(commaAt + 1).trim();
    if (!surname || !firstname) return trimmed;
    return `${firstname} ${surname}`;
  }

  function extractMetadata(exth, fullName, locale, textEncoding) {
    const encoding = encodingFromCodepage(textEncoding);
    const decoder = decoderFor(encoding);
    const get = (type) => {
      const entries = exth.records.get(type);
      if (!entries || entries.length === 0) return "";
      return decoder.decode(entries[0]);
    };
    const getAll = (type) => {
      const entries = exth.records.get(type) ?? [];
      return entries.map((entry) => decoder.decode(entry));
    };
    const authors = getAll(100).map(formatAuthorName);
    const language = languageFromLocale(locale) || get(524) || "en";
    return {
      title: get(503) || fullName || "Untitled",
      author: authors.join(", ") || formatAuthorName(get(100)) || "Unknown",
      authors,
      language,
      description: get(103),
      isbn: get(104),
      publisher: get(101),
      subject: getAll(105),
      publishingDate: get(106),
      asin: get(113) || get(504),
      coverOffset: exth.records.has(201) ? readUint32(exth.records.get(201)[0]) : -1,
      thumbOffset: exth.records.has(202) ? readUint32(exth.records.get(202)[0]) : -1,
    };
  }

  function parsePalmDocOnly(record0, recordData, header) {
    const { pdbName, compression, textLength, textRecordCount } = header;
    if (compression !== COMPRESSION_NONE && compression !== COMPRESSION_PALMDOC) {
      throw new Error(`This PalmDOC file uses compression type ${compression}, which this page does not read.`);
    }
    const textRecords = recordData.slice(1, 1 + textRecordCount);
    let textBytes;
    if (compression === COMPRESSION_NONE) {
      const total = textRecords.reduce((sum, r) => sum + r.length, 0);
      textBytes = new Uint8Array(Math.min(total, textLength || total));
      let offset = 0;
      for (const record of textRecords) {
        if (offset >= textBytes.length) break;
        const slice = record.subarray(0, Math.min(record.length, textBytes.length - offset));
        textBytes.set(slice, offset);
        offset += slice.length;
      }
    } else {
      textBytes = decompressRecords(textRecords, textLength);
    }
    const html = new TextDecoder("windows-1252").decode(textBytes);
    return {
      pdbName, fullName: pdbName,
      metadata: { title: pdbName, author: "", language: "en", description: "", isbn: "", publisher: "", authors: [], subject: [], coverOffset: -1, thumbOffset: -1 },
      html, images: [], encoding: "windows-1252", compression, textEncoding: 1252,
      fileVersion: 0, mobiType: 2, locale: 0, recordCount: recordData.length,
      textRecordCount, hasBoundary: false, boundaryRecord: -1, exthFlags: 0, extraRecordDataFlags: 0,
      firstImageIndex: 0xffffffff,
    };
  }

  async function parseMobi(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    if (bytes.length < PDB_HEADER_SIZE) throw new Error("This file is too short to be a Palm database.");

    const pdbName = readCString(bytes, 0, 32);
    const pdbType = readFourCC(bytes, 60);
    const pdbCreator = readFourCC(bytes, 64);
    const recordCount = view.getUint16(76, false);

    if (pdbType !== "BOOK" || pdbCreator !== "MOBI") {
      throw new Error(`This is a Palm database of type "${pdbType}" by "${pdbCreator}", not a MOBI book ("BOOK"/"MOBI").`);
    }

    const records = [];
    let infoAt = PDB_HEADER_SIZE;
    for (let i = 0; i < recordCount; i += 1) {
      records.push(view.getUint32(infoAt, false));
      infoAt += PDB_RECORD_INFO_SIZE;
    }

    const sorted = [...records].sort((a, b) => a - b);
    const recordData = records.map((offset) => {
      const index = sorted.indexOf(offset);
      const end = index < sorted.length - 1 ? sorted[index + 1] : bytes.length;
      return bytes.subarray(offset, end);
    });

    if (recordData.length === 0) throw new Error("This Palm database has no records.");

    const record0 = recordData[0];
    if (record0.length < PALMDOC_HEADER_SIZE) throw new Error("Record 0 is too short to hold a PalmDOC header.");

    const r0 = new DataView(record0.buffer, record0.byteOffset, record0.byteLength);
    const compression = r0.getUint16(0, false);
    const textLength = r0.getUint32(4, false);
    const textRecordCount = r0.getUint16(8, false);
    const recordSize = r0.getUint16(10, false);
    const encryptionType = r0.getUint16(12, false);

    if (encryptionType !== ENCRYPTION_NONE) {
      const kind = encryptionType === 1 ? "old Mobipocket" : encryptionType === 2 ? "Mobipocket" : `unknown (${encryptionType})`;
      throw new Error(`This book is encrypted with ${kind} DRM. A protected file cannot be read, so it cannot be converted.`);
    }

    const mobiStart = PALMDOC_HEADER_SIZE;
    if (record0.length < mobiStart + 20) throw new Error("Record 0 is too short to hold a MOBI header.");

    const mobiMagic = readFourCC(record0, mobiStart);
    if (mobiMagic !== "MOBI") {
      return parsePalmDocOnly(record0, recordData, { pdbName, compression, textLength, textRecordCount, recordSize });
    }

    const m = new DataView(record0.buffer, record0.byteOffset + mobiStart, record0.byteLength - mobiStart);
    const safeU16 = (offset, fallback) => offset + 2 <= m.byteLength ? m.getUint16(offset, false) : fallback;
    const safeU32 = (offset, fallback) => offset + 4 <= m.byteLength ? m.getUint32(offset, false) : fallback;

    const mobiHeaderLength = safeU32(4, 0);
    const mobiType = safeU32(8, 2);
    const textEncoding = safeU32(12, 1252);
    const fileVersion = safeU32(20, 0);

    const has = (offset, size) => mobiHeaderLength >= offset + size && offset + size <= m.byteLength;
    
    
    const fullNameOffset = has(68, 4) ? m.getUint32(68, false) : 0xffffffff;
    const fullNameLength = has(72, 4) ? m.getUint32(72, false) : 0;
    const locale = has(76, 4) ? m.getUint32(76, false) : 0;
    const firstImageIndex = has(92, 4) ? m.getUint32(92, false) : 0xffffffff;
    const exthFlags = has(112, 4) ? m.getUint32(112, false) : 0;
    const drmOffset = has(0x98, 4) ? m.getUint32(0x98, false) : 0xffffffff;
    const drmCount = has(0x9c, 4) ? m.getUint32(0x9c, false) : 0xffffffff;
    
    
    
    
    
    
    
    const firstContentRecord = has(0xb0, 2) ? m.getUint16(0xb0, false) : 1;
    const fcisRecordNumber = has(0xc4, 4) ? m.getUint32(0xc4, false) : 0xffffffff;
    const flisRecordNumber = has(0xc0, 4) ? m.getUint32(0xc0, false) : 0xffffffff;
    const extraRecordDataFlags = has(0xe2, 2) ? m.getUint16(0xe2, false) : 0;

    if (drmOffset !== 0xffffffff && drmCount !== 0xffffffff && drmCount > 0) {
      throw new Error("This book carries a DRM scheme. A protected file cannot be read, so it cannot be converted.");
    }

    let fullName = pdbName;
    if (fullNameOffset !== 0xffffffff && fullNameLength > 0 && fullNameOffset < record0.length) {
      const nameEnd = Math.min(fullNameOffset + fullNameLength, record0.length);
      fullName = decodeText(record0.subarray(fullNameOffset, nameEnd), textEncoding);
    }

    const exth = { records: new Map(), raw: null };
    if (exthFlags & EXTH_FLAG) {
      const exthStart = mobiStart + mobiHeaderLength;
      if (exthStart + 12 <= record0.length && readFourCC(record0, exthStart) === "EXTH") {
        const e = new DataView(record0.buffer, record0.byteOffset + exthStart, record0.byteLength - exthStart);
        const exthLength = e.getUint32(4, false);
        const exthCount = e.getUint32(8, false);
        exth.raw = record0.subarray(exthStart, Math.min(exthStart + exthLength, record0.length));
        let at = 12;
        for (let i = 0; i < exthCount && at + 8 <= exth.raw.length; i += 1) {
          const type = e.getUint32(at, false);
          const size = e.getUint32(at + 4, false);
          if (size < 8 || at + size > exth.raw.length) break;
          const data = exth.raw.subarray(at + 8, at + size);
          if (!exth.records.has(type)) exth.records.set(type, []);
          exth.records.get(type).push(data);
          at += size;
        }
      }
    }

    const metadata = extractMetadata(exth, fullName, locale, textEncoding);
    const encoding = encodingFromCodepage(textEncoding);
    const decoder = decoderFor(encoding);

    if (compression === COMPRESSION_HUFF) {
      throw new Error("This book uses HUFF/CDIC compression, which is used by Amazon for store-bought Kindle books. This page reads PalmDOC compression (the kind most non-Amazon MOBI files use). To convert this book, open it in calibre and save it as EPUB.");
    }
    if (compression !== COMPRESSION_NONE && compression !== COMPRESSION_PALMDOC) {
      throw new Error(`This book uses compression type ${compression}, which this page does not read.`);
    }

    const textStart = Math.max(1, firstContentRecord);
    const textEnd = Math.min(textStart + textRecordCount, recordData.length);
    const rawTextRecords = recordData.slice(textStart, textEnd);
    const textRecords = rawTextRecords.map((record) => stripTrailingData(record, extraRecordDataFlags));

    let textBytes;
    if (compression === COMPRESSION_NONE) {
      const total = textRecords.reduce((sum, r) => sum + r.length, 0);
      textBytes = new Uint8Array(Math.min(total, textLength || total));
      let offset = 0;
      for (const record of textRecords) {
        if (offset >= textBytes.length) break;
        const slice = record.subarray(0, Math.min(record.length, textBytes.length - offset));
        textBytes.set(slice, offset);
        offset += slice.length;
      }
    } else {
      textBytes = decompressRecords(textRecords, textLength);
    }

    const html = decoder.decode(encoding === "utf-8" ? repairSplicedUtf8(textBytes) : textBytes);

    let boundaryRecord = -1;
    for (let i = textStart; i < recordData.length; i += 1) {
      if (recordData[i].length >= 8 && readFourCC(recordData[i], 0) === "BOUNDARY") {
        boundaryRecord = i;
        break;
      }
    }

    const images = extractImages(recordData, firstImageIndex, fcisRecordNumber, flisRecordNumber);

    return {
      pdbName, fullName, metadata, html, images, encoding, compression, textEncoding,
      fileVersion, mobiType, locale, recordCount: recordData.length, textRecordCount,
      hasBoundary: boundaryRecord >= 0, boundaryRecord, exthFlags, extraRecordDataFlags,
      firstImageIndex,
    };
  }

  

  const OPF_NS = "http://www.idpf.org/2007/opf";
  const DC_NS = "http://purl.org/dc/elements/1.1/";
  const XHTML_NS = "http://www.w3.org/1999/xhtml";

  




  function trimImageData(data, mediaType) {
    if (mediaType === "image/jpeg") {
      
      for (let i = data.length - 2; i >= 0; i -= 1) {
        if (data[i] === 0xff && data[i + 1] === 0xd9) {
          return data.subarray(0, i + 2);
        }
      }
    } else if (mediaType === "image/png") {
      
      const iend = [0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
      for (let i = data.length - 12; i >= 0; i -= 1) {
        let match = true;
        for (let j = 0; j < 12; j += 1) {
          if (data[i + j] !== iend[j]) { match = false; break; }
        }
        if (match) return data.subarray(0, i + 12);
      }
    } else if (mediaType === "image/gif") {
      
      for (let i = data.length - 1; i >= 0; i -= 1) {
        if (data[i] === 0x3b) return data.subarray(0, i + 1);
      }
    }
    return data;
  }

  function escapeXml(text) {
    return (text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }

  function uuidFromString(input) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < input.length; i += 1) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    const hex = (hash >>> 0).toString(16).padStart(8, "0");
    return `${hex.slice(0, 8)}-${hex.slice(0, 4)}-4${hex.slice(1, 4)}-a${hex.slice(2, 5)}-${hex.slice(0, 12)}`;
  }

  function wrapBody(content) {
    const bodyMatch = content.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyMatch) return bodyMatch[1].trim();
    let inner = content.replace(/<\/?html[^>]*>/gi, "").trim();
    inner = inner.replace(/<head[\s\S]*?<\/head>/gi, "").trim();
    return inner;
  }

  









  function sanitizeAttrs(attrs, tagName) {
    const isImg = (tagName || "").toLowerCase() === "img";
    let out = "";
    const re = /([^\s=/>]+)(\s*=\s*("([^"]*)"|'([^']*)'|([^\s>"']+)))?/g;
    let m;
    while ((m = re.exec(attrs)) !== null) {
      const name = m[1];
      const value = m[4] !== undefined ? m[4] : m[5] !== undefined ? m[5] : m[6] !== undefined ? m[6] : "";
      if (!/^[a-zA-Z_:][a-zA-Z0-9_.:-]*$/.test(name)) continue;
      if (/[<>]/.test(value)) continue;
      const lower = name.toLowerCase();
      if (lower === "height" || lower === "width") {
        if (!isImg) continue;
      } else if (/^(align|filepos|recindex|valign|bordercolor|bgcolor)$/.test(lower)) {
        continue;
      }
      out += ` ${name}="${value.replace(/"/g, "&quot;")}"`;
    }
    return out;
  }

  






  function cleanHtml(html) {
    let out = html;

    
    
    
    
    
    
    
    
    
    
    
    const KNOWN_TAGS = "blockquote|strong|small|span|table|abbr|cite|code|div|em|font|h1|h2|h3|h4|h5|h6|hr|img|li|ol|sub|sup|td|th|tr|ul|br|p|i|u|a|b";
    const ATTRS_PATTERN = String.raw`(?:\s+[^\s=<>]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))+`;
    
    out = out.replace(/<[^<>]{1,400}(?:>|$)/g, (fragment) => {
      const terminated = fragment.endsWith(">");
      
      
      
      if (terminated && /^<[a-zA-Z][a-zA-Z0-9:._-]*(\s|\/?>)/.test(fragment)) return fragment;
      if (/^<\/[a-zA-Z][a-zA-Z0-9:._-]*\s*>$/.test(fragment)) return fragment;
      if (/^<[!?]/.test(fragment)) return fragment;
      
      if (/^<\//.test(fragment)) return "";

      const inner = terminated ? fragment.slice(1, -1) : fragment.slice(1);
      
      const closeRecover = terminated && inner.match(/^[^a-zA-Z<>\/]{1,4}\/([a-zA-Z][a-zA-Z0-9]*)$/);
      if (closeRecover) return `</${closeRecover[1].toLowerCase()}>`;
      
      const recover = inner.match(new RegExp(
        String.raw`^(?:[^a-zA-Z<>]{0,40})?(${KNOWN_TAGS})(?:[^<>]{0,40}?)?(${ATTRS_PATTERN})\s*$`, "i"));
      if (recover) {
        return `<${recover[1].toLowerCase()}${recover[2]}>`;
      }
      
      
      
      const signal = /\w+\s*=\s*"?[^"\s>]+"?/.test(inner)
        || inner.includes('"')
        || /^0*\d{4,}/.test(inner)
        || /^<[a-zA-Z][a-zA-Z0-9]*[^\x00-\x7F]/.test(fragment)
        || /^<[^\x00-\x7F\s]/.test(fragment)
        || (inner.length >= 12 && new RegExp(String.raw`\b(?:${KNOWN_TAGS}|filepos|recindex|height|width|align)\b`, "i").test(inner));
      return signal ? "" : fragment;
    });

    
    
    out = out.replace(/<\/?html[^>]*>/gi, "");
    out = out.replace(/<head[\s\S]*?<\/head>/gi, "");
    out = out.replace(/<\/?head[^>]*>/gi, "");
    out = out.replace(/<\/?body[^>]*>/gi, "");

    
    out = out.replace(/<svg:[\s\S]*?<\/svg:svg>/gi, "");
    out = out.replace(/<svg[^>]*>[\s\S]*?<\/svg>/gi, "");

    
    out = out.replace(/<a\b(?![^>]*(?:id|name)\s*=)[^>]*>\s*<\/a>/gi, "");

    
    
    
    

    
    
    
    out = out.replace(/<([a-zA-Z][a-zA-Z0-9]*)(\s[^>]*?)>(\s*)<\/\1>/g, (match, tag, attrs, inner) => {
      const hMatch = attrs.match(/\s+height="(-?[\d.]+(?:em|pt|px))"/i);
      if (!hMatch) return match;
      const rest = sanitizeAttrs(attrs.replace(hMatch[0], ""), tag);
      const sMatch = rest.match(/\s+style="([^"]*)"/i);
      const existing = sMatch ? sMatch[1] : "";
      const merged = [`height: ${hMatch[1]}`, existing].filter(Boolean).join("; ");
      const withoutStyle = sMatch ? rest.replace(sMatch[0], "") : rest;
      return `<${tag}${withoutStyle} style="${merged}">${inner}</${tag}>`;
    });

    
    
    
    
    
    
    out = out.replace(/<([a-zA-Z][a-zA-Z0-9]*)(\s[^>]*?)(\/?)>/g, (match, tag, attrs, selfClose) => {
      const styles = [];
      let rest = attrs;

      
      
      
      
      
      if (/^(?:font|small|big)$/i.test(tag)) return match;

      
      const hMatch = rest.match(/\s+height="(-?[\d.]+(?:em|pt|px))"/i);
      if (hMatch) {
        styles.push(`margin-top: ${hMatch[1]}`);
        rest = rest.replace(hMatch[0], "");
      }

      
      const wMatch = rest.match(/\s+width="(-?[\d.]+(?:em|pt|px))"/i);
      if (wMatch) {
        styles.push(`text-indent: ${wMatch[1]}`);
        rest = rest.replace(wMatch[0], "");
      }

      
      const aMatch = rest.match(/\s+align="([^"]+)"/i);
      if (aMatch) {
        styles.push(`text-align: ${aMatch[1]}`);
        rest = rest.replace(aMatch[0], "");
      }

      
      
      rest = sanitizeAttrs(rest, tag);

      
      const sMatch = rest.match(/\s+style="([^"]*)"/i);
      const existing = sMatch ? sMatch[1] : "";
      if (sMatch) rest = rest.replace(sMatch[0], "");
      const merged = [...styles, existing].filter((s) => s && s.trim()).join("; ");
      if (merged) rest += ` style="${merged}"`;

      return `<${tag}${rest}${selfClose}>`;
    });

    
    out = out.replace(/\s+filepos="?\d+"?/gi, "");

    
    
    out = out.replace(/<img\b([^>]*?)\/?>\s*<\/img>/gi, "<img$1/>");
    
    out = out.replace(/<img\b([^>]*?)\/\+\s*>/gi, "<img$1/>");
    
    out = out.replace(/<img\b([^>]*?[^\/\s])\s*>/gi, "<img$1/>");

    
    out = out.replace(/<br\s*>/gi, "<br/>");

    
    out = out.replace(/<hr\s*>/gi, "<hr/>");

    
    out = out.replace(/<([a-z][a-z0-9]*)\s+>/gi, "<$1>");

    
    
    
    
    
    
    
    out = out.replace(/&#(\d+)(?=[^0-9;])/g, "&#$1;");

    
    
    
    out = out.replace(/&#(x?[0-9a-fA-F]+);/gi, (match, code) => {
      const isHex = code.toLowerCase().startsWith("x");
      const n = isHex ? parseInt(code.slice(1), 16) : parseInt(code, 10);
      if (isNaN(n)) return "";
      
      if (n === 9 || n === 10 || n === 13 || (n >= 0x20 && n <= 0xd7ff) || (n >= 0xe000 && n <= 0xfffd)) {
        return match;
      }
      return "";
    });
    
    out = out.replace(/&(?!(?:[a-z][a-z0-9]*|#\d+|#x[0-9a-f]+);)/gi, "&amp;");

    
    out = out.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");

    return out;
  }

  
  function isSubsequence(needle, haystack) {
    if (!needle.length) return false;
    let at = 0;
    for (let i = 0; i < haystack.length && at < needle.length; i += 1) {
      if (haystack[i] === needle[at]) at += 1;
    }
    return at === needle.length;
  }

  




  function balanceTags(html) {
    
    const VOID = new Set(["br", "hr", "img", "input", "meta", "link", "area", "base", "col", "embed", "source", "track", "wbr"]);
    
    const P_CLOSERS = new Set(["p", "div", "h1", "h2", "h3", "h4", "h5", "h6",
      "blockquote", "pre", "table", "ul", "ol", "dl", "hr", "form", "fieldset",
      "address", "article", "aside", "footer", "header", "nav", "section"]);
    
    
    
    
    
    
    
    
    const INLINE = new Set(["span", "em", "strong", "small", "sub", "sup", "a", "b", "i", "u", "code", "cite", "abbr", "bdi", "bdo", "data", "dfn", "kbd", "mark", "q", "s", "samp", "time", "var", "img", "br", "wbr", "font", "big"]);

    
    
    
    
    
    
    const tokens = [];
    const tagRe = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^<>]*?)?)(\/?)>|(<\/[^<>]{1,120}>)|<\/(?![a-zA-Z])|([^<]+)|(<)/gi;
    let match;
    while ((match = tagRe.exec(html)) !== null) {
      if (match[0].startsWith("<!--")) {
        
        tokens.push({ type: "text", value: match[0] });
      } else if (match[5] !== undefined || /^<\/(?![a-zA-Z])/.test(match[0])) {
        
        
        tokens.push({ type: "closefuzz", raw: match[5] || match[0] });
      } else if (match[7] !== undefined) {
        
        tokens.push({ type: "text", value: "&lt;" });
      } else if (match[6] !== undefined) {
        
        tokens.push({ type: "text", value: match[6] });
      } else if (match[2]) {
        tokens.push({
          type: match[1] ? "close" : "open",
          tag: match[2].toLowerCase(),
          attrs: match[3] || "",
          selfClose: match[4] === "/" || VOID.has(match[2].toLowerCase()),
        });
      }
    }

    
    const stack = [];
    const output = [];

    for (const token of tokens) {
      if (token.type === "text") {
        output.push(token.value);
        continue;
      }

      if (token.type === "open") {
        const tag = token.tag;
        
        if (P_CLOSERS.has(tag) && stack.length > 0 && stack[stack.length - 1] === "p") {
          output.push("</p>");
          stack.pop();
        }
        
        
        while (stack.length > 0) {
          const top = stack[stack.length - 1];
          if (INLINE.has(top) && !INLINE.has(tag) && tag !== top) {
            output.push(`</${top}>`);
            stack.pop();
          } else {
            break;
          }
        }
        if (token.selfClose) {
          output.push(`<${tag}${token.attrs}/>`);
        } else {
          output.push(`<${tag}${token.attrs}>`);
          stack.push(tag);
        }
      } else if (token.type === "closefuzz") {
        
        
        
        
        const letters = token.raw.toLowerCase().replace(/[^a-z]/g, "");
        for (let i = stack.length - 1; i >= 0; i -= 1) {
          if (isSubsequence(stack[i], letters)) {
            while (stack.length > i) {
              output.push(`</${stack.pop()}>`);
            }
            break;
          }
        }
      } else {
        
        const tag = token.tag;
        if (VOID.has(tag)) continue; 
        
        const idx = stack.lastIndexOf(tag);
        if (idx === -1) {
          
          continue;
        }
        
        while (stack.length > idx) {
          const top = stack.pop();
          output.push(`</${top}>`);
        }
      }
    }
    
    while (stack.length > 0) {
      output.push(`</${stack.pop()}>`);
    }

    return output.join("");
  }

  























  function convertTypography(html) {
    
    const FONT_EM = { 1: 0.75, 2: 0.875, 3: 1, 4: 1.125, 5: 1.25, 6: 1.375, 7: 1.5 };
    const clampSize = (n) => Math.min(7, Math.max(1, n));

    const tokens = [];
    const tagRe = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^<>]*?)?)(\/?)>|([^<]+)|(<)/g;
    let match;
    while ((match = tagRe.exec(html)) !== null) {
      if (match[0].startsWith("<!--")) {
        tokens.push({ type: "text", value: match[0] });
      } else if (match[5] !== undefined) {
        tokens.push({ type: "text", value: match[5] });
      } else if (match[6] !== undefined) {
        tokens.push({ type: "text", value: "&lt;" });
      } else if (match[2]) {
        tokens.push({
          type: match[1] ? "close" : "open",
          tag: match[2].toLowerCase(),
          attrs: match[3] || "",
          selfClose: match[4] === "/",
        });
      }
    }

    
    
    const fontStack = [];
    const headStack = []; 
    const context = () => (fontStack.length ? fontStack[fontStack.length - 1] : 3);
    const output = [];

    for (const token of tokens) {
      if (token.type === "text") {
        output.push(token.value);
        continue;
      }
      const tag = token.tag;
      if (token.type === "open") {
        if (tag === "font" || tag === "small" || tag === "big") {
          const parent = context();
          let resolved = null;
          const styles = [];
          if (tag === "font") {
            const sizeMatch = token.attrs.match(/size="([^"]+)"|size=([^\s>]+)/i);
            if (sizeMatch) {
              const raw = (sizeMatch[1] || sizeMatch[2] || "").trim();
              if (/^[+-]\d+$/.test(raw)) {
                resolved = clampSize(parent + parseInt(raw, 10));
              } else if (/^\d+$/.test(raw)) {
                resolved = clampSize(parseInt(raw, 10));
              }
            }
            
            
            
            
            
            
            let faceMatch = token.attrs.match(/\sface="((?:[^"\\]|\\.)*)"/i);
            if (faceMatch) {
              const after = token.attrs.slice(faceMatch.index + faceMatch[0].length);
              const newAttrFollows = /^\s*[a-zA-Z_:][a-zA-Z0-9_.:-]*\s*=/.test(after);
              if (after.includes('"') && !newAttrFollows) {
                const greedy = token.attrs.match(/\sface="([\s\S]*)"/i);
                if (greedy) faceMatch = greedy;
              }
            } else {
              faceMatch = token.attrs.match(/\sface=([^\s>]+)/i);
            }
            if (faceMatch) {
              const face = (faceMatch[1] || faceMatch[2] || "")
                .replace(/\\(.)/g, "$1") 
                .replace(/"/g, "'") 
                .replace(/["<>&\\]/g, "") 
                .replace(/[\x00-\x1F]/g, "")
                .trim();
              
              
              
              
              if (face && (face.match(/'/g) || []).length % 2 === 0) {
                styles.push(`font-family: ${face}`);
              }
            }
            
            const colorMatch = token.attrs.match(/\scolor="([^"]*)"/i) || token.attrs.match(/\scolor=([^\s>]+)/i);
            if (colorMatch) {
              const color = (colorMatch[1] || colorMatch[2] || "").trim();
              if (/^(?:#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20})$/.test(color)) {
                styles.push(`color: ${color}`);
              }
            }
          } else {
            resolved = clampSize(parent + (tag === "big" ? 1 : -1));
          }
          
          
          const styleMatch = token.attrs.match(/\sstyle="([^"]*)"/i);
          if (styleMatch && styleMatch[1].trim()) styles.push(styleMatch[1].trim());
          if (resolved !== null && resolved !== parent) {
            const ratio = Math.round((FONT_EM[resolved] / FONT_EM[parent]) * 10000) / 10000;
            styles.unshift(`font-size: ${ratio}em`);
          }
          if (resolved !== null) fontStack.push(resolved);
          else fontStack.push(parent); 
          const styleAttr = styles.length ? ` style="${styles.join("; ")}"` : "";
          output.push(token.selfClose ? `<span${styleAttr}/>` : `<span${styleAttr}>`);
          if (token.selfClose) fontStack.pop();
        } else if (/^h[1-6]$/.test(tag)) {
          headStack.push(tag);
          output.push(token.selfClose ? `<div${token.attrs}/>` : `<div${token.attrs}>`);
          if (token.selfClose) headStack.pop();
        } else {
          output.push(token.selfClose ? `<${tag}${token.attrs}/>` : `<${tag}${token.attrs}>`);
        }
      } else {
        
        if (tag === "font" || tag === "small" || tag === "big") {
          output.push("</span>");
          fontStack.pop();
        } else if (/^h[1-6]$/.test(tag)) {
          if (headStack.length) {
            headStack.pop();
            output.push("</div>");
          }
          
          
        } else {
          output.push(`</${tag}>`);
        }
      }
    }
    return output.join("");
  }

  




  function extractText(html) {
    return html
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#8217;/gi, "'")
      .replace(/&#8216;/gi, "'")
      .replace(/&#8220;/gi, '"')
      .replace(/&#8221;/gi, '"')
      .replace(/&#8211;/gi, "-")
      .replace(/&#8212;/gi, "—")
      .replace(/&#\d+;/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  




  function buildByteToCharMap(html, encoding) {
    if (!/utf-?8/i.test(encoding || "")) return (n) => n;
    const byteToChar = new Uint32Array(html.length * 4 + 4);
    let bytePos = 0;
    for (let i = 0; i < html.length; i += 1) {
      const cp = html.codePointAt(i);
      const len = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
      for (let b = 0; b < len; b += 1) byteToChar[bytePos + b] = i;
      bytePos += len;
      if (len === 4) i += 1;
    }
    byteToChar[bytePos] = html.length;
    return (n) => (n >= 0 && n <= bytePos ? byteToChar[n] : null);
  }

  




  function imagePixelDims(data, mediaType) {
    try {
      if (mediaType === "image/jpeg") {
        if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) return null;
        let i = 2;
        while (i + 9 < data.length) {
          if (data[i] !== 0xff) {
            i += 1;
            continue;
          }
          const marker = data[i + 1];
          if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
            return { h: (data[i + 5] << 8) | data[i + 6], w: (data[i + 7] << 8) | data[i + 8] };
          }
          if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
            i += 2;
            continue;
          }
          const len = (data[i + 2] << 8) | data[i + 3];
          if (len < 2) return null;
          i += 2 + len;
        }
        return null;
      }
      if (mediaType === "image/png") {
        if (data.length < 24 || data[0] !== 0x89 || data[1] !== 0x50) return null;
        return {
          w: ((data[16] << 24) | (data[17] << 16) | (data[18] << 8) | data[19]) >>> 0,
          h: ((data[20] << 24) | (data[21] << 16) | (data[22] << 8) | data[23]) >>> 0,
        };
      }
      if (mediaType === "image/gif") {
        if (data.length < 10) return null;
        return { w: data[6] | (data[7] << 8), h: data[8] | (data[9] << 8) };
      }
      if (mediaType === "image/bmp") {
        if (data.length < 26) return null;
        return {
          w: (data[18] | (data[19] << 8) | (data[20] << 16) | (data[21] << 24)) >>> 0,
          h: (data[22] | (data[23] << 8) | (data[24] << 16) | (data[25] << 24)) >>> 0,
        };
      }
    } catch {
      return null;
    }
    return null;
  }

  function processHtml(html, images, metadata, firstImageIndex, encoding) {
    const imageMap = new Map();
    for (let i = 0; i < images.length; i += 1) {
      imageMap.set(images[i].index, `../images/image-${String(i + 1).padStart(3, "0")}.${images[i].extension}`);
    }

    let coverImage = null;
    if (metadata.coverOffset >= 0 && firstImageIndex !== 0xffffffff) {
      
      const absoluteCoverIndex = firstImageIndex + metadata.coverOffset;
      const coverIndex = images.findIndex((img) => img.index === absoluteCoverIndex);
      if (coverIndex >= 0) coverImage = images[coverIndex].index;
    }
    if (coverImage === null && images.length > 0) coverImage = images[0].index;

    
    
    
    
    
    
    
    
    
    const byteToChar = buildByteToCharMap(html, encoding);

    
    
    const guideRefs = {};
    const guideMatch = html.match(/<guide[\s\S]*?<\/guide>/i);
    if (guideMatch) {
      for (const ref of guideMatch[0].matchAll(/<reference\b([^>]*?)\/?>/gi)) {
        const typeMatch = ref[1].match(/type="([^"]+)"/i);
        const posMatch = ref[1].match(/filepos="?0*(\d+)"?/i);
        if (typeMatch && posMatch) guideRefs[typeMatch[1].toLowerCase()] = parseInt(posMatch[1], 10);
      }
    }

    
    
    
    
    const targets = new Set();
    for (const m of html.matchAll(/filepos\s*=\s*"?0*(\d+)"?/gi)) {
      targets.add(parseInt(m[1], 10));
    }
    for (const m of html.matchAll(/[^a-zA-Z]pos\s*=\s*"?0*(\d{5,})"?/gi)) {
      targets.add(parseInt(m[1], 10));
    }

    
    
    
    
    const sortedTargets = [...targets]
      .filter((n) => Number.isFinite(n) && n >= 0)
      .sort((a, b) => b - a);
    let anchorsInserted = 0;
    let anchored = html;
    for (const n of sortedTargets) {
      let at = byteToChar(n);
      if (at === null || at === undefined || at < 0 || at > anchored.length) continue;
      
      const lookback = anchored.slice(Math.max(0, at - 1000), at);
      if (lookback.lastIndexOf("<") > lookback.lastIndexOf(">")) {
        const closeAt = anchored.indexOf(">", at);
        if (closeAt === -1 || closeAt - at > 1000) continue;
        at = closeAt + 1;
      }
      
      
      
      const ampAt = anchored.lastIndexOf("&", at);
      if (ampAt !== -1 && at > ampAt && at - ampAt <= 12) {
        const semiAt = anchored.indexOf(";", at);
        
        
        if (semiAt !== -1 && semiAt >= at && semiAt - ampAt <= 14) {
          const body = anchored.slice(ampAt + 1, semiAt);
          if (/^#?[a-zA-Z0-9]+$/.test(body)) at = semiAt + 1;
        }
      }
      anchored = anchored.slice(0, at) + `<a id="pos-${n}"></a>` + anchored.slice(at);
      anchorsInserted += 1;
    }
    html = anchored;

    
    let linksConverted = 0;
    html = html.replace(/<a\b([^>]*?)\sfilepos\s*=\s*"?0*(\d+)"?([^>]*)>/gi, (match, before, n, after) => {
      linksConverted += 1;
      return `<a${before} href="#pos-${parseInt(n, 10)}"${after}>`;
    });

    
    
    
    html = html.replace(/<[^a-zA-Z<>][^<>]{0,100}?filepos\s*=\s*"?0*(\d+)"?[^<>]{0,60}?>([^<>]{1,300}?)<\/a>/gi, (match, n, text) => {
      linksConverted += 1;
      return `<a href="#pos-${parseInt(n, 10)}">${text}</a>`;
    });
    
    html = html.replace(/<[^>]{0,80}?[^a-zA-Z]pos\s*=\s*"?0*(\d{5,})"?[^>]{0,20}?>([^<>]{1,300}?)<\/a>/gi, (match, n, text) => {
      linksConverted += 1;
      return `<a href="#pos-${parseInt(n, 10)}">${text}</a>`;
    });

    let cleaned = html;
    cleaned = cleaned.replace(/<\?xml[^>]*\?>/gi, "");
    cleaned = cleaned.replace(/<!DOCTYPE[^>]*>/gi, "");
    cleaned = cleaned.replace(/<mbp:pagebreak\s*\/?>/gi, "\n<!--PAGEBREAK-->\n");
    cleaned = cleaned.replace(/<\/?mbp:[^>]+>/gi, "");
    cleaned = cleaned.replace(/<guide[\s\S]*?<\/guide>/gi, "");
    cleaned = cleaned.replace(/<reference[^>]*\/?>/gi, "");

    
    
    
    
    cleaned = cleaned.replace(/<svg:svg\b[\s\S]*?<\/svg:svg>/gi, (match) => {
      const imgMatch = match.match(/<svg:image\b([^>]*?)\/?>/i);
      if (!imgMatch) return "";
      const attrs = imgMatch[1];
      const wMatch = attrs.match(/\swidth="(\d+)"/i);
      const hMatch = attrs.match(/\sheight="(\d+)"/i);
      let found = null;
      if (wMatch && hMatch) {
        const w = parseInt(wMatch[1], 10);
        const h = parseInt(hMatch[1], 10);
        found = images.find((img) => {
          const d = imagePixelDims(img.data, img.mediaType);
          return d && d.w === w && d.h === h;
        }) || null;
      }
      if (!found && metadata.coverOffset >= 0 && firstImageIndex !== 0xffffffff) {
        found = images.find((img) => img.index === firstImageIndex + metadata.coverOffset) || null;
      }
      if (!found) return "";
      const src = imageMap.get(found.index);
      if (!src) return "";
      return `<img src="${src}" alt="cover"/>`;
    });

    
    
    
    cleaned = cleaned.replace(/<img\b([^>]*?)\/?>(?:\s*<\/img>)?/gi, (match, attrs) => {
      const rMatch = attrs.match(/recindex="?0*(\d+)"?/i);
      if (!rMatch) return match;
      const n = parseInt(rMatch[1], 10);
      let src = firstImageIndex === 0xffffffff ? imageMap.get(n) : imageMap.get(firstImageIndex + n - 1);
      if (!src && firstImageIndex !== 0xffffffff) {
        
        src = imageMap.get(firstImageIndex + n);
      }
      if (!src) return "";
      const altMatch = attrs.match(/alt="([^"]*)"/i);
      const alt = altMatch ? ` alt="${altMatch[1]}"` : "";
      const wMatch = attrs.match(/\swidth="(\d+)"/i);
      const hMatch = attrs.match(/\sheight="(\d+)"/i);
      const dims = (wMatch ? ` width="${wMatch[1]}"` : "") + (hMatch ? ` height="${hMatch[1]}"` : "");
      return `<img src="${src}"${alt}${dims}/>`;
    });

    
    cleaned = cleanHtml(cleaned);

    const parts = cleaned.split("<!--PAGEBREAK-->");
    const chapters = [];

    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const textOnly = extractText(trimmed);
      if (!textOnly && !trimmed.includes("<img")) continue;

      
      
      let title = "";
      const headingMatch = trimmed.match(/<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>/i);
      if (headingMatch) {
        title = extractText(headingMatch[1]);
      } else {
        const boldMatch = trimmed.match(/<(?:b|strong)\b[^>]*>([\s\S]*?)<\/(?:b|strong)>/i);
        if (boldMatch) title = extractText(boldMatch[1]);
      }

      
      
      
      
      
      const body = convertTypography(balanceTags(wrapBody(trimmed)));
      chapters.push({ title: title || `Section ${chapters.length + 1}`, body });
    }

    if (chapters.length === 0 && cleaned.trim()) {
      chapters.push({ title: metadata.title || "Content", body: convertTypography(balanceTags(wrapBody(cleaned.trim()))) });
    }

    
    
    
    
    
    
    
    if (chapters.length > 0 && coverImage !== null) {
      const coverSrc = imageMap.get(coverImage);
      const first = chapters[0].body;
      const m = first.match(/^((?:\s*<a\b[^>]*><\/a>)*)(\s*<(p|div)\b[^>]*>\s*<img\b[^>]*>\s*<\/\3>)/i);
      if (m && coverSrc) {
        const imgTag = m[2].match(/<img\b[^>]*>/i);
        const srcMatch = imgTag && imgTag[0].match(/\ssrc="([^"]+)"/i);
        const rest = first.slice(m[0].length);
        const restText = rest.replace(/<[^>]+>/g, "").trim();
        if (srcMatch && srcMatch[1] === coverSrc && restText.length > 0) {
          chapters[0] = { title: chapters[0].title, body: m[0] };
          chapters.splice(1, 0, { title: chapters[0].title, body: rest });
        }
      }
    }

    
    
    
    const posChapter = new Map();
    chapters.forEach((chapter, i) => {
      for (const m of chapter.body.matchAll(/id="pos-(\d+)"/g)) {
        if (!posChapter.has(m[1])) posChapter.set(m[1], i);
      }
    });
    let crossChapterLinks = 0;
    chapters.forEach((chapter, i) => {
      chapter.body = chapter.body.replace(/href="#pos-(\d+)"/g, (match, n) => {
        const target = posChapter.get(n);
        if (target === undefined || target === i) return match;
        crossChapterLinks += 1;
        return `href="chapter-${String(target + 1).padStart(3, "0")}.xhtml#pos-${n}"`;
      });
    });

    
    
    
    
    const linkCounts = chapters.map((ch) => (ch.body.match(/href="(?:chapter-\d+\.xhtml)?#pos-\d+"/g) || []).length);
    let tocChapterIndex = -1;
    if (guideRefs.toc !== undefined && posChapter.has(String(guideRefs.toc))) {
      const guideChapter = posChapter.get(String(guideRefs.toc));
      if (linkCounts[guideChapter] >= 3) tocChapterIndex = guideChapter;
    }
    if (tocChapterIndex === -1) {
      let best = 0;
      chapters.forEach((chapter, i) => {
        if (linkCounts[i] > best) {
          best = linkCounts[i];
          tocChapterIndex = i;
        }
      });
      if (best < 3) tocChapterIndex = -1;
    }

    
    const tocEntries = [];
    if (tocChapterIndex >= 0) {
      const tocId = `chapter-${String(tocChapterIndex + 1).padStart(3, "0")}.xhtml`;
      const seenEntries = new Set();
      for (const m of chapters[tocChapterIndex].body.matchAll(/<a\s+href="([^"]*#pos-\d+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
        const label = extractText(m[2]).replace(/\s+/g, " ").trim();
        if (!label) continue;
        let href = m[1];
        if (href.startsWith("#")) href = tocId + href;
        const key = href + "|" + label;
        if (seenEntries.has(key)) continue;
        seenEntries.add(key);
        tocEntries.push({ label, href: `text/${href}` });
      }
    }

    
    
    
    
    
    
    
    
    
    if (tocEntries.length >= 5) {
      const hrefCounts = new Map();
      for (const e of tocEntries) hrefCounts.set(e.href, (hrefCounts.get(e.href) || 0) + 1);
      const topHrefCount = Math.max(...hrefCounts.values());
      const numericLabels = tocEntries.filter((e) => /^\s*\d+\s*$/.test(e.label)).length;
      const degenerate = topHrefCount >= tocEntries.length * 0.9
        && numericLabels >= tocEntries.length * 0.9;
      if (degenerate) {
        const rebuilt = [];
        let navN = 0;
        
        
        
        const norm = (s) => (s || "").toUpperCase().replace(/[^A-Z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
        const titleNorm = norm(metadata.title);
        const authorNorm = norm(metadata.author);
        const inMetadata = (label) => {
          const l = norm(label);
          if (!l) return false;
          const re = new RegExp(`\\b${l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
          return re.test(titleNorm) || (authorNorm && re.test(authorNorm));
        };
        chapters.forEach((chapter, ci) => {
          chapter.body = chapter.body.replace(
            /<p\b[^>]*>\s*<span style="font-size: (1\.375|1\.5)em[^"]*"><b>([^<]+)<\/b><\/span>\s*<\/p>/gi,
            (match, size, text) => {
              const label = text.replace(/\s+/g, " ").trim();
              if (!label) return match;
              
              
              
              if (size === "1.5" && (inMetadata(label) || /^table of contents$/i.test(label))) return match;
              navN += 1;
              const id = `nav-${navN}`;
              rebuilt.push({
                label,
                href: `text/chapter-${String(ci + 1).padStart(3, "0")}.xhtml#${id}`,
              });
              return `<a id="${id}"></a>${match}`;
            },
          );
        });
        if (rebuilt.length >= 3) {
          tocEntries.length = 0;
          tocEntries.push(...rebuilt);
        }
      }
    }

    
    
    let startChapterIndex = -1;
    if (guideRefs.start !== undefined && posChapter.has(String(guideRefs.start))) {
      startChapterIndex = posChapter.get(String(guideRefs.start));
    }

    return {
      chapters,
      coverImage,
      tocEntries,
      tocChapterIndex,
      startChapterIndex,
      stats: { anchorsInserted, linksConverted, crossChapterLinks, targets: sortedTargets.length },
    };
  }

  function chapterXml(chapter) {
    const title = escapeXml(chapter.title);
    
    
    return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="${XHTML_NS}" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">
<head>
  <title>${title}</title>
  <link rel="stylesheet" type="text/css" href="../style.css"/>
</head>
<body>
  <section epub:type="chapter">
    ${chapter.body}
  </section>
</body>
</html>`;
  }

  function coverXml(imageHref, title) {
    return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="${XHTML_NS}" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">
<head>
  <title>${escapeXml(title)}</title>
  <link rel="stylesheet" type="text/css" href="../style.css"/>
  <style type="text/css">
    body { margin: 0; padding: 0; text-align: center; }
    img { max-width: 100%; max-height: 100%; margin: 0; padding: 0; }
  </style>
</head>
<body>
  <section epub:type="cover">
    <img src="${imageHref}" alt="${escapeXml(title)}"/>
  </section>
</body>
</html>`;
  }

  function navXml(chapters, metadata, tocEntries) {
    
    
    const items = tocEntries && tocEntries.length
      ? tocEntries.map((entry) => `      <li><a href="${escapeXml(entry.href)}">${escapeXml(entry.label)}</a></li>`).join("\n")
      : chapters.map((chapter, i) =>
        `      <li><a href="text/chapter-${String(i + 1).padStart(3, "0")}.xhtml">${escapeXml(chapter.title)}</a></li>`
      ).join("\n");
    return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="${XHTML_NS}" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">
<head>
  <title>${escapeXml(metadata.title)}</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Table of Contents</h1>
    <ol>
${items}
    </ol>
  </nav>
</body>
</html>`;
  }

  function ncxXml(chapters, metadata, tocEntries) {
    const navPoints = (tocEntries && tocEntries.length
      ? tocEntries.map((entry, i) => ({ label: entry.label, href: entry.href, id: `toc-${i + 1}` }))
      : chapters.map((chapter, i) => ({
        label: chapter.title,
        href: `text/chapter-${String(i + 1).padStart(3, "0")}.xhtml`,
        id: `chapter-${String(i + 1).padStart(3, "0")}`,
      }))
    ).map((entry, i) => `    <navPoint id="nav-${entry.id}" playOrder="${i + 1}">
      <navLabel><text>${escapeXml(entry.label)}</text></navLabel>
      <content src="${escapeXml(entry.href)}"/>
    </navPoint>`).join("\n");
    return `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="urn:uuid:${uuidFromString(metadata.title + metadata.author)}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${escapeXml(metadata.title)}</text></docTitle>
  <docAuthor><text>${escapeXml(metadata.author)}</text></docAuthor>
  <navMap>
${navPoints}
  </navMap>
</ncx>`;
  }

  function opfXml(metadata, manifestItems, spineItems, coverHref, guideRefs) {
    const manifest = manifestItems.map((item) => {
      const props = item.properties ? ` properties="${item.properties}"` : "";
      return `    <item id="${item.id}" href="${item.href}" media-type="${item.mediaType}"${props}/>`;
    }).join("\n");
    const spine = spineItems.map((item) => `    <itemref idref="${item.idref}"/>`).join("\n");
    const uuid = uuidFromString(metadata.title + metadata.author);
    const modified = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
    const creators = metadata.authors.length
      ? metadata.authors.map((author) => `    <dc:creator id="creator">${escapeXml(author)}</dc:creator>`).join("\n")
      : `    <dc:creator id="creator">${escapeXml(metadata.author)}</dc:creator>`;
    const references = [];
    if (guideRefs && guideRefs.cover) references.push(`    <reference type="cover" title="Cover" href="${guideRefs.cover}"/>`);
    if (guideRefs && guideRefs.toc) references.push(`    <reference type="toc" title="Table of Contents" href="${guideRefs.toc}"/>`);
    if (guideRefs && guideRefs.start) references.push(`    <reference type="start" title="Start" href="${guideRefs.start}"/>`);
    const guide = references.length
      ? `  <guide>\n${references.join("\n")}\n  </guide>\n`
      : "";
    return `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="${OPF_NS}" version="3.0" unique-identifier="bookid" xml:lang="${metadata.language}">
  <metadata xmlns:dc="${DC_NS}">
    <dc:identifier id="bookid">urn:uuid:${uuid}</dc:identifier>
    <dc:title>${escapeXml(metadata.title)}</dc:title>
    <dc:language>${escapeXml(metadata.language)}</dc:language>
${creators}
    <meta property="dcterms:modified">${modified}</meta>
    ${metadata.description ? `<dc:description>${escapeXml(metadata.description)}</dc:description>` : ""}
    ${metadata.publisher ? `<dc:publisher>${escapeXml(metadata.publisher)}</dc:publisher>` : ""}
    ${metadata.isbn ? `<dc:identifier id="isbn">urn:isbn:${escapeXml(metadata.isbn)}</dc:identifier>` : ""}
    ${metadata.subject.map((s) => `<dc:subject>${escapeXml(s)}</dc:subject>`).join("\n    ")}
    ${coverHref ? `<meta name="cover" content="${coverHref ? manifestItems.find((i) => i.properties === "cover-image")?.id || "cover-image" : ""}"/>` : ""}
  </metadata>
  <manifest>
${manifest}
  </manifest>
  <spine toc="ncx">
${spine}
  </spine>
${guide}</package>`;
  }

  function containerXml() {
    return `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;
  }

  function defaultCss() {
    
    
    
    
    return `a {
  color: inherit;
  text-decoration: none;
}
`;
  }

  async function buildEpub(mobi, name) {
    const { metadata, html, images } = mobi;
    const {
      chapters, coverImage, tocEntries, tocChapterIndex, startChapterIndex, stats,
    } = processHtml(html, images, metadata, mobi.firstImageIndex, mobi.encoding);

    if (chapters.length === 0) throw new Error("The book contains no readable text.");

    const files = [];
    const base = "OEBPS";
    files.push({ name: "mimetype", data: "application/epub+zip", store: true });
    files.push({ name: "META-INF/container.xml", data: containerXml() });

    const manifestItems = [];
    const spineItems = [];

    
    let coverHref = null;
    if (coverImage !== null) {
      const coverIdx = images.findIndex((img) => img.index === coverImage);
      if (coverIdx >= 0) {
        coverHref = `images/image-${String(coverIdx + 1).padStart(3, "0")}.${images[coverIdx].extension}`;
      }
    }

    
    
    
    
    
    let contentOpensWithCover = false;
    if (coverHref && chapters.length > 0) {
      const coverFile = coverHref.split("/").pop();
      contentOpensWithCover = chapters[0].body.includes(coverFile);
    }
    if (coverHref && !contentOpensWithCover) {
      files.push({ name: `${base}/text/cover.xhtml`, data: coverXml(`../${coverHref}`, metadata.title) });
      manifestItems.push({ id: "cover", href: "text/cover.xhtml", mediaType: "application/xhtml+xml" });
      spineItems.push({ idref: "cover" });
    }

    for (let i = 0; i < chapters.length; i += 1) {
      const chapter = chapters[i];
      const id = `chapter-${String(i + 1).padStart(3, "0")}`;
      const path = `${base}/text/${id}.xhtml`;
      files.push({ name: path, data: chapterXml(chapter) });
      manifestItems.push({ id, href: `text/${id}.xhtml`, mediaType: "application/xhtml+xml" });
      spineItems.push({ idref: id });
    }

    for (let i = 0; i < images.length; i += 1) {
      const image = images[i];
      const id = `image-${String(i + 1).padStart(3, "0")}`;
      const filename = `${id}.${image.extension}`;
      const path = `${base}/images/${filename}`;
      const trimmed = trimImageData(image.data, image.mediaType);
      files.push({ name: path, data: trimmed });
      const item = { id, href: `images/${filename}`, mediaType: image.mediaType };
      if (coverImage && image.index === coverImage) item.properties = "cover-image";
      manifestItems.push(item);
    }

    files.push({ name: `${base}/style.css`, data: defaultCss() });
    manifestItems.push({ id: "stylesheet", href: "style.css", mediaType: "text/css" });

    files.push({ name: `${base}/nav.xhtml`, data: navXml(chapters, metadata, tocEntries) });
    manifestItems.push({ id: "nav", href: "nav.xhtml", mediaType: "application/xhtml+xml", properties: "nav" });

    files.push({ name: `${base}/toc.ncx`, data: ncxXml(chapters, metadata, tocEntries) });
    manifestItems.push({ id: "ncx", href: "toc.ncx", mediaType: "application/x-dtbncx+xml" });

    
    
    const guideRefs = {};
    if (coverHref) {
      guideRefs.cover = contentOpensWithCover ? "text/chapter-001.xhtml" : "text/cover.xhtml";
    }
    if (tocChapterIndex >= 0) {
      guideRefs.toc = `text/chapter-${String(tocChapterIndex + 1).padStart(3, "0")}.xhtml`;
    }
    if (startChapterIndex >= 0) {
      guideRefs.start = `text/chapter-${String(startChapterIndex + 1).padStart(3, "0")}.xhtml`;
    }

    files.push({ name: `${base}/content.opf`, data: opfXml(metadata, manifestItems, spineItems, coverHref, guideRefs) });

    const bytes = await writeZip(files);
    const outputName = `${name.replace(/\.(mobi|prc|azw)$/i, "")}.epub`;

    return {
      name: outputName,
      bytes,
      summary: {
        title: metadata.title,
        author: metadata.author,
        chapters: chapters.length,
        images: images.length,
        bytesAfter: bytes.length,
        hasCover: coverImage !== null,
        tocEntries: tocEntries.length,
        internalLinks: stats.linksConverted,
        anchors: stats.anchorsInserted,
        crossChapterLinks: stats.crossChapterLinks,
      },
    };
  }

  

  function element(tag, attributes = {}, text) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function compressionName(type) {
    if (type === 1) return "none";
    if (type === 2) return "PalmDOC (LZ77)";
    if (type === 17480) return "HUFF/CDIC";
    return `unknown (${type})`;
  }

  function init() {
    const drop = document.getElementById("drop");
    const input = document.getElementById("file");
    const status = document.getElementById("status");
    const queueSection = document.getElementById("queue");
    const list = document.getElementById("queue-list");
    const count = document.getElementById("queue-count");
    const clear = document.getElementById("queue-clear");
    const converter = document.getElementById("converter");

    if (!drop || !input || !status || !queueSection || !list) {
      console.error("mobi-to-epub: required DOM elements are missing.");
      return;
    }

    
    
    
    const canHandOff =
      typeof caches !== "undefined" && typeof window.OER_handoff?.open === "function";

    const rows = [];
    let pumping = false;
    let handoffBusy = false;

    
    
    for (const type of ["dragover", "drop"]) {
      document.addEventListener(type, (event) => {
        if (!drop.contains(event.target)) event.preventDefault();
      });
    }

    input.addEventListener("change", () => {
      for (const file of input.files ?? []) enqueue(file);
      input.value = "";
    });

    for (const type of ["dragenter", "dragover"]) {
      drop.addEventListener(type, (event) => {
        event.preventDefault();
        event.stopPropagation();
        drop.classList.add("is-over");
      });
    }

    for (const type of ["dragleave", "dragend"]) {
      drop.addEventListener(type, () => drop.classList.remove("is-over"));
    }

    drop.addEventListener("drop", (event) => {
      event.preventDefault();
      event.stopPropagation();
      drop.classList.remove("is-over");
      for (const file of event.dataTransfer?.files ?? []) enqueue(file);
    });

    if (clear) {
      clear.addEventListener("click", () => {
        if (pumping || rows.length === 0) return;
        rows.length = 0;
        list.replaceChildren();
        queueSection.hidden = true;
        setStatus("", "idle");
        setCompact(false);
        updateCount();
      });
    }

    
    
    
    function setCompact(on) {
      if (converter) converter.classList.toggle("is-compact", on);
    }

    function enqueue(file) {
      const row = {
        file,
        state: "waiting",
        result: null,
        error: "",
        li: element("li", { class: "queue-row" }),
        parts: null,
      };
      buildRow(row);
      rows.push(row);
      
      list.prepend(row.li);
      queueSection.hidden = false;
      setCompact(true);
      updateCount();
      pump();
    }

    function buildRow(row) {
      const name = element("span", { class: "queue-row-name" }, row.file.name);
      const state = element("span", { class: "queue-row-state" });
      const detail = element("p", { class: "queue-row-detail" });
      const actions = element("div", { class: "queue-row-actions" });
      const head = element("div", { class: "queue-row-head" });
      head.append(name, state);
      row.li.append(head, detail, actions);
      row.parts = { name, state, detail, actions };
      renderRow(row);
    }

    function renderRow(row) {
      const { name, state, detail, actions } = row.parts;
      
      
      name.textContent = row.state === "done" ? row.result.name : row.file.name;
      row.li.dataset.state = row.state;
      actions.replaceChildren();
      detail.hidden = true;
      detail.textContent = "";

      if (row.state === "waiting") {
        state.textContent = "Waiting…";
      } else if (row.state === "converting") {
        state.textContent = "Converting…";
        detail.textContent = "Decompressing the text and rebuilding the package.";
        detail.hidden = false;
      } else if (row.state === "failed") {
        state.textContent = "Not converted";
        detail.textContent = row.error;
        detail.hidden = false;
      } else {
        const s = row.result.summary;
        state.textContent = "Done";
        detail.textContent = [
          s.title ? `“${s.title}”` : "",
          s.author || "",
          `${s.chapters} chapter${s.chapters === 1 ? "" : "s"}`,
          `${s.images} image${s.images === 1 ? "" : "s"}`,
          s.hasCover ? "cover included" : "",
          `${s.tocEntries} ToC ${s.tocEntries === 1 ? "entry" : "entries"}`,
        ].filter(Boolean).join(" · ");
        detail.hidden = false;

        if (canHandOff) {
          const openBtn = element("button", { type: "button", class: "fix-button" }, "Open in the reader");
          openBtn.addEventListener("click", () => handOff(row, openBtn));
          actions.append(openBtn);
        }
        const downloadBtn = element("button", { type: "button", class: "queue-download" }, "Download");
        downloadBtn.addEventListener("click", () => save(row.result.bytes, row.result.name));
        actions.append(downloadBtn);
      }
    }

    async function handOff(row, button) {
      if (handoffBusy) {
        setStatus("One book at a time. Let the reader tab pick up the current book before handing over the next.", "busy");
        return;
      }
      handoffBusy = true;
      button.disabled = true;
      button.classList.add("is-busy");
      button.textContent = "Opening…";
      setStatus(`Handing ${row.result.name} to the reader…`, "busy");
      
      
      
      
      const win = window.open("about:blank", "_blank");
      try {
        if (!window.OER_handoff) throw new Error("The handoff script did not load. Reload the page and try again.");
        await window.OER_handoff.open(row.result.bytes, row.result.name, win);
        setStatus(`Opening ${row.result.name} in the reader. The tab can take a few seconds; large books take longer to import.`, "done");
      } catch (error) {
        if (win) win.close();
        setStatus(error instanceof Error ? error.message : String(error), "error");
      } finally {
        
        
        setTimeout(() => {
          handoffBusy = false;
          button.disabled = false;
          button.classList.remove("is-busy");
          button.textContent = "Open in the reader";
        }, 4000);
      }
    }

    
    
    
    async function pump() {
      if (pumping) return;
      pumping = true;
      updateCount();
      try {
        let row = rows.find((entry) => entry.state === "waiting");
        while (row) {
          row.state = "converting";
          renderRow(row);
          const finished = rows.filter((entry) => entry.state === "done" || entry.state === "failed").length;
          setStatus(`Converting ${finished + 1} of ${rows.length}, ${row.file.name}…`, "busy");
          try {
            const bytes = new Uint8Array(await row.file.arrayBuffer());
            const mobi = await parseMobi(bytes);
            row.result = await buildEpub(mobi, row.file.name);
            row.state = "done";
          } catch (error) {
            row.error = error instanceof Error ? error.message : String(error);
            row.state = "failed";
            console.error("mobi-to-epub: conversion failed", row.file.name, error);
          }
          renderRow(row);
          updateCount();
          row = rows.find((entry) => entry.state === "waiting");
        }
      } finally {
        pumping = false;
        updateCount();
      }
      const done = rows.filter((entry) => entry.state === "done").length;
      const failed = rows.filter((entry) => entry.state === "failed").length;
      if (failed) {
        
        
        setStatus(`${done} converted, ${failed} not. The reason is on each row.`, "error");
      } else if (done) {
        setStatus("", "idle");
      }
    }

    function updateCount() {
      if (count) {
        const done = rows.filter((entry) => entry.state === "done").length;
        count.textContent = rows.length ? `${done} of ${rows.length} converted` : "";
      }
      if (clear) clear.hidden = rows.length === 0 || pumping;
    }

    function setStatus(message, state) {
      status.textContent = message;
      status.dataset.state = state;
      status.hidden = !message;
    }

    function save(bytes, name) {
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/epub+zip" }));
      const link = element("a", { href: url, download: name });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }
  }

  
  window.__mobiModuleLoaded = true;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
