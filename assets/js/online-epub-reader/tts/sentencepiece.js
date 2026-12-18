//
// SentencePiece, from the model file itself — the BPE variant, and nothing else.
//
// A pack that carries a neural voice trained on subword tokens carries its tokenizer too
// (`tokenizer.model`, 59,339 B for Pocket TTS), and a reader that cannot read it has to
// download somebody's WASM to be told what a word is. The file is a protobuf with four
// thousand pieces in it and a stated model type; that is small enough to read here, the same
// way `tiny-voca.js` reads a GGUF and `packs/store.js` reads a manifest.
//
// What the file says about this model, measured with `node "QA changes/harness/sp-model.mjs"`:
//
//   model      bpe, 4,000 pieces — 1 unknown, 3 control (`<s>`, `</s>`, `<pad>`), 256 byte
//              (the byte fallback, `<0x00>` … `<0xFF>`), 3,740 normal
//   normalizer identity, no precompiled charsmap, add a dummy prefix, escape spaces,
//              and *not* collapse them — so the text a caller passes is the text tokenised
//
// BPE as SentencePiece implements it: characters first, then merge the adjacent pair whose
// concatenation is a piece in the vocabulary, best score first, ties left to right, until no
// adjacent pair is a piece. The score is the merged piece's own score, which is what
// `bpe_model.cc` ranks by. A character the vocabulary does not hold goes to its UTF-8 bytes,
// one `<0xNN>` piece each, because this model declares byte fallback; a model that does not
// would give `<unk>`, and this file says so rather than guessing.
//
// Deliberately absent: the unigram path (a different algorithm), the precompiled charsmap
// (this model has none) and NFKC. A pack whose tokenizer needs any of them fails loudly at
// `from()`, which is a line in the console rather than a voice reading gibberish.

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

/** Every field of one message, as `{ field, wire, value }`. */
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
    // Piece → id, and a piece that appears twice keeps the lower id, as the file intends.
    this.id = new Map();
    for (const [index, piece] of pieces.entries()) if (!this.id.has(piece)) this.id.set(piece, index);
    this.addDummyPrefix = addDummyPrefix;
    this.escapeWhitespaces = escapeWhitespaces;
    this.collapseWhitespaces = collapseWhitespaces;
    this.byteFallback = byteFallback;
  }

  /**
   * The model in a file, or an error naming the part this reader does not implement.
   *
   * `ModelProto` field 1 is a piece, 2 the trainer spec (3 = model_type: 0 unigram, 1 bpe,
   * 2 word, 3 char) and 3 the normalizer (2 = precompiled_charsmap, 3 = add_dummy_prefix,
   * 4 = remove_extra_whitespaces, 5 = escape_whitespaces).
   */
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

  /** The text as the model's normalizer would see it: spaces escaped, a dummy prefix, nada else. */
  normalise(text) {
    let out = String(text ?? "");
    if (this.collapseWhitespaces) out = out.replace(/[ \t]+/g, " ").trim();
    if (this.escapeWhitespaces) out = out.replace(/ /g, SPACE);
    if (this.addDummyPrefix) out = SPACE + out;
    return out;
  }

  /** One string to symbols: a character, or its bytes when the vocabulary lacks it. */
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

  /**
   * Text to token ids.
   *
   * The merges are the whole of it: at every step the best-scoring adjacent pair whose join
   * is a piece is merged, and the scan is restarted from the merge, which is what makes the
   * order the ranking rather than the position. A sentence is short enough that the restart
   * costs nothing measurable.
   */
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

  /** Ids back to text, byte pieces included. Used by the checks, and by nothing else yet. */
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
