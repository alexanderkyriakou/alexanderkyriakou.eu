import { loadRuntime, trimQuiet, withStopPause } from "./kitten.js";
import { SentencePiece } from "./sentencepiece.js";

const DEFAULT_FRAME_RATE = 12.5;

const MAX_FRAMES = 500;

const LSD_STEPS = 1;

const TEMPERATURE = 0.7;

const EOS_LOGIT = -4;

const FIRST_DECODE = 3;
const DECODE = 12;

const CHUNK_GAP_S = 0.25;

const MAIN_FIXED = new Set(["sequence", "text_embeddings"]);

const textDecoder = new TextDecoder();

function json(buffer) {
  return JSON.parse(textDecoder.decode(new Uint8Array(buffer)));
}

function filled(ort, dtype, shape, fill) {
  const size = shape.reduce((product, dim) => product * dim, 1);
  let data;
  if (dtype === "int64") data = new BigInt64Array(size);
  else if (dtype === "bool") data = new Uint8Array(size);
  else {
    data = new Float32Array(size);
    if (fill === "nan") data.fill(Number.NaN);
    else if (fill === "ones") data.fill(1);
  }
  return new ort.Tensor(dtype, data, shape);
}

function adapt(ort, source, entry) {
  const target = entry.shape.reduce((product, dim) => product * dim, 1);
  const same = source.shape.length === entry.shape.length && source.shape.every((dim, index) => dim === entry.shape[index]);
  const sameLength = source.data.length === target;
  const convert = () => {
    if (entry.dtype === "int64") return BigInt64Array.from(source.data);
    if (entry.dtype === "bool") return Uint8Array.from(source.data, (value) => (value ? 1 : 0));
    return Float32Array.from(source.data);
  };
  if (same || sameLength) return new ort.Tensor(entry.dtype, convert(), entry.shape);

  const buffer = filled(ort, entry.dtype, entry.shape, entry.fill);
  if (source.shape.length !== entry.shape.length) return buffer;
  const sourceStrides = [];
  const targetStrides = [];
  let stride = 1;
  for (let index = source.shape.length - 1; index >= 0; index -= 1) {
    sourceStrides[index] = stride;
    stride *= source.shape[index];
  }
  stride = 1;
  for (let index = entry.shape.length - 1; index >= 0; index -= 1) {
    targetStrides[index] = stride;
    stride *= entry.shape[index];
  }
  const limits = source.shape.map((dim, index) => Math.min(dim, entry.shape[index]));
  const coords = new Array(source.shape.length).fill(0);
  for (;;) {
    let from = 0;
    let to = 0;
    for (let index = 0; index < coords.length; index += 1) {
      from += coords[index] * sourceStrides[index];
      to += coords[index] * targetStrides[index];
    }
    buffer.data[to] = source.data[from];
    let dim = coords.length - 1;
    for (; dim >= 0; dim -= 1) {
      coords[dim] += 1;
      if (coords[dim] < limits[dim]) break;
      coords[dim] = 0;
    }
    if (dim < 0) break;
  }
  return buffer;
}

function stepOf(module) {
  if (module.step) return BigInt64Array.from([BigInt(module.step.data[0])]);
  if (module.offset && !module.end_offset) return BigInt64Array.from([BigInt(module.offset.data[0])]);
  if (module.current_end) return BigInt64Array.from([BigInt(module.current_end.shape[0])]);
  return BigInt64Array.from([0n]);
}

export function readVoices(buffer) {
  const bytes = new Uint8Array(buffer);
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const magic = textDecoder.decode(bytes.subarray(0, 5));
  if (magic !== "PTVB1") throw new Error(`the voice file starts with "${magic}", not "PTVB1"`);
  at += 5;
  const count = data.getUint32(at, true);
  at += 4;
  const voices = new Map();
  for (let voice = 0; voice < count; voice += 1) {
    const nameLength = data.getUint16(at, true);
    at += 2;
    const name = textDecoder.decode(bytes.subarray(at, at + nameLength));
    at += nameLength;
    const tensors = data.getUint16(at, true);
    at += 2;
    const record = {};
    for (let tensor = 0; tensor < tensors; tensor += 1) {
      const keyLength = data.getUint16(at, true);
      at += 2;
      const key = textDecoder.decode(bytes.subarray(at, at + keyLength));
      at += keyLength;
      const dtype = bytes[at];
      at += 1;
      const rank = bytes[at];
      at += 1;
      const shape = [];
      for (let dim = 0; dim < rank; dim += 1) {
        shape.push(data.getUint32(at, true));
        at += 4;
      }
      const byteLength = data.getUint32(at, true);
      at += 4;
      const slice = bytes.subarray(at, at + byteLength);
      at += byteLength;

      const aligned = dtype === 0 ? slice.byteOffset % 4 === 0 : dtype === 1 ? slice.byteOffset % 8 === 0 : true;
      const bytesFor = aligned ? slice : slice.slice();
      const typed =
        dtype === 0
          ? new Float32Array(bytesFor.buffer, bytesFor.byteOffset, byteLength / 4)
          : dtype === 1
            ? new BigInt64Array(bytesFor.buffer, bytesFor.byteOffset, byteLength / 8)
            : new Uint8Array(bytesFor.buffer, bytesFor.byteOffset, byteLength);
      record[key] = { data: typed, shape, dtype: dtype === 0 ? "float32" : dtype === 1 ? "int64" : "bool" };
    }
    voices.set(name.toLowerCase(), record);
  }
  return voices;
}

export class PocketVoice {
  constructor({ ort, sessions, bundle, tokenizer, records, voiceOrder, sampleRate, gains }) {
    this.ort = ort;
    this.sessions = sessions;
    this.bundle = bundle;
    this.tokenizer = tokenizer;
    this.records = records;
    this.voices = voiceOrder;
    this.sampleRate = Number(bundle.sample_rate) || sampleRate || 24000;
    this.frameRate = Number(bundle.frame_rate) || DEFAULT_FRAME_RATE;
    this.samplesPerFrame = Number(bundle.samples_per_frame) || Math.round(this.sampleRate / this.frameRate);
    this.latentDim = Number(bundle.latent_dim) || 32;
    this.conditioningDim = Number(bundle.conditioning_dim) || 1024;
    this.maxTokens = Number(bundle.max_token_per_chunk) || 50;
    this.flowManifest = bundle.flow_lm_state_manifest ?? [];
    this.mimiManifest = bundle.mimi_state_manifest ?? [];
    this.states = new Map();
    this.gains = gains ?? new Map();
  }

  gainFor(voiceId) {
    const wanted = String(voiceId ?? "").toLowerCase();
    const gain = Number(this.gains.get(wanted) ?? 1);
    return Number.isFinite(gain) && gain > 0 ? gain : 1;
  }

  blank(manifest) {
    const state = {};
    for (const entry of manifest) state[entry.input_name] = filled(this.ort, entry.dtype, entry.shape, entry.fill);
    return state;
  }

  stateFor(voiceId) {
    const wanted = String(voiceId ?? "").toLowerCase();
    const index = Math.max(0, this.voices.indexOf(wanted) < 0 ? 0 : this.voices.indexOf(wanted));
    const name = this.voices[index] ?? this.voices[0];
    const cached = this.states.get(name);
    if (cached) return cached;
    this.states.clear();

    const record = this.records.get(name);
    if (!record) throw new Error(`the pack carries no voice called ${name}`);
    const modules = {};
    for (const [key, tensor] of Object.entries(record)) {
      const slash = key.indexOf("/");
      if (slash < 0) continue;
      const module = key.slice(0, slash);
      modules[module] ??= {};
      modules[module][key.slice(slash + 1)] = tensor;
    }
    const state = this.blank(this.flowManifest);
    for (const entry of this.flowManifest) {
      const module = modules[entry.module] ?? {};
      let source = module[entry.key];

      if (!source && entry.key === "step") {
        const step = stepOf(module);
        state[entry.input_name] = new this.ort.Tensor("int64", step, [1]);
        continue;
      }
      if (!source) continue;
      state[entry.input_name] = adapt(this.ort, source, entry);
    }
    this.states.set(name, state);
    return state;
  }

  prepare(text) {
    let prompt = String(text ?? "").trim();
    if (!prompt) return { text: "", framesAfterEos: 1 };
    prompt = prompt.replace(/\r/g, " ").replace(/\n/g, " ").replace(/\s+/g, " ");
    if (this.bundle.remove_semicolons) prompt = prompt.replace(/;/g, ",");
    const words = prompt.split(/\s+/).filter(Boolean).length;
    let framesAfterEos = words <= 4 ? 3 : 1;
    if (this.bundle.model_recommended_frames_after_eos != null) {
      framesAfterEos = Number(this.bundle.model_recommended_frames_after_eos);
    }
    if (prompt && !/[A-ZÀ-Þ]/.test(prompt[0])) prompt = prompt[0].toUpperCase() + prompt.slice(1);
    if (prompt && /[0-9A-Za-zÀ-ÿ]/.test(prompt[prompt.length - 1])) prompt += ".";
    if (this.bundle.pad_with_spaces_for_short_inputs && words < 5) prompt = `        ${prompt}`;
    return { text: prompt, framesAfterEos };
  }

  gaussian() {
    let u = 0;
    let v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  async chunk(ids, state, framesAfterEos) {
    const { ort, sessions } = this;
    const flow = { ...state };
    const empty = (dims) => new ort.Tensor("float32", new Float32Array(0), dims);

    const tokens = new ort.Tensor("int64", BigInt64Array.from(ids.map((id) => BigInt(id))), [1, ids.length]);
    let embeddings = (await sessions.text.run({ token_ids: tokens }))[sessions.text.outputNames[0]];
    if (embeddings.dims?.length === 2) {
      embeddings = new ort.Tensor("float32", Float32Array.from(embeddings.data), [1, embeddings.dims[0], embeddings.dims[1]]);
    }

    const primed = await sessions.main.run({
      sequence: empty([1, 0, this.latentDim]),
      text_embeddings: embeddings,
      ...flow,
    });
    for (const entry of this.flowManifest) flow[entry.input_name] = primed[entry.output_name];

    let mimi = this.blank(this.mimiManifest);
    const latents = [];
    const parts = [];
    let decoded = 0;
    let first = true;
    let latent = new ort.Tensor("float32", new Float32Array(this.latentDim).fill(Number.NaN), [1, 1, this.latentDim]);
    let eosStep = null;
    const emptyText = empty([1, 0, this.conditioningDim]);

    for (let step = 0; step < MAX_FRAMES; step += 1) {

      if (step > 0 && step % 4 === 0) await new Promise((done) => setTimeout(done, 0));

      const ar = await sessions.main.run({ sequence: latent, text_embeddings: emptyText, ...flow });
      if (Number(ar.eos_logit.data[0]) > EOS_LOGIT && eosStep === null) eosStep = step;
      const done = eosStep !== null && step >= eosStep + framesAfterEos;

      const vector = new Float32Array(this.latentDim);
      for (let index = 0; index < this.latentDim; index += 1) vector[index] = this.gaussian() * Math.sqrt(TEMPERATURE);

      const dt = 1 / LSD_STEPS;
      for (let pass = 0; pass < LSD_STEPS; pass += 1) {
        const s = pass / LSD_STEPS;
        const direction = await sessions.flow.run({
          c: ar.conditioning,
          s: new ort.Tensor("float32", Float32Array.of(s), [1, 1]),
          t: new ort.Tensor("float32", Float32Array.of(s + dt), [1, 1]),
          x: new ort.Tensor("float32", vector, [1, this.latentDim]),
        });
        const dir = direction[sessions.flow.outputNames[0]].data;
        for (let index = 0; index < this.latentDim; index += 1) vector[index] += dir[index] * dt;
      }

      latents.push(vector);
      latent = new ort.Tensor("float32", vector, [1, 1, this.latentDim]);
      for (const entry of this.flowManifest) flow[entry.input_name] = ar[entry.output_name];

      const pending = latents.length - decoded;
      const wanted = first ? FIRST_DECODE : DECODE;
      const size = done ? pending : pending >= wanted ? wanted : 0;
      if (size > 0) {
        const batch = new Float32Array(size * this.latentDim);
        for (let frame = 0; frame < size; frame += 1) batch.set(latents[decoded + frame], frame * this.latentDim);
        const out = await sessions.decoder.run({
          latent: new ort.Tensor("float32", batch, [1, size, this.latentDim]),
          ...mimi,
        });
        for (const entry of this.mimiManifest) mimi[entry.input_name] = out[entry.output_name];
        decoded += size;
        first = false;
        const audio = out[sessions.decoder.outputNames[0]].data;
        if (audio?.length) parts.push(Float32Array.from(audio));
      }
      if (done) break;
    }
    const total = parts.reduce((sum, part) => sum + part.length, 0);
    const joined = new Float32Array(total);
    let offset = 0;
    for (const part of parts) {
      joined.set(part, offset);
      offset += part.length;
    }
    return joined;
  }

  slices(ids) {
    const limit = Math.max(1, this.maxTokens);
    if (ids.length <= limit) return [ids];
    const out = [];
    let at = 0;
    while (at < ids.length) {
      let end = Math.min(ids.length, at + limit);
      if (end < ids.length) {
        const floor = at + Math.max(1, Math.round(limit / 4));
        for (let probe = end; probe >= floor; probe -= 1) {
          const piece = String(this.tokenizer.pieces[ids[probe]] ?? "");
          if (piece.startsWith("\u2581") || /^[,;:.!?]$/u.test(piece)) {
            end = probe;
            break;
          }
        }
      }
      out.push(ids.slice(at, end));
      at = end;
    }
    return out;
  }

  async say(sentence, voiceId) {
    const { text, framesAfterEos } = this.prepare(sentence);
    if (!text) return new Float32Array(0);
    const ids = this.tokenizer.encodeIds(text);
    if (!ids.length) return new Float32Array(0);

    const state = this.stateFor(voiceId);
    const gap = new Float32Array(Math.round(this.sampleRate * CHUNK_GAP_S));
    const parts = [];

    for (const slice of this.slices(ids)) {
      if (parts.length) parts.push(gap);
      parts.push(await this.chunk(slice, state, framesAfterEos));
    }
    const total = parts.reduce((sum, part) => sum + part.length, 0);
    if (!total) return new Float32Array(0);

    const joined = new Float32Array(total);
    let offset = 0;
    for (const part of parts) {
      joined.set(part, offset);
      offset += part.length;
    }

    for (let index = 0; index < joined.length; index += 1) {
      if (joined[index] > 1) joined[index] = 1;
      else if (joined[index] < -1) joined[index] = -1;
    }

    const trimmed = trimQuiet(joined, this.sampleRate);
    const gain = this.gainFor(voiceId);
    const levelled = gain === 1 ? trimmed : Float32Array.from(trimmed, (value) => Math.max(-1, Math.min(1, value * gain)));
    return withStopPause(Float32Array.from(levelled), sentence, this.sampleRate);
  }
}

export async function loadPocket({ files, pack }) {
  const names = Object.keys(files);
  const pathname = (name) => name.split("?")[0];
  const find = (...suffixes) => {
    for (const name of names) {
      if (suffixes.some((suffix) => pathname(name).endsWith(suffix))) return files[name];
    }
    return null;
  };
  const model = {
    main: find("flow_lm_main_int8.onnx", "flow_lm_main.onnx"),
    flow: find("flow_lm_flow_int8.onnx", "flow_lm_flow.onnx"),
    decoder: find("mimi_decoder_int8.onnx", "mimi_decoder.onnx"),
    text: find("text_conditioner_int8.onnx", "text_conditioner.onnx"),
  };
  const bundle = find("bundle.json");
  const tokenizer = find("tokenizer.model");
  const voices = find("voices.bin");
  for (const [what, buffer] of Object.entries({ ...model, bundle, tokenizer, voices })) {
    if (!buffer) throw new Error(`the Pocket TTS pack is missing its ${what}`);
  }
  for (const name of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.wasm"]) {
    if (!names.some((entry) => entry.endsWith(name))) {
      throw new Error(`the Pocket TTS pack is missing its ${name}`);
    }
  }

  const ort = await loadRuntime();
  const open = (buffer) =>
    ort.InferenceSession.create(new Uint8Array(buffer), {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
  const [main, flow, decoder, text] = await Promise.all([
    open(model.main),
    open(model.flow),
    open(model.decoder),
    open(model.text),
  ]);

  const manifest = json(bundle);

  const voiceOrder = (pack?.voices ?? []).map((voice) => String(voice.id ?? "").toLowerCase());
  const records = readVoices(voices);
  for (const id of voiceOrder) {
    if (!records.has(id)) throw new Error(`the Pocket TTS pack carries no voice called ${id}`);
  }
  return new PocketVoice({
    ort,
    sessions: { main, flow, decoder, text },
    bundle: manifest,
    tokenizer: SentencePiece.from(tokenizer),
    records,
    voiceOrder,
    sampleRate: Number(pack?.sampleRate) || 24000,
    gains: new Map(
      (pack?.voices ?? [])
        .filter((voice) => Number(voice.gain) > 0)
        .map((voice) => [String(voice.id ?? "").toLowerCase(), Number(voice.gain)]),
    ),
  });
}
