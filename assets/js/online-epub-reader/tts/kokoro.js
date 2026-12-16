//
// Kokoro 82M: a second ONNX voice, and a different graph behind the same engine.
//
// Kokoro takes the same three inputs Kitten does — `input_ids` int64 [1, T], `style`
// float32 [1, 256], `speed` float32 [1] — and returns one output, `waveform`. Kitten
// returns a waveform and one duration per token, and §18.2's chunk arithmetic uses those
// durations to cut each run's lead and trail. Kokoro's released export has no durations
// tensor, so the trim here is the silence the graph left at each end rather than frames,
// and the fade is the same ~5 ms. Everything else — the phonemizer, the style table, the
// piece cutting, the 0.15 s gaps — is inherited from `KittenVoice`, not copied.
//
// Measured on the pack's own file before this was written (int8 weights, 92,361,116 B,
// ONNX Runtime 1.19.2 on CPU): inputs `input_ids` [1, T], `style` [1, 256], `speed` [1];
// output `waveform` [1, samples]. One voice's table is 510 rows of 256 floats, the same
// `[510, 256]` layout as pico, so `styleWidthOf` reads and checks it. The vocab is 115
// entries and covers every character `g2p-en.js` emits — Kokoro's tokens are the phonemes
// themselves — but the vocabulary says nothing about *which* phonemes a word has, and that
// is what the CMU dictionary is for: without it the rules read 61 of 76 words in a sample
// differently, "the" as θˈi rather than ðə. The pack names Kitten's copy of the dictionary
// as a shared file, the way every ONNX pack already names the runtime, so it is fetched
// once and kept once (§18.3's rule, applied to a second kind of file).
//
import { KittenVoice, STYLE_ROWS, loadRuntime, styleWidthOf } from "./kitten.js";
import { createPhonemizer } from "./g2p-en.js";

/**
 * Kokoro's start and end markers are both token 0.
 *
 * That is what makes the style row `T - 3`, `T` counting both markers: `kokoro-onnx`
 * builds `[0, *tokens, 0]` and then asks for `voice[min(len(tokens), 510) - 1]`, where its
 * `len(tokens)` is the phonemes alone. So a row is `phonemes - 1`, and with the two markers
 * in the array that is `T - 3`. Kitten's arrangement is `[0] + ids + [10] + [0]` with the
 * row `T - 1`, straight out of `kittentts2_tiny/model.py`; the two graphs index their
 * tables differently, and using one rule for both is how this pack spent its first months
 * reading the row trained for a longer sentence. Measured: the two rows give audio of the
 * same length and the same loudness with a correlation of -0.19, so this is not a detail.
 */
const START_TOKEN = 0;
const END_TOKEN = 0;

/** Below this a sample is silence: the graph's own quiet at the head and tail of a run. */
const QUIET = 0.004;

export class KokoroVoice extends KittenVoice {
  tokensFor(phonemes) {
    return [START_TOKEN, ...this.phonemizer.toIds(phonemes), END_TOKEN];
  }

  /**
   * The style row for a token string, markers included: `phonemes - 1`, clamped.
   *
   * Named rather than inlined because the suite asserts it against a known phoneme count:
   * an off-by-one here is inaudible in a test that only checks that sound came out.
   */
  rowFor(tokens) {
    return Math.min(Math.max(tokens.length - 3, 0), STYLE_ROWS - 1);
  }

  /** One run of the graph. No durations to trim by, so the trim is the silence itself. */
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
    // The model can overshoot ±1, and a sample past full scale is a click.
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

/**
 * Load a Kokoro pack from the files the store already checked.
 *
 * The pack carries the graph, its voice table, the token vocab, the shared runtime and a
 * CMU dictionary — the same 3,418,388 B file Kitten's pack carries, named by the same
 * absolute URL. Without it every word is spelled by rules and 80% of a sample reads
 * differently from the dictionary's reading; with it, Kokoro gets the readings the model
 * was trained on. A pack that omits the file still loads, spelling by rules, so an older
 * manifest is a slightly worse voice rather than a broken one.
 */
export async function loadKokoro({ files, pack }) {
  const names = Object.keys(files);
  // A key is the path the manifest declared, and a shared file's is a URL with its own
  // `?v=` on it — so the match is on the pathname, not the whole string.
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

