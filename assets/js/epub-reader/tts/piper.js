import { GAP_S, loadRuntime, withStopPause } from "./kitten.js";
import { createPhonemizer } from "./g2p-en.js";

export const PIPER_MAX_PHON = 256;

export const PUNCTUATION_FOR_ESPEAK = { ":": ";" };

export const TO_ESPEAK = {
  O: "oʊ",
  A: "eɪ",
  I: "aɪ",
  W: "aʊ",
  Y: "ɔɪ",
  "ᵊ": "ə",
  T: "t",
  "ʤ": "dʒ",
  "ʧ": "tʃ",
  ɚ: "ə",
  ɝ: "ɜː",
};

const CENTRED = {
  i: "ɪə",
  ɪ: "ɪə",
  e: "eə",
  ɛ: "ɛə",
  ʊ: "ʊə",
  ɑ: "ɑː",
  ɔ: "ɔː",
  ɜ: "ɜː",
  ʌ: "ɜː",
  ə: "ə",
  ɐ: "ə",
  ɚ: "ɜː",
};

const VOWELS = new Set(["i", "ɪ", "e", "ɛ", "æ", "a", "ɑ", "ɒ", "ɔ", "o", "ʊ", "u", "ʌ", "ə", "ɜ", "ɐ", "ᵻ"]);

const SPEAKABLE = /[^\s;:,.!?—…"'“”()\-]/;

const QUIET = 0.004;

const MAX_TAIL_S = 0.4;

const MARK_PAUSE = "..";

const CLAUSE_MARK = /[;:…]/;

const SENTENCE_MARK = /[.!?…;:]/;

function marked(phonemes, { sentences = false } = {}) {
  const marks = sentences ? SENTENCE_MARK : CLAUSE_MARK;
  let out = "";
  for (let at = 0; at < phonemes.length; at += 1) {
    const symbol = phonemes[at];

    out += at < phonemes.length - 1 && marks.test(symbol) ? MARK_PAUSE : symbol;
  }
  return out;
}

export function toEspeak(phonemes) {
  let mapped = "";
  for (const symbol of phonemes) {
    if (symbol === " ") {
      mapped += " ";
      continue;
    }
    mapped += TO_ESPEAK[symbol] ?? PUNCTUATION_FOR_ESPEAK[symbol] ?? symbol;
  }
  let out = "";
  for (let i = 0; i < mapped.length; i += 1) {
    const symbol = mapped[i];
    if (symbol === "ɹ") {

      let next = i + 1;
      while (next < mapped.length && (mapped[next] === "ˈ" || mapped[next] === "ˌ")) next += 1;
      const after = mapped[next] ?? "";
      if (!after || !VOWELS.has(after)) {

        if (out) out = out.slice(0, -1) + (CENTRED[out.at(-1)] ?? out.at(-1));
        continue;
      }
    }
    out += symbol;
  }

  return out.replace(/ +([,;:.!?])/g, "$1");
}

export class PiperVoice {
  constructor({ ort, session, phonemizer, ids, boundaries, sampleRate, voices, scales }) {
    this.ort = ort;
    this.session = session;
    this.phonemizer = phonemizer;
    this.ids = ids;
    this.boundaries = boundaries;
    this.sampleRate = sampleRate;
    this.voices = voices;
    this.scales = scales;
  }

  setCharacter({ noise, noiseW } = {}) {
    const clamp = (value, index) => {
      const number = Number(value);
      if (!Number.isFinite(number)) return;
      this.scales[index] = Math.min(1, Math.max(0, number));
    };
    clamp(noise, 0);
    clamp(noiseW, 2);
  }

  phonemesFor(sentence) {
    const misaki = this.phonemizer.phonemize(sentence);
    const espeak = toEspeak(misaki);
    const unsaid = new Set();
    for (const symbol of this.tokensFor(espeak).unsaid) unsaid.add(symbol);
    return { espeak, unsaid };
  }

  tokensFor(espeak) {
    const tokens = [];
    const unsaid = new Set();
    for (let i = 0; i < espeak.length; ) {
      const two = espeak.slice(i, i + 2);
      if (two.length === 2 && this.ids.has(two)) {
        tokens.push(two);
        i += 2;
        continue;
      }
      const one = espeak[i];
      if (this.ids.has(one)) tokens.push(one);
      else if (one !== " ") unsaid.add(one);
      i += 1;
    }
    return { tokens, unsaid };
  }

  idsFor(espeak) {
    const ids = [this.boundaries.bos, this.boundaries.pad];
    for (const token of this.tokensFor(espeak).tokens) {
      ids.push(this.ids.get(token), this.boundaries.pad);
    }
    ids.push(this.boundaries.eos);
    return ids;
  }

  async chunk(ids, scales) {
    const { ort } = this;
    const feeds = {
      input: new ort.Tensor("int64", BigInt64Array.from(ids.map((id) => BigInt(id))), [1, ids.length]),
      input_lengths: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]),
      scales: new ort.Tensor("float32", scales, [3]),
    };
    const out = await this.session.run(feeds);
    const data = out.output?.data ?? out[Object.keys(out)[0]].data;
    const audio = Float32Array.from(data);

    for (let i = 0; i < audio.length; i += 1) {
      if (audio[i] > 1) audio[i] = 1;
      else if (audio[i] < -1) audio[i] = -1;
    }
    let from = 0;
    while (from < audio.length && Math.abs(audio[from]) < QUIET) from += 1;

    let last = audio.length - 1;
    while (last > from && Math.abs(audio[last]) < QUIET) last -= 1;
    const keep = Math.round(this.sampleRate * MAX_TAIL_S);
    const to = Math.min(audio.length, last + 1 + keep);
    const trimmed = from < to ? audio.subarray(from, to) : audio;
    const fade = Math.min(120, Math.floor((last - from) / 8));
    for (let i = 0; i < fade; i += 1) {
      trimmed[i] *= i / fade;
      trimmed[last - from - i] *= i / fade;
    }
    return Float32Array.from(trimmed);
  }

  static pieces(phonemes) {
    if (phonemes.length <= PIPER_MAX_PHON) return phonemes ? [phonemes] : [];
    const chunks = [];
    let current = "";
    for (const sentence of phonemes.split(/(?<=[.!?…])\s*/)) {
      let rest = sentence.trim();
      while (rest.length > PIPER_MAX_PHON) {
        let cut = rest.lastIndexOf(" ", PIPER_MAX_PHON);
        if (cut <= 0) cut = PIPER_MAX_PHON;
        const piece = rest.slice(0, cut).trim();
        rest = rest.slice(cut).trim();
        if (current && current.length + 1 + piece.length > PIPER_MAX_PHON) {
          chunks.push(current);
          current = piece;
        } else {
          current = `${current} ${piece}`.trim();
        }
      }
      if (!rest) continue;
      if (current && current.length + 1 + rest.length > PIPER_MAX_PHON) {
        chunks.push(current);
        current = rest;
      } else {
        current = `${current} ${rest}`.trim();
      }
    }
    if (current) chunks.push(current);
    return chunks;
  }

  async say(sentence, options = {}) {

    const sentences = Boolean(options) && options.sentences === true;
    const { espeak, unsaid } = this.phonemesFor(sentence);
    if (!espeak.trim()) return new Float32Array(0);
    if (unsaid.size) {

      this.unsaid = [...unsaid];
    }

    const audio = await this.run(marked(espeak, { sentences }));

    return withStopPause(audio, sentence, this.sampleRate);
  }

  async run(phonemes) {
    const gap = Math.round(this.sampleRate * GAP_S);
    const parts = [];
    for (const piece of PiperVoice.pieces(phonemes)) {
      if (!SPEAKABLE.test(piece)) continue;
      const ids = this.idsFor(piece);
      if (ids.length < 3) continue;
      parts.push(await this.chunk(ids, this.scales));
    }
    if (!parts.length) return new Float32Array(0);
    const length = parts.reduce((sum, part) => sum + part.length, 0) + gap * (parts.length - 1);
    const joined = new Float32Array(length);
    let at = 0;
    for (const part of parts) {
      joined.set(part, at);
      at += part.length + gap;
    }
    return joined;
  }
}

export async function loadPiper({ files, pack }) {
  const names = Object.keys(files);

  const find = (...suffixes) => {
    for (const name of names) {
      const pathname = name.split("?")[0];
      if (suffixes.some((suffix) => pathname.endsWith(suffix))) return files[name];
    }
    return null;
  };
  const model = find(".onnx");
  const config = find(".onnx.json");
  const dictionary = find("cmu_misaki_us.json", "lexicon");
  const missing = { model, config, dictionary };
  for (const [what, buffer] of Object.entries(missing)) {
    if (!buffer) throw new Error(`the Piper voice pack is missing its ${what}`);
  }
  for (const name of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.wasm"]) {
    if (!names.some((entry) => entry.endsWith(name))) {
      throw new Error(`the Piper voice pack is missing its ${name}`);
    }
  }

  const asJson = (buffer) => JSON.parse(new TextDecoder().decode(new Uint8Array(buffer)));
  const voice = asJson(config);
  const map = voice?.phoneme_id_map ?? {};
  const ids = new Map();
  for (const [symbol, entry] of Object.entries(map)) {

    if (symbol === "^" || symbol === "$" || symbol === "_" || symbol === "") continue;
    ids.set(symbol, Number(entry[0]));
  }
  const boundaries = {
    bos: Number(map["^"]?.[0] ?? 1),
    eos: Number(map["$"]?.[0] ?? 2),
    pad: Number(map["_"]?.[0] ?? 0),
  };
  if (!ids.size) throw new Error("the Piper voice pack's phoneme map is empty");

  const ort = await loadRuntime();
  const session = await ort.InferenceSession.create(new Uint8Array(model), {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  });

  const vocab = {};
  for (const symbol of [...ids.keys(), ...Object.keys(TO_ESPEAK)]) vocab[symbol] = 0;
  const phonemizer = createPhonemizer({ vocab, dictionary: asJson(dictionary) });
  const inference = voice?.inference ?? {};
  return new PiperVoice({
    ort,
    session,
    phonemizer,
    ids,
    boundaries,
    sampleRate: Number(voice?.audio?.sample_rate) || 22050,
    voices: (pack?.voices ?? []).map((entry) => String(entry.id ?? "").toLowerCase()),
    scales: Float32Array.of(
      Number(inference.noise_scale ?? 0.5),

      Number(pack?.scales?.lengthScale ?? inference.length_scale ?? 1),
      Number(inference.noise_w ?? 0.333),
    ),
  });
}
