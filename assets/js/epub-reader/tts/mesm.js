import { loadRuntime, withStopPause, QUIET } from "./kitten.js";
import { createPhonemizer } from "./g2p-en.js";

const START_TOKEN = 0;
const END_TOKEN = 0;

const MAX_PHON = 500;

const GAP_S = 0.15;

const LEAD_SILENCE_S = 0.06;

const SPEAKABLE = /[^\s;:,.!?—…"“”()]/;

function softKnee(samples) {
  for (let i = 0; i < samples.length; i += 1) {
    const abs = Math.abs(samples[i]);
    if (abs > 0.9) {
      const limited = 0.9 + 0.1 * Math.tanh((abs - 0.9) / 0.1);
      samples[i] = samples[i] < 0 ? -limited : limited;
    }
  }
  return samples;
}

function splitSentences(text) {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const parts = trimmed.split(/(?<=[.!?…])\s+/u).map((part) => part.trim()).filter(Boolean);
  return parts.length ? parts : [trimmed];
}

const decoder = new TextDecoder();

function json(buffer) {
  return JSON.parse(decoder.decode(new Uint8Array(buffer)));
}

export class MesmVoice {
  constructor({ ort, phonemizer, sampleRate, voiceOrder, graphs, gains }) {
    this.ort = ort;
    this.phonemizer = phonemizer;
    this.sampleRate = sampleRate;
    this.voices = voiceOrder;

    this.graphs = graphs;
    this.gains = gains;
  }

  async sessionFor(voiceId) {
    const wanted = String(voiceId ?? "").toLowerCase();
    let id = wanted;
    if (!this.graphs.has(id)) {

      id = this.voices[0] ?? "";
    }
    let entry = this.graphs.get(id);
    if (!entry) throw new Error(`the mesm pack has no graph for voice "${voiceId}"`);
    if (!entry.session) {
      entry.session = await this.ort.InferenceSession.create(new Uint8Array(entry.buffer), {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all",
      });
    }
    return { session: entry.session, gain: this.gains.get(id) ?? 1 };
  }

  tokensFor(phonemes) {
    return [START_TOKEN, ...this.phonemizer.toIds(phonemes), END_TOKEN];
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

  async chunk(session, tokens, speed) {
    const { ort } = this;
    const feeds = {
      input_ids: new ort.Tensor("int64", BigInt64Array.from(tokens.map((id) => BigInt(id))), [1, tokens.length]),
      speed: new ort.Tensor("float32", Float32Array.of(speed), [1]),
    };
    const out = await session.run(feeds);
    const waveform = out.waveform?.data ?? out[Object.keys(out)[0]].data;
    return Float32Array.from(waveform);
  }

  async say(sentence, voiceId, speed) {
    const phonemes = this.phonemizer.phonemize(sentence);
    if (!phonemes.trim()) return new Float32Array(0);
    const { session, gain } = await this.sessionFor(voiceId);
    const pieces = MesmVoice.pieces(phonemes);
    const gap = Math.round(this.sampleRate * GAP_S);
    const parts = [];
    for (const piece of pieces) {
      if (!SPEAKABLE.test(piece)) continue;
      const tokens = this.tokensFor(piece);
      if (tokens.length < 3) continue;
      const audio = await this.chunk(session, tokens, speed || 1);
      if (gain !== 1) {
        for (let i = 0; i < audio.length; i += 1) audio[i] *= gain;
      }
      parts.push(audio);
    }
    if (!parts.length) return new Float32Array(0);
    const length = parts.reduce((sum, part) => sum + part.length, 0) + gap * (parts.length - 1);
    const joined = new Float32Array(length);
    let at = 0;
    for (const part of parts) {
      joined.set(part, at);
      at += part.length + gap;
    }

    softKnee(joined);
    for (let i = 0; i < joined.length; i += 1) {
      if (joined[i] > 1) joined[i] = 1;
      else if (joined[i] < -1) joined[i] = -1;
    }

    const rate = this.sampleRate;
    const windowSamples = Math.max(1, Math.round(rate * 0.02));
    let loudest = 0;
    for (let at = 0; at + windowSamples <= joined.length; at += windowSamples) {
      let energy = 0;
      for (let index = at; index < at + windowSamples; index += 1) energy += joined[index] * joined[index];
      const level = Math.sqrt(energy / windowSamples);
      if (level > loudest) loudest = level;
    }
    const speechFloor = Math.min(0.02, Math.max(QUIET, loudest * 0.1));
    let speechAt = joined.length;
    for (let at = 0; at + windowSamples <= joined.length; at += windowSamples) {
      let energy = 0;
      for (let index = at; index < at + windowSamples; index += 1) energy += joined[index] * joined[index];
      if (Math.sqrt(energy / windowSamples) >= speechFloor) {
        speechAt = at;
        break;
      }
    }

    let start = speechAt;
    const crossingWindow = Math.max(1, Math.round(rate * 0.002));
    for (let back = 0; back <= crossingWindow; back += 1) {
      const index = speechAt - back;
      if (index > 0 && (joined[index] >= 0) !== (joined[index - 1] >= 0)) {
        start = index;
        break;
      }
    }
    let from = start;
    let to = joined.length;
    while (to > from && Math.abs(joined[to - 1]) < QUIET) to -= 1;
    const voice = from < to ? joined.subarray(from, to) : joined.subarray(0, 0);

    if (!voice.length) return new Float32Array(0);

    const lead = Math.round(rate * LEAD_SILENCE_S);
    const withLead = new Float32Array(lead + voice.length);
    withLead.set(voice, lead);
    return withStopPause(withLead, sentence, rate);
  }
}

export async function loadMesm({ files, pack }) {
  const names = Object.keys(files);
  const pathname = (name) => name.split("?")[0];
  const find = (...suffixes) => {
    for (const name of names) {
      if (suffixes.some((suffix) => pathname(name).endsWith(suffix))) return files[name];
    }
    return null;
  };
  const vocab = find("vocab.json");
  const dictionary = find("cmu_misaki_us.json", "lexicon");
  if (!vocab) throw new Error("the mesm voice pack is missing its vocab.json");
  for (const name of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.wasm"]) {
    if (!names.some((entry) => entry.endsWith(name))) {
      throw new Error(`the mesm voice pack is missing its ${name}`);
    }
  }

  const voiceOrder = (pack?.voices ?? []).map((voice) => String(voice.id ?? "").toLowerCase());
  const gains = new Map(
    (pack?.voices ?? []).map((voice) => [String(voice.id ?? "").toLowerCase(), Number(voice.gain) || 1]),
  );

  const graphs = new Map();
  for (const id of voiceOrder) {
    const buffer = id === "heart" ? find("heart-v2f.onnx") : find(`${id}.onnx`);
    if (!buffer) throw new Error(`the mesm voice pack is missing its graph for "${id}"`);
    graphs.set(id, { buffer, session: null });
  }

  const ort = await loadRuntime();
  const phonemizer = createPhonemizer({
    vocab: json(vocab),
    dictionary: dictionary ? json(dictionary) : {},
  });
  return new MesmVoice({
    ort,
    phonemizer,
    sampleRate: Number(pack?.sampleRate) || 24000,
    voiceOrder,
    graphs,
    gains,
  });
}
