//
// The ONNX voice: Kitten TTS 2, through ONNX Runtime Web, in this worker.
//
// §18.2 is the contract, taken from `kittenml` 0.9.9's `kittentts2_tiny/model.py`:
// `input_ids` int64 [1, T], `style` float32 [1, 256], `speed` float32 [1] in;
// a waveform and one duration per frame out. The tokens are [0] + phoneme ids +
// [10, 0]; the style row is `min(T - 1, 509)` of the voice's own [510, 256] table;
// the first chunk keeps its leading pause and every later one loses it; the end
// token's frames are always cut; each end gets a ~5 ms fade; chunks are joined with
// 0.15 s of silence. Get any of that wrong and it still makes a sound — which is
// why the page is compared against a Python reference rather than listened to.
//
// The runtime itself travels in the pack (11,279,369 B of WebAssembly and glue),
// because §3 allows no CDN at runtime. It is fetched from the bucket once, hashed and
// kept, and *served* from a path on this origin by the service worker — a blob URL cannot
// answer the relative specifier the runtime resolves for its own thread proxy, which is
// measured in §18.3 and in `sw.js`'s `ortReply`.

import { createPhonemizer } from "./g2p-en.js";

/** Misaki's own limit: text of more than this many phonemes is cut, as in training. */
export const MAX_PHON = 350;
/** Rows in a voice's style table, from `[510, width]`. */
export const STYLE_ROWS = 510;
/**
 * The style width, unless the pack says otherwise.
 *
 * Pico's table is `[510, 256]`; the mini family's is `[510, 128]` (`style_dim` in its
 * `config.json`). Nothing about the queue, the tokens or the chunk arithmetic changes with
 * it, so the width is a number the pack carries rather than a constant in this file — which
 * is what makes a second, larger voice a pack and not a rewrite.
 */
const DEFAULT_STYLE_WIDTH = 256;
const START_TOKEN = 0;
const END_TOKEN = 10;
export const GAP_S = 0.15;
/** Anything that is not a pause mark: what is left when a chunk has a sound in it. */
const SPEAKABLE = /[^\s;:,.!?—…"“”()]/;

/** Below this a sample is silence, at the end of a run as much as anywhere. */
export const QUIET = 0.004;

/**
 * What a stop mark earns at the end of a sentence, in milliseconds.
 *
 * Every engine trims its own ends, and a full stop's pause is *at* the end — so the reader
 * played sentence after sentence with no stop between them. Piper's graph gives its `.` 244 ms
 * of its own (measured through Piper's aligner); Kitten cuts its trailing token and Kokoro
 * trims to the last audible sample, so neither has any. This is the floor, not a replacement:
 * a run that already ends in a pause keeps it, and only a shorter one is topped up.
 */
const STOP_PAUSE_MS = { ".": 240, "!": 240, "?": 240, "…": 260, ";": 160, ":": 160, ",": 90 };
const NO_MARK_PAUSE_MS = 140;

/** How much silence this sentence should end with. */
export function pauseFor(text) {
  const trimmed = String(text ?? "").trimEnd();
  const mark = trimmed.slice(-1);
  return STOP_PAUSE_MS[mark] ?? NO_MARK_PAUSE_MS;
}

/**
 * The samples, with at least the pause their final stop mark earns.
 *
 * Counted against what is already there — an engine whose graph ends in 300 ms of its own
 * silence is left alone — so the rule is one place rather than three.
 */
export function withStopPause(samples, text, sampleRate) {
  const rate = Number(sampleRate) || 24000;
  let tail = 0;
  for (let i = samples.length - 1; i >= 0 && Math.abs(samples[i]) < QUIET; i -= 1) tail += 1;
  const wanted = Math.round((pauseFor(text) / 1000) * rate);
  if (tail >= wanted) return samples;
  const padded = new Float32Array(samples.length + (wanted - tail));
  padded.set(samples, 0);
  return padded;
}

const decoder = new TextDecoder();

function text(buffer) {
  return decoder.decode(new Uint8Array(buffer));
}

function json(buffer) {
  return JSON.parse(text(buffer));
}

/**
 * ONNX Runtime, from the copy the pack put in this browser.
 *
 * The runtime travels in the pack (11,279,369 B of WebAssembly and glue, §18.1) and is
 * fetched from the bucket once, hashed, and kept; but it is *served* from `ORT_BASE`, a
 * path on this origin that the service worker answers out of the cache. That is not
 * tidiness: ONNX Runtime loads its thread proxy and its `.wasm` relative to the module's
 * URL, and a `blob:` URL cannot resolve a relative specifier — measured, it fails with
 * "no available backend found". A first-party path resolves, offline, with nothing
 * reaching the network and no CDN anywhere in the picture.
 */
export const ORT_BASE = "/assets/js/online-epub-reader/tts/ort/1.22.0/";

/** The version directory, and where those same three files really live (§18.1). */
const ORT_VERSION = "1.22.0";
const ORT_BUCKET = `https://models.alexanderkyriakou.eu/tts/ort/${ORT_VERSION}/`;

export async function loadRuntime() {
  // Two bases, in this order, and the second one is a bug report answered.
  //
  // `ORT_BASE` is the first-party path the service worker answers out of the cache the pack
  // was installed into: offline, nothing fetched twice, and the whole point of §18.3. But
  // that route exists only while a worker is *controlling* the page. A reader whose page had
  // none — a first visit before the worker took over, a browser that refused the worker, a
  // page at an address that is not a secure context — met "the local voice could not be
  // loaded" on every ONNX pack, while tiny-voca kept working: its one file is read from
  // Cache Storage directly and never imported by URL. The bytes are the pack's own and
  // already installed, and the bucket they came from (this site's own origin, not a CDN) is
  // the honest fallback.
  const tried = [];
  for (const base of [ORT_BASE, ORT_BUCKET]) {
    try {
      const ort = ord(await import(/* @vite-ignore */ `${base}ort.wasm.min.mjs`));
      // The runtime resolves its own thread proxy and `.wasm` against this, so each attempt
      // names the base its own glue came from.
      ort.env.wasm.wasmPaths = base;
      // Threads, when the page is allowed them. The runtime's threads are Web Workers over a
      // `SharedArrayBuffer`, which a browser hands out only to a cross-origin isolated page
      // (COOP `same-origin` and COEP `require-corp` on the document, the worker script and
      // this runtime — `_headers` and `sw.js`), and only from the first-party copy: the
      // browser refuses to start a worker whose own script came without COEP, which is what
      // the bucket's copy of this module is, and a refused pthread worker is not a smaller
      // thread pool but a session that never opens. So the bucket fallback asks for one
      // thread, as every measurement in this tree was taken; `proxy` stays off either way —
      // it moves the whole session to another thread, it does not add one.
      const threaded = crossOriginIsolated && base === ORT_BASE;
      ort.env.wasm.numThreads = threaded ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
      ort.env.wasm.proxy = false;
      ort.env.logLevel = "error";
      return ort;
    } catch (error) {
      tried.push(`${base} — ${error?.message ?? error}`);
    }
  }
  throw new Error(`the ONNX runtime could not be started (${tried.join("; ")})`);
}

/** The glue may arrive as `default` or as named exports, depending on how it was bundled. */
function ord(module) {
  if (module?.env && module?.InferenceSession) return module;
  if (module?.default?.env) return module.default;
  throw new Error("the ONNX runtime loaded but exports no InferenceSession");
}

export class KittenVoice {
  constructor({ ort, session, phonemizer, samples, voices, sampleRate, voiceOrder, styleWidth }) {
    this.ort = ort;
    this.session = session;
    this.phonemizer = phonemizer;
    this.styles = samples;
    this.voices = voices;
    this.sampleRate = sampleRate;
    this.order = voiceOrder;
    this.styleWidth = styleWidth || DEFAULT_STYLE_WIDTH;
  }

  /** A voice id ("eleanor") or a position, as a row range in the style table. */
  styleFor(voiceId) {
    const wanted = String(voiceId ?? "").toLowerCase();
    let index = this.order.findIndex((entry) => entry === wanted);
    if (index < 0) index = Number.isInteger(Number(voiceId)) ? Number(voiceId) : 0;
    const width = this.styleWidth;
    const at = Math.max(0, Math.min(index, this.order.length - 1)) * STYLE_ROWS * width;
    return this.styles.subarray(at, at + STYLE_ROWS * width);
  }

  tokensFor(phonemes) {
    const ids = this.phonemizer.toIds(phonemes);
    return [START_TOKEN, ...ids, END_TOKEN, START_TOKEN];
  }

  /** One run of the graph, and the chunk arithmetic of §18.2 around it. */
  async chunk(tokens, style, speed, keepStart) {
    const { ort } = this;
    const width = this.styleWidth;
    const row = Math.min(tokens.length - 1, STYLE_ROWS - 1);
    const styleRow = new Float32Array(width);
    styleRow.set(style.subarray(row * width, row * width + width));
    const feeds = {
      input_ids: new ort.Tensor("int64", BigInt64Array.from(tokens.map((id) => BigInt(id))), [1, tokens.length]),
      style: new ort.Tensor("float32", styleRow, [1, width]),
      speed: new ort.Tensor("float32", Float32Array.of(speed), [1]),
    };
    const out = await this.session.run(feeds);
    const waveform = out.waveform?.data ?? out[Object.keys(out)[0]].data;
    const durations = out.durations?.data ?? out[Object.keys(out)[1]].data;

    let total = 0;
    for (const value of durations) total += Number(value);
    const samples = Math.max(1, Math.round(waveform.length / Math.max(total, 1)));
    const first = Number(durations[0] ?? 0);
    const last = Number(durations[durations.length - 1] ?? 0);
    const lead = keepStart ? 0 : Math.max(0, first - 1) * samples;
    const trail = Math.max(0, last - 1) * samples;

    let audio;
    if (lead + trail + samples < waveform.length) {
      const end = trail ? waveform.length - trail : waveform.length;
      audio = Float32Array.from(waveform.subarray(lead, end));
    } else {
      audio = Float32Array.from(waveform);
    }
    // The model can overshoot ±1, and a sample past full scale is a click.
    for (let i = 0; i < audio.length; i += 1) {
      if (audio[i] > 1) audio[i] = 1;
      else if (audio[i] < -1) audio[i] = -1;
    }
    const fade = Math.min(120, Math.floor(audio.length / 8));
    for (let i = 0; i < fade; i += 1) {
      audio[i] *= i / fade;
      audio[audio.length - 1 - i] *= i / fade;
    }
    return audio;
  }

  /** Phoneme chunks of at most MAX_PHON, cut at sentence ends and then at spaces. */
  static pieces(phonemes) {
    if (phonemes.length <= MAX_PHON) return phonemes ? [phonemes] : [];
    const chunks = [];
    let current = "";
    for (const sentence of phonemes.split(/(?<=[.!?…。！？।])\s*/)) {
      let rest = sentence.trim();
      while (rest.length > MAX_PHON) {
        let cut = rest.lastIndexOf(" ", MAX_PHON);
        if (cut <= 0) cut = MAX_PHON;
        const piece = rest.slice(0, cut).trim();
        rest = rest.slice(cut).trim();
        if (current && current.length + 1 + piece.length > MAX_PHON) {
          chunks.push(current);
          current = piece;
        } else {
          current = `${current} ${piece}`.trim();
        }
      }
      if (!rest) continue;
      if (current && current.length + 1 + rest.length > MAX_PHON) {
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
   * A sentence with nothing to say — every run of it punctuation, which an ornament
   * paragraph is — comes back as no samples at all. That is §B1's second fix: silence for
   * the queue to skip, not an error to throw, because a throw stops the chapter.
   */
  async say(sentence, voiceId, speed) {
    const phonemes = this.phonemizer.phonemize(sentence);
    if (!phonemes.trim()) return new Float32Array(0);
    const style = this.styleFor(voiceId);
    const pieces = KittenVoice.pieces(phonemes);
    const gap = Math.round(this.sampleRate * GAP_S);
    const parts = [];
    for (const [index, piece] of pieces.entries()) {
      // A chunk of nothing but punctuation — a dash, a stray quote — is not a sentence and
      // does not get a run of the graph.
      if (!SPEAKABLE.test(piece)) continue;
      const tokens = this.tokensFor(piece);
      if (tokens.length < 3) continue;
      parts.push(await this.chunk(tokens, style, speed, index === 0));
    }
    if (!parts.length) return new Float32Array(0);
    const length = parts.reduce((sum, part) => sum + part.length, 0) + gap * (parts.length - 1);
    const joined = new Float32Array(length);
    let at = 0;
    for (const part of parts) {
      joined.set(part, at);
      at += part.length + gap;
    }
    return withStopPause(joined, sentence, this.sampleRate);
  }
}

/**
 * How wide one style row is: `[510, style_dim]`, and the pack already says which.
 *
 * The voice table is `voices × 510 × width` floats, so the width is the table divided by
 * what the manifest says is in it — pico is 256, the mini family 128 — and it is checked
 * rather than assumed. A table that does not divide evenly by the pack's voice list means
 * the manifest and the file disagree, and that is a line to the reader, not a guess.
 */
export function styleWidthOf(samples, voiceCount) {
  const rows = STYLE_ROWS * Math.max(1, voiceCount);
  const exact = samples.length / rows;
  // No fallback to the pack's `config.json`: mini's says `style_dim: 128` while every voice in
  // its archive measures [510, 256], so the config would slice the style row at the wrong
  // width and produce noise rather than a voice. The table is the only witness.
  if (!Number.isInteger(exact) || exact <= 0) {
    throw new Error(
      `the voice table holds ${samples.length} floats, which is not ${voiceCount} voices of ${STYLE_ROWS} rows`,
    );
  }
  return exact;
}

/**
 * Load a Kitten pack from the files the store already checked.
 *
 * `files` is `{ path: ArrayBuffer }`, keyed by the name the manifest declares: the
 * graph, `voices.f32`, `vocab.json`, `cmu_misaki_us.json` and the runtime's three
 * files. Which one is which is read from the manifest, not guessed from the order.
 */
export async function loadKitten({ files, pack }) {
  const names = Object.keys(files);
  // A key is the path the manifest declared, and a shared file's is a URL with its own
  // `?v=` on it — so the match is on the pathname, not the whole string. Kitten lived
  // without this while pico was its only pack, because pico's dictionary is its own file
  // with a bare name; nano names pico's dictionary by absolute URL, and without the split
  // the dictionary was "missing" and the pack would not load.
  const find = (...suffixes) => {
    for (const name of names) {
      const pathname = name.split("?")[0];
      if (suffixes.some((suffix) => pathname.endsWith(suffix))) return files[name];
    }
    return null;
  };
  const model = find(".onnx");
  const voices = find("voices.f32");
  const vocab = find("vocab.json");
  const dictionary = find("cmu_misaki_us.json");
  // The runtime's three files are in the pack — so they are fetched, checked and kept —
  // but what is handed to ONNX Runtime is the path, not the bytes (§18.3).
  const missing = { model, voices, vocab, dictionary };
  for (const [what, buffer] of Object.entries(missing)) {
    if (!buffer) throw new Error(`the ONNX voice pack is missing its ${what}`);
  }
  for (const name of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.wasm"]) {
    if (!names.some((entry) => entry.endsWith(name))) {
      throw new Error(`the ONNX voice pack is missing its ${name}`);
    }
  }

  const ort = await loadRuntime();
  const session = await ort.InferenceSession.create(new Uint8Array(model), {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  });
  const samples = new Float32Array(voices, 0, voices.byteLength / 4);
  const phonemizer = createPhonemizer({ vocab: json(vocab), dictionary: json(dictionary) });
  const voiceOrder = (pack?.voices ?? []).map((voice) => String(voice.id ?? "").toLowerCase());
  const styleWidth = styleWidthOf(samples, voiceOrder.length);
  return new KittenVoice({
    ort,
    session,
    phonemizer,
    samples,
    voices: voiceOrder,
    sampleRate: Number(pack?.sampleRate) || 24000,
    voiceOrder,
    styleWidth,
  });
}
