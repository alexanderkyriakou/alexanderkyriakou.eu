//
// Piper: a third kind of graph, and the first one whose front end is not this page's own.
//
// Piper's voices are VITS models trained on espeak-ng phonemes, English ones on
// `en-gb-x-rp`. The graph takes `input` int64 [1, N], `input_lengths` int64 [1] and
// `scales` float32 [3] — (noise_scale, length_scale, noise_w) — and returns one float32
// `output` [1, 1, 1, T] at the voice's own rate, 22,050 Hz for both of the en_GB voices
// here. There is no style table, no duration tensor, no speaker id: one file, one voice.
//
// The ids are Piper's own arrangement (`piper-phonemize`, `phoneme_ids.cpp`): the
// beginning-of-sentence symbol `^`, then every phoneme each followed by the pad `_`, then
// the end-of-sentence symbol `$`. A phoneme there is one Unicode code point — that is why
// the model's `phoneme_id_map` carries `oʊ` and `aɪ` as keys that can never match, and why
// this file maps symbol by symbol rather than assuming the map's keys are units.
//
// Which brings the one real difference from Kitten and Kokoro: `g2p-en.js` speaks
// misaki's alphabet, and misaki is American. Eleven of its 45 symbols are not espeak's
// (`O` is aɪ's cousin oʊ, `A` is eɪ, `T` is the flap espeak writes as `t`, `ʤ` and `ʧ`
// are one code point each there and two here, `ᵊ` is the schwa of "-le"), and those are
// translated here. The rest are shared IPA and pass through. The voices are non-rhotic,
// so a coda `ɹ` is dropped and the vowel before it takes its centring complement, as
// espeak's own RP voice does — that one pass moves agreement with espeak's output on 500
// CMU words from 76.0% to 77.8% by character, which is the only measurement available
// short of a listener.
//
// Measured against espeak-ng itself (the oracle this mapping was built with, `en-gb-x-rp`,
// 500 sampled dictionary words, edit distance over the phoneme string): 77.8% similar. The
// remaining difference is lexicon, not translation — misaki is an American dictionary, and
// where it says `ɑ` for "want" espeak says `ɒ`.
//
import { GAP_S, loadRuntime, withStopPause } from "./kitten.js";
import { createPhonemizer } from "./g2p-en.js";

/** Piper's own ceiling: `MAX_PHONEMES` in `piper-phonemize`. */
export const PIPER_MAX_PHON = 256;

/**
 * The punctuation misaki writes and espeak reads differently.
 *
 * A colon is not a pause to these graphs. `:` has a row of its own in every Piper voice's
 * `phoneme_id_map` (id 11), but the model learned nothing for it: measured through
 * `en_GB-cori-high`, the same clause pair takes 4.70 s with a colon between the clauses and
 * 5.24 s with a comma, and its longest silence in the colon version is the 0.24 s tail —
 * the clause break is simply not there, which is the "Cori rushes through the second
 * sentence" report. The semicolon's id 12 does hold a pause (0.286 s at the break, against
 * the comma's 0.302), and a semicolon is the nearest thing this voice has to a colon, so a
 * colon is handed to the graph as one.
 */
export const PUNCTUATION_FOR_ESPEAK = { ":": ";" };

/**
 * misaki's symbols that are not espeak's, and what espeak calls them.
 *
 * The vowel letters are misaki's shorthand (`g2p-en.js` explains why `A I O W Y` are
 * vowels there) and each expands to the two code points espeak writes. `ʤ`/`ʧ` are one
 * code point in misaki and two in espeak. `ᵊ` is the schwa of "table", which espeak writes
 * as a plain `ə`.
 */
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

/**
 * What a vowel becomes when the `ɹ` after it goes: RP's centring diphthongs and length marks.
 *
 * Only applied to a coda `ɹ` — one with no vowel after it. "Sorry" keeps its `ɹ` because
 * `i` follows; "car" loses it and lengthens to `ɑː`; "hear" becomes `ɪə`.
 */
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
/** Symbols that are pauses, not speech: a chunk of these does not get a run of the graph. */
const SPEAKABLE = /[^\s;:,.!?—…"'“”()\-]/;
/** Below this a sample is silence: the graph's own quiet at the head and tail of a run. */
const QUIET = 0.004;
/**
 * How much trailing silence a run may keep, in seconds.
 *
 * The head of a run is the `^` marker's silence and is cut. The tail is not: this voice puts
 * a real pause on a stop mark — measured through Piper's own aligner, a comma 58 ms, a
 * semicolon 46 ms and a full stop 244 ms — and cutting it made one sentence run into the
 * next with no stop at all, which is what "the stop marks aren't being considered" turned
 * out to be. Kept, but bounded, so an unusually long tail cannot become a gap of its own.
 */
const MAX_TAIL_S = 0.4;

/**
 * A mark written as the pause this voice can actually make.
 *
 * A mark inside a run is the model's own silence, and how long it is belongs to the corpus a
 * voice was trained on: measured on the samples' passage, Alba gives its full stop 436 ms and
 * its colon 209 ms, where a graph trained on read speech gives 69 and 89. Writing the mark
 * twice is the one lever that moves it, because the graph's duration predictor has a silence
 * for a mark and gives a longer one to two — measured, a full stop of 82 ms becomes 249 ms
 * written twice, and the passage's own marks read 381 and 247 ms with it. It costs nothing but one character, and
 * — unlike cutting the text into a run per clause — the pitch and timbre never reset, so the
 * passage is still read by one voice; and unlike finding the silence afterwards, the pause
 * cannot land anywhere but on the mark. Two copies is what it takes: three gave 278 ms, and
 * the point is to clear the 240 ms floor, not to reach a number.
 *
 * A semicolon is the exception that proves the measurement: repeated, it stays at 73–87 ms,
 * which is what "no pause at the colon" was. So a colon or a semicolon is written as the
 * period it already reaches the reader as (`PUNCTUATION_FOR_ESPEAK`), twice.
 *
 * The comma keeps its own silence, and a mark that ends the text is left alone: the pause at
 * the end is the run's own tail, which `chunk` already keeps and `withStopPause` floors.
 */
const MARK_PAUSE = "..";

/** Marks that are given a pause inside a run, and the punctuation that stands for them. */
const CLAUSE_MARK = /[;:…]/;

/** A sentence mark is only one when the caller's text holds whole sentences. */
const SENTENCE_MARK = /[.!?…;:]/;

/** The phoneme string with each internal mark written as its own pause. */
function marked(phonemes, { sentences = false } = {}) {
  const marks = sentences ? SENTENCE_MARK : CLAUSE_MARK;
  let out = "";
  for (let at = 0; at < phonemes.length; at += 1) {
    const symbol = phonemes[at];
    // The last character is the text's own end: its pause is the run's tail, not a mark inside.
    out += at < phonemes.length - 1 && marks.test(symbol) ? MARK_PAUSE : symbol;
  }
  return out;
}

/** misaki to espeak, symbol by symbol, with the non-rhotic pass over the result. */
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
      // What follows decides: a vowel means onset and the r stays. A stress mark is not a
      // phone, so it is looked through — "from" is `fɹˈʌm`, and reading the mark as the next
      // sound deleted the r and said "fʌm". That was a real defect, found by reading the
      // dictionary's own readings against espeak's.
      let next = i + 1;
      while (next < mapped.length && (mapped[next] === "ˈ" || mapped[next] === "ˌ")) next += 1;
      const after = mapped[next] ?? "";
      if (!after || !VOWELS.has(after)) {
        // A coda r: the vowel before it keeps a British colour instead.
        if (out) out = out.slice(0, -1) + (CENTRED[out.at(-1)] ?? out.at(-1));
        continue;
      }
    }
    out += symbol;
  }
  // A stop mark belongs to the word before it, not after a boundary of its own: Piper's own
  // string is `mˈæn,` and this file's phonemizer emits `mˈæn ,`, which put a 60 ms word
  // boundary in front of every comma the model was asked to pause on.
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

  /**
   * Piper's two character inputs, from the visitor's panel (§A4).
   *
   * The graph takes `(noise_scale, length_scale, noise_w)`: the first is how much variation
   * the sampler takes, the third how much of it lands on phoneme durations, and they are the
   * pack's own defaults until somebody moves them. `length_scale` — the middle one — is not
   * offered: speed is the playback rate, so a change of pace is not a re-synthesis.
   */
  setCharacter({ noise, noiseW } = {}) {
    const clamp = (value, index) => {
      const number = Number(value);
      if (!Number.isFinite(number)) return;
      this.scales[index] = Math.min(1, Math.max(0, number));
    };
    clamp(noise, 0);
    clamp(noiseW, 2);
  }

  /** What this voice will be given: espeak's phonemes, and the symbols it could not say. */
  phonemesFor(sentence) {
    const misaki = this.phonemizer.phonemize(sentence);
    const espeak = toEspeak(misaki);
    const unsaid = new Set();
    for (const symbol of this.tokensFor(espeak).unsaid) unsaid.add(symbol);
    return { espeak, unsaid };
  }

  /**
   * One phoneme string as the model's tokens, longest key first.
   *
   * Piper's `phoneme_id_map` is keyed by *phoneme*, not by code point, and five of its keys
   * are two code points long — `aɪ aʊ ɔɪ eɪ oʊ`. Its own `phonemes_to_ids` is handed a list
   * in which a diphthong is one element, so `eɪ` is id 164 and not `e` + `ɪ`, which is what
   * makes the difference between a diphthong and two monophthongs. Matching the longest key
   * the voice knows gets that right without a second table, and still falls back to a single
   * code point for everything else.
   *
   * The space is a token too — id 3 — and it is the word boundary: dropping it left the
   * model with no boundary at all, which is what made the first version read word by word.
   */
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

  /**
   * Piper's arrangement, exactly as `phoneme_ids.py` writes it: `^`, a pad, then each
   * phoneme followed by a pad, then `$` — no pad after the last phoneme before `$` beyond
   * the one the loop already added.
   */
  idsFor(espeak) {
    const ids = [this.boundaries.bos, this.boundaries.pad];
    for (const token of this.tokensFor(espeak).tokens) {
      ids.push(this.ids.get(token), this.boundaries.pad);
    }
    ids.push(this.boundaries.eos);
    return ids;
  }

  /** One run of the graph, trimmed of the silence it leaves at each end. */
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
    // The model can overshoot ±1, and a sample past full scale is a click.
    for (let i = 0; i < audio.length; i += 1) {
      if (audio[i] > 1) audio[i] = 1;
      else if (audio[i] < -1) audio[i] = -1;
    }
    let from = 0;
    while (from < audio.length && Math.abs(audio[from]) < QUIET) from += 1;
    // The last audible sample, and then at most MAX_TAIL_S of the silence after it.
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

  /** Phoneme chunks of at most PIPER_MAX_PHON, cut at sentence ends and then at spaces. */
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



  /**
   * One sentence: phonemes, chunks, runs, and the gaps between them.
   *
   * A sentence with nothing to say comes back as no samples at all, as Kitten's does: an
   * ornament paragraph is silence for the queue to skip, not an error that stops the
   * chapter (§B1).
   */
  async say(sentence, options = {}) {
    // The worker calls this as `say(text, voice, speed)`, so the flag is read off the object
    // rather than taken as a second parameter that a number would occupy.
    const sentences = Boolean(options) && options.sentences === true;
    const { espeak, unsaid } = this.phonemesFor(sentence);
    if (!espeak.trim()) return new Float32Array(0);
    if (unsaid.size) {
      // Not a failure — a symbol the voice has no row for is dropped, as Piper drops it —
      // but worth saying once, because a wrong mapping sounds like a missing word.
      this.unsaid = [...unsaid];
    }
    // One run for the whole text, with each internal mark written twice: one voice from the
    // first word to the last, and a pause on every mark that a listener can hear.
    const audio = await this.run(marked(espeak, { sentences }));
    // The graph's own full-stop pause is kept by `chunk`, so this usually changes nothing;
    // it matters for a sentence whose last token is not a stop mark.
    return withStopPause(audio, sentence, this.sampleRate);
  }

  /** One clause of phonemes: its chunks of the graph's limit, run and joined by the gap. */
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

/**
 * Load a Piper pack from the files the store already checked.
 *
 * The pack carries the graph, the voice's own `*.onnx.json` (its `phoneme_id_map`, the
 * three inference scales and its sample rate), the shared runtime and Kitten's copy of the
 * CMU dictionary, which is where the readings come from. Without the dictionary every word
 * is spelled by rule — the defect Kokoro shipped with and this pack does not repeat.
 */
export async function loadPiper({ files, pack }) {
  const names = Object.keys(files);
  // A shared file's key is a URL with its own `?v=`, so match the pathname.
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
    // `^`, `$` and `_` are the markers, not phonemes, and are named separately below. Every
    // other key is a phoneme — including `" "`, the word boundary, and the five
    // two-code-point diphthongs, which `tokensFor` prefers over one code point at a time.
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
  // The vocab handed to `g2p-en.js` is the alphabet this voice can say, so a symbol it has
  // no row for is dropped before the mapping rather than after it.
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
      // The pack may override `length_scale` — the one scale the panel never offered —
      // for a voice that reads staccato at its own config's 1.0. The registry entry is
      // the voice's own business; the graph's config stays the default.
      Number(pack?.scales?.lengthScale ?? inference.length_scale ?? 1),
      Number(inference.noise_w ?? 0.333),
    ),
  });
}
