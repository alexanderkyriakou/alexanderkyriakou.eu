const SPACE = "\u2581";
const UNKNOWN = 2;
const CONTROL = 3;
const BYTE = 6;

function varint(buf, at) {
  let value = 0;
  let shift = 0;
  let index = at;
  for (;;) {
    const byte = buf[index];
    index += 1;
    value |= (byte & 0x7f) << shift;
    if (!(byte & 0x80)) return [value >>> 0, index];
    shift += 7;
    if (shift > 35) throw new Error("the tokenizer's protobuf is not a varint");
  }
}

function fields(buf) {
  const out = [];
  let at = 0;
  while (at < buf.length) {
    let key;
    [key, at] = varint(buf, at);
    const field = key >>> 3;
    const wire = key & 7;
    if (wire === 0) {
      let value;
      [value, at] = varint(buf, at);
      out.push({ field, wire, value });
    } else if (wire === 2) {
      let length;
      [length, at] = varint(buf, at);
      if (at + length > buf.length) throw new Error("the tokenizer's protobuf ran past its file");
      out.push({ field, wire, value: buf.subarray(at, at + length) });
      at += length;
    } else if (wire === 5) {
      out.push({ field, wire, value: view(buf, at).getFloat32(0, true) });
      at += 4;
    } else if (wire === 1) {
      out.push({ field, wire, value: buf.subarray(at, at + 8) });
      at += 8;
    } else {
      throw new Error(`the tokenizer's protobuf has wire type ${wire}`);
    }
  }
  return out;
}

function view(bytes) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

const one = (list, field) => list.find((entry) => entry.field === field);
const many = (list, field) => list.filter((entry) => entry.field === field);

const utf8 = new TextEncoder();
const textDecoder = new TextDecoder();

export class SentencePiece {
  constructor({ pieces, scores, types, addDummyPrefix, escapeWhitespaces, collapseWhitespaces, byteFallback }) {
    this.pieces = pieces;
    this.scores = scores;
    this.types = types;

    this.id = new Map();
    for (const [index, piece] of pieces.entries()) if (!this.id.has(piece)) this.id.set(piece, index);
    this.addDummyPrefix = addDummyPrefix;
    this.escapeWhitespaces = escapeWhitespaces;
    this.collapseWhitespaces = collapseWhitespaces;
    this.byteFallback = byteFallback;
  }

  static from(buffer) {
    const bytes = new Uint8Array(buffer);
    const model = fields(bytes);
    const types = many(model, 2).length ? fields(one(model, 2).value) : [];
    const normalizer = one(model, 3) ? fields(one(model, 3).value) : [];
    const modelType = one(types, 3)?.value ?? 1;
    if (modelType !== 1) {
      throw new Error(`this tokenizer is ${["unigram", "bpe", "word", "char"][modelType] ?? modelType}, and only bpe is read here`);
    }
    if ((one(normalizer, 2)?.value?.length ?? 0) > 0) {
      throw new Error("this tokenizer carries a precompiled charsmap, which is not read here");
    }
    const pieces = [];
    const scores = [];
    const kinds = [];
    for (const entry of many(model, 1)) {
      const inner = fields(entry.value);
      pieces.push(one(inner, 1) ? textDecoder.decode(one(inner, 1).value) : "");
      scores.push(one(inner, 2)?.value ?? 0);
      kinds.push(one(inner, 3)?.value ?? 1);
    }
    return new SentencePiece({
      pieces,
      scores,
      types: kinds,
      addDummyPrefix: Boolean(one(normalizer, 3)?.value ?? 1),
      escapeWhitespaces: Boolean(one(normalizer, 5)?.value ?? 1),
      collapseWhitespaces: Boolean(one(normalizer, 4)?.value ?? 1),
      byteFallback: kinds.includes(BYTE),
    });
  }

  normalise(text) {
    let out = String(text ?? "");
    if (this.collapseWhitespaces) out = out.replace(/[ \t]+/g, " ").trim();
    if (this.escapeWhitespaces) out = out.replace(/ /g, SPACE);
    if (this.addDummyPrefix) out = SPACE + out;
    return out;
  }

  symbolsFor(chunk) {
    const out = [];
    for (const character of chunk) {
      if (this.id.has(character)) {
        out.push(character);
        continue;
      }
      if (!this.byteFallback) {
        out.push(null);
        continue;
      }
      for (const byte of utf8.encode(character)) out.push(`<0x${byte.toString(16).toUpperCase().padStart(2, "0")}>`);
    }
    return out;
  }

  encodeIds(text) {
    const normalised = this.normalise(text);
    if (!normalised) return [];
    const symbols = this.symbolsFor(normalised);
    for (;;) {
      let best = -1;
      let bestScore = -Infinity;
      let bestId = -1;
      for (let index = 0; index + 1 < symbols.length; index += 1) {
        const left = symbols[index];
        const right = symbols[index + 1];
        if (left === null || right === null) continue;
        const joined = left + right;
        const id = this.id.get(joined);
        if (id === undefined) continue;
        const score = this.scores[id];
        if (score > bestScore) {
          bestScore = score;
          best = index;
          bestId = id;
        }
      }
      if (best < 0) break;
      symbols.splice(best, 2, this.pieces[bestId]);
    }
    const ids = [];
    for (const symbol of symbols) {
      if (symbol === null) {
        ids.push(this.id.get("<unk>") ?? 0);
        continue;
      }
      const id = this.id.get(symbol);
      ids.push(id === undefined ? (this.id.get("<unk>") ?? 0) : id);
    }
    return ids;
  }

  decodeIds(ids) {
    let out = "";
    let bytes = [];
    const flush = () => {
      if (!bytes.length) return;
      out += textDecoder.decode(new Uint8Array(bytes));
      bytes = [];
    };
    for (const id of ids ?? []) {
      const piece = this.pieces[id];
      if (piece === undefined || this.types[id] === CONTROL) continue;
      if (this.types[id] === UNKNOWN) {
        flush();
        out += "\uFFFD";
        continue;
      }
      if (/^<0x[0-9A-F]{2}>$/.test(piece)) {
        bytes.push(Number.parseInt(piece.slice(3, 5), 16));
        continue;
      }
      flush();
      out += piece;
    }
    flush();
    return out.split(SPACE).join(" ").replace(/^ /, "");
  }
}
