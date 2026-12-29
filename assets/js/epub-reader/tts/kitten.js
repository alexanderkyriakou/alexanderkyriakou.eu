import { createPhonemizer } from "./g2p-en.js";

export const MAX_PHON = 350;

export const STYLE_ROWS = 510;

const DEFAULT_STYLE_WIDTH = 256;
const START_TOKEN = 0;
const END_TOKEN = 10;
export const GAP_S = 0.15;

const SPEAKABLE = /[^\s;:,.!?—…"“”()]/;

export const QUIET = 0.004;

const STOP_PAUSE_MS = { ".": 240, "!": 240, "?": 240, "…": 260, ";": 160, ":": 160, ",": 90 };
const NO_MARK_PAUSE_MS = 140;

export function pauseFor(text) {
  const trimmed = String(text ?? "").trimEnd();
  const mark = trimmed.slice(-1);
  return STOP_PAUSE_MS[mark] ?? NO_MARK_PAUSE_MS;
}

export function trimQuiet(samples, sampleRate = 24000) {
  if (!samples.length) return samples;
  const window = Math.max(1, Math.round((Number(sampleRate) || 24000) * 0.02));
  let from = 0;
  let to = samples.length;

  let head = -1;
  for (let at = 0; at + window <= to; at += 1) {
    let energy = 0;
    for (let index = at; index < at + window; index += 1) energy += samples[index] * samples[index];
    if (Math.sqrt(energy / window) >= QUIET) {
      head = at;
      break;
    }
  }
  if (head < 0) return samples.subarray(0, 0);

  from = Math.max(0, head - window);

  while (to > from && Math.abs(samples[to - 1]) < QUIET) to -= 1;
  return from < to ? samples.subarray(from, to) : samples.subarray(0, 0);
}

export function withStopPause(samples, text, sampleRate, pauseMs = pauseFor(text)) {
  const rate = Number(sampleRate) || 24000;
  let tail = 0;
  for (let i = samples.length - 1; i >= 0 && Math.abs(samples[i]) < QUIET; i -= 1) tail += 1;
  const wanted = Math.round((pauseMs / 1000) * rate);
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

export const ORT_BASE = "/assets/js/epub-reader/tts/ort/1.22.0/";

const ORT_VERSION = "1.22.0";
const ORT_BUCKET = `https://models.alexanderkyriakou.eu/tts/ort/${ORT_VERSION}/`;

export async function loadRuntime() {

  const tried = [];
  for (const base of [ORT_BASE, ORT_BUCKET]) {
    try {
      const ort = ord(await import( `${base}ort.wasm.min.mjs`));

      ort.env.wasm.wasmPaths = base;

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

  async say(sentence, voiceId, speed) {
    const phonemes = this.phonemizer.phonemize(sentence);
    if (!phonemes.trim()) return new Float32Array(0);
    const style = this.styleFor(voiceId);
    const pieces = KittenVoice.pieces(phonemes);
    const gap = Math.round(this.sampleRate * GAP_S);
    const parts = [];
    for (const [index, piece] of pieces.entries()) {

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

export function styleWidthOf(samples, voiceCount) {
  const rows = STYLE_ROWS * Math.max(1, voiceCount);
  const exact = samples.length / rows;

  if (!Number.isInteger(exact) || exact <= 0) {
    throw new Error(
      `the voice table holds ${samples.length} floats, which is not ${voiceCount} voices of ${STYLE_ROWS} rows`,
    );
  }
  return exact;
}

export async function loadKitten({ files, pack }) {
  const names = Object.keys(files);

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
