import { KittenVoice, STYLE_ROWS, loadRuntime, styleWidthOf } from "./kitten.js";
import { createPhonemizer } from "./g2p-en.js";

const START_TOKEN = 0;
const END_TOKEN = 0;

const QUIET = 0.004;

export class KokoroVoice extends KittenVoice {
  tokensFor(phonemes) {
    return [START_TOKEN, ...this.phonemizer.toIds(phonemes), END_TOKEN];
  }

  rowFor(tokens) {
    return Math.min(Math.max(tokens.length - 3, 0), STYLE_ROWS - 1);
  }

  async chunk(tokens, style, speed) {
    const { ort } = this;
    const width = this.styleWidth;
    const row = this.rowFor(tokens);
    const styleRow = new Float32Array(width);
    styleRow.set(style.subarray(row * width, row * width + width));
    const feeds = {
      input_ids: new ort.Tensor("int64", BigInt64Array.from(tokens.map((id) => BigInt(id))), [1, tokens.length]),
      style: new ort.Tensor("float32", styleRow, [1, width]),
      speed: new ort.Tensor("float32", Float32Array.of(speed), [1]),
    };
    const out = await this.session.run(feeds);
    const waveform = out.waveform?.data ?? out[Object.keys(out)[0]].data;
    const audio = Float32Array.from(waveform);

    for (let i = 0; i < audio.length; i += 1) {
      if (audio[i] > 1) audio[i] = 1;
      else if (audio[i] < -1) audio[i] = -1;
    }
    let from = 0;
    let to = audio.length;
    while (from < to && Math.abs(audio[from]) < QUIET) from += 1;
    while (to > from && Math.abs(audio[to - 1]) < QUIET) to -= 1;
    const trimmed = from < to ? audio.subarray(from, to) : audio;
    const fade = Math.min(120, Math.floor(trimmed.length / 8));
    for (let i = 0; i < fade; i += 1) {
      trimmed[i] *= i / fade;
      trimmed[trimmed.length - 1 - i] *= i / fade;
    }
    return Float32Array.from(trimmed);
  }
}

export async function loadKokoro({ files, pack }) {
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
  const dictionary = find("cmu_misaki_us.json", "lexicon");
  const missing = { model, voices, vocab };
  for (const [what, buffer] of Object.entries(missing)) {
    if (!buffer) throw new Error(`the Kokoro voice pack is missing its ${what}`);
  }
  for (const name of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.wasm"]) {
    if (!names.some((entry) => entry.endsWith(name))) {
      throw new Error(`the Kokoro voice pack is missing its ${name}`);
    }
  }

  const ort = await loadRuntime();
  const session = await ort.InferenceSession.create(new Uint8Array(model), {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  });
  const samples = new Float32Array(voices, 0, voices.byteLength / 4);
  const asJson = (buffer) => JSON.parse(new TextDecoder().decode(new Uint8Array(buffer)));
  const phonemizer = createPhonemizer({ vocab: asJson(vocab), dictionary: dictionary ? asJson(dictionary) : {} });
  const voiceOrder = (pack?.voices ?? []).map((voice) => String(voice.id ?? "").toLowerCase());
  const styleWidth = styleWidthOf(samples, voiceOrder.length);
  return new KokoroVoice({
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
