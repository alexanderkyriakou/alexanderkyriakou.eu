import { readGGUF, TinyVoca } from "./tiny-voca.js";
import { fromGGUF } from "./dizione/engine.js";
import { ValueError } from "./dizione/symbols.js";
import { MAX_PHON as ONNX_MAX_PHON, loadKitten } from "./kitten.js";
import { loadKokoro } from "./kokoro.js";
import { loadPiper } from "./piper.js";
import { loadChotu } from "./chotu.js";
import { loadPocket } from "./pocket.js";
import { loadMesm } from "./mesm.js";

let model = null;

function post(message, transfer = []) {
  self.postMessage(message, transfer);
}

function describe(error) {
  const message = String(error?.message ?? error ?? "");
  return message || "the local voice failed without a message";
}

async function loadTinyVoca({ id, buffer }) {
  if (!buffer || typeof buffer.byteLength !== "number" || buffer.byteLength < 1024) {
    post({ type: "failed", id, message: "the voice model arrived empty" });
    return;
  }
  const started = performance.now();
  try {
    const file = readGGUF(buffer);
    const voca = new TinyVoca(file);
    const phonemizer = await fromGGUF(file);
    const config = voca.config;
    model = {
      engine: "tiny-voca",
      voca,
      phonemizer,
      sampleRate: config.sample_rate,
      maxTokens: config.max_tokens,
      voices: voca.voices,
    };
    post({
      type: "ready",
      id,
      sampleRate: model.sampleRate,
      voices: model.voices,
      loadMs: Math.round(performance.now() - started),
    });
  } catch (error) {

    model = null;
    post({ type: "failed", id, message: describe(error) });
  }
}

async function loadOnnxVoice({ id, files, pack, engine }) {
  const started = performance.now();
  const byPath = {};
  for (const file of files ?? []) byPath[String(file.path ?? "")] = file.buffer;
  if (!Object.keys(byPath).length) {
    post({ type: "failed", id, message: "the voice model arrived empty" });
    return;
  }
  try {
    const voice =
      engine === "kokoro"
        ? await loadKokoro({ files: byPath, pack })
        : engine === "piper"
          ? await loadPiper({ files: byPath, pack })
          : engine === "chotu"
            ? await loadChotu({ files: byPath, pack })
            : engine === "pocket"
              ? await loadPocket({ files: byPath, pack })
              : engine === "mesm"
                ? await loadMesm({ files: byPath, pack })
                : await loadKitten({ files: byPath, pack });
    model = {
      engine,
      onnx: voice,
      sampleRate: voice.sampleRate,
      maxTokens: ONNX_MAX_PHON,
      voices: voice.voices,
    };
    post({
      type: "ready",
      id,
      sampleRate: model.sampleRate,
      voices: model.voices,
      loadMs: Math.round(performance.now() - started),
    });
  } catch (error) {
    model = null;
    post({ type: "failed", id, message: describe(error) });
  }
}

function load(data) {

  if (
    data.engine === "kitten" ||
    data.engine === "kokoro" ||
    data.engine === "piper" ||
    data.engine === "chotu" ||
    data.engine === "pocket" ||
    data.engine === "mesm"
  ) {
    loadOnnxVoice(data);
    return;
  }
  const buffer = data.buffer ?? (Array.isArray(data.files) ? data.files[0]?.buffer : null);
  loadTinyVoca({ ...data, buffer });
}

async function audioFor(text, voice, speed) {
  const trimmed = text.trim();
  if (!trimmed) return new Float32Array(0);

  if (model.engine !== "tiny-voca") {

    return clamp(await model.onnx.say(trimmed, voice, speed));
  }

  let phonemes;
  try {
    phonemes = model.phonemizer.phonemize(trimmed);
  } catch (error) {

    if (error instanceof ValueError) return new Float32Array(0);
    throw error;
  }
  const { ids, stress } = phonemes;
  if (ids.length && ids.length <= model.maxTokens) {
    const { audio } = model.voca.synthesize(ids, stress, { voice, speed });
    return clamp(audio);
  }
  if (ids.length === 0) return new Float32Array(0);

  const words = trimmed.split(/\s+/);
  if (words.length < 2) throw new Error("a single word is too long to speak");
  const middle = Math.ceil(words.length / 2);
  const halves = [words.slice(0, middle).join(" "), words.slice(middle).join(" ")];
  const parts = await Promise.all(halves.map((half) => audioFor(half, voice, speed)));
  const gap = Math.round(model.sampleRate * 0.04);
  const total = parts.reduce((sum, part) => sum + part.length, 0) + gap * (parts.length - 1);
  const joined = new Float32Array(total);
  let at = 0;
  for (const part of parts) {
    joined.set(part, at);
    at += part.length + gap;
  }
  return joined;
}

function clamp(samples) {
  for (let i = 0; i < samples.length; i += 1) {
    const value = samples[i];
    if (value > 1) samples[i] = 1;
    else if (value < -1) samples[i] = -1;
  }
  return samples;
}

async function say({ id, text, sentences, voice, speed, noise, noiseW }) {
  if (!model) {
    post({ type: "failed", id, message: "the voice model is not loaded" });
    return;
  }
  const started = performance.now();
  try {

    if (model.engine === "piper" && model.onnx?.setCharacter) {
      model.onnx.setCharacter({ noise, noiseW });
    }

    if (Array.isArray(sentences) && sentences.length) {
      const parts = [];
      const boundaries = [];
      let at = 0;
      for (const sentence of sentences) {

        const start = at;
        const made = await audioFor(String(sentence ?? ""), voice, Number(speed) || 1);
        if (made.length) {
          parts.push({ samples: made, at });
          at += made.length;
        }
        boundaries.push({ start, end: at });
      }
      if (!at) {
        post({ type: "silence", id, sampleRate: model.sampleRate });
        return;
      }
      const joined = new Float32Array(at);
      for (const part of parts) joined.set(part.samples, part.at);
      post(
        {
          type: "audio",
          id,
          samples: joined.buffer,
          length: joined.length,
          sampleRate: model.sampleRate,
          boundaries,
          ms: Math.round(performance.now() - started),
        },
        [joined.buffer],
      );
      return;
    }

    const samples = await audioFor(String(text ?? ""), voice, Number(speed) || 1);

    if (!samples.length) {
      post({ type: "silence", id, sampleRate: model.sampleRate });
      return;
    }
    post(
      {
        type: "audio",
        id,
        samples: samples.buffer,
        length: samples.length,
        sampleRate: model.sampleRate,
        ms: Math.round(performance.now() - started),
      },
      [samples.buffer],
    );
  } catch (error) {
    post({ type: "failed", id, message: describe(error) });
  }
}

self.onmessage = (event) => {
  const data = event.data ?? {};
  if (data.type === "load") load(data);
  else if (data.type === "say") say(data);
};
