import { loadRuntime, trimQuiet, withStopPause } from "./kitten.js";
import { createPhonemizer } from "./g2p-en.js";

const COMMIT = 8;

const LOOKAHEAD = 8;

const BOS = 0;
const EOS = 0;

const FIXED = new Set(["phoneme_chunk", "voice_vec", "commit_len"]);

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

function blank(ort, type, dims) {
  const shape = dims.map((dim) => (Number.isInteger(dim) && dim > 0 ? dim : 1));
  const total = shape.reduce((product, dim) => product * dim, 1);
  const data =
    type === "int64"
      ? new BigInt64Array(total)
      : type === "int32"
        ? new Int32Array(total)
        : type === "bool" || type === "uint8"
          ? new Uint8Array(total)
          : new Float32Array(total);
  return new ort.Tensor(type, data, shape);
}

function metaOf(session, name) {
  const meta = session.inputMetadata;
  let entry = null;
  if (Array.isArray(meta)) entry = meta.find((candidate) => candidate.name === name) ?? null;
  else if (meta && typeof meta === "object") entry = meta[name] ?? null;
  if (!entry) return null;

  return { name, type: entry.type ?? "float32", dims: entry.shape ?? entry.dims ?? [] };
}

export class ChotuVoice {
  constructor({ ort, session, phonemizer, sampleRate, voiceOrder, vectors }) {
    this.ort = ort;
    this.session = session;
    this.phonemizer = phonemizer;
    this.sampleRate = sampleRate;
    this.voices = voiceOrder;
    this.vectors = vectors;
    this.state = session.inputNames
      .filter((name) => !FIXED.has(name))
      .map((name) => {
        const meta = metaOf(session, name);
        if (!meta?.dims?.length) throw new Error(`the Chotu graph did not declare the shape of ${name}`);
        return { name, type: meta.type ?? "float32", dims: meta.dims };
      });
    this.stateOutputs = session.outputNames.slice(1);
    const voice = metaOf(session, "voice_vec");
    this.vectorWidth = Number(voice?.dims?.[1]) || 224;
  }

  vectorFor(voiceId) {
    const wanted = String(voiceId ?? "").toLowerCase();
    let index = this.voices.indexOf(wanted);
    if (index < 0) index = Number.isInteger(Number(voiceId)) ? Number(voiceId) : 0;
    const at = Math.max(0, Math.min(index, this.vectors.length - 1));
    return this.vectors[at] ?? new Float32Array(this.vectorWidth);
  }

  nextState(result, index) {
    const name = this.state[index].name;
    return (
      result[name] ??
      result[`new_${name}`] ??
      result[`${name}_out`] ??
      result[this.stateOutputs[index]] ??
      null
    );
  }

  initialState() {
    const state = {};
    for (const entry of this.state) state[entry.name] = blank(this.ort, entry.type, entry.dims);
    return state;
  }

  async say(sentence, voiceId) {

    const parts = splitSentences(String(sentence ?? ""));
    if (parts.length <= 1) return this.sayOne(String(sentence ?? ""), voiceId);
    const made = [];
    let total = 0;
    for (const part of parts) {
      const audio = await this.sayOne(part, voiceId);
      if (audio.length) {
        made.push(audio);
        total += audio.length;
      }
    }
    if (!total) return new Float32Array(0);
    const joined = new Float32Array(total);
    let offset = 0;
    for (const audio of made) {
      joined.set(audio, offset);
      offset += audio.length;
    }
    return joined;
  }

  async sayOne(sentence, voiceId) {
    const phonemes = this.phonemizer.phonemize(sentence);
    if (!phonemes.trim()) return new Float32Array(0);
    const ids = [BOS, ...this.phonemizer.toIds(phonemes), EOS];
    if (ids.length <= 2) return new Float32Array(0);

    const vector = this.vectorFor(voiceId);
    let state = this.initialState();
    const parts = [];
    let total = 0;
    let at = 0;
    while (at < ids.length) {
      const commit = Math.min(COMMIT, ids.length - at);
      const chunk = ids.slice(at, Math.min(ids.length, at + commit + LOOKAHEAD));
      const feeds = {
        ...state,
        phoneme_chunk: new this.ort.Tensor(
          "int64",
          BigInt64Array.from(chunk.map((id) => BigInt(id))),
          [1, chunk.length],
        ),
        voice_vec: new this.ort.Tensor("float32", Float32Array.from(vector), [1, this.vectorWidth]),
        commit_len: new this.ort.Tensor("int64", BigInt64Array.from([BigInt(commit)]), [1]),
      };
      const result = await this.session.run(feeds);

      const audio = result[this.session.outputNames[0]];
      if (audio?.data?.length) {
        parts.push(Float32Array.from(audio.data));
        total += audio.data.length;
      }
      for (const [index] of this.state.entries()) {
        const next = this.nextState(result, index);
        if (next) state[this.state[index].name] = next;
      }
      at += commit;
    }
    if (!total) return new Float32Array(0);

    const joined = new Float32Array(total);
    let offset = 0;
    for (const part of parts) {
      joined.set(part, offset);
      offset += part.length;
    }

    for (let i = 0; i < joined.length; i += 1) {
      if (joined[i] > 1) joined[i] = 1;
      else if (joined[i] < -1) joined[i] = -1;
    }

    return withStopPause(Float32Array.from(trimQuiet(joined, this.sampleRate)), sentence, this.sampleRate);
  }
}

export async function loadChotu({ files, pack }) {
  const names = Object.keys(files);
  const pathname = (name) => name.split("?")[0];
  const find = (...suffixes) => {
    for (const name of names) {
      if (suffixes.some((suffix) => pathname(name).endsWith(suffix))) return files[name];
    }
    return null;
  };
  const model = find(".onnx");
  const vocab = find("vocab.json");
  const dictionary = find("cmu_misaki_us.json", "lexicon");
  const missing = { model, vocab };
  for (const [what, buffer] of Object.entries(missing)) {
    if (!buffer) throw new Error(`the Chotu voice pack is missing its ${what}`);
  }
  for (const name of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.wasm"]) {
    if (!names.some((entry) => entry.endsWith(name))) {
      throw new Error(`the Chotu voice pack is missing its ${name}`);
    }
  }

  const ort = await loadRuntime();
  const session = await ort.InferenceSession.create(new Uint8Array(model), {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  });
  const voiceOrder = (pack?.voices ?? []).map((voice) => String(voice.id ?? "").toLowerCase());
  const vectors = voiceOrder.map((id) => {
    const buffer = find(`voices/${id}.bin`);
    if (!buffer) throw new Error(`the Chotu voice pack is missing its ${id} vector`);
    return new Float32Array(buffer, 0, buffer.byteLength / 4);
  });
  const phonemizer = createPhonemizer({
    vocab: json(vocab),
    dictionary: dictionary ? json(dictionary) : {},
  });
  return new ChotuVoice({
    ort,
    session,
    phonemizer,
    sampleRate: Number(pack?.sampleRate) || 24000,
    voiceOrder,
    vectors,
  });
}
