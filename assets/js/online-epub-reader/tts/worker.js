//
// The local voice, off the main thread.
//
// The model is 8 MB and its arithmetic holds the thread for as long as a
// sentence takes to make, which is the one thing the reader must not feel. So the
// worker owns it: it decodes the pack once, keeps it, and answers one sentence at
// a time with a Float32Array of samples at 24 kHz. Nothing here touches the DOM,
// nothing is written to a store, and the samples exist only until they are played.
//
// Two engine families, chosen by the pack and not by this file: `tiny-voca`, one GGUF
// read by plain JavaScript, and the ONNX family — `kitten`, `kokoro` and `piper` — a graph
// run by the runtime that travels in the pack (§18). The message is the same for all of them, so
// the page does not know which one is speaking, and a pack that grows a third graph
// arrives as a name here rather than as a new contract.
//
// Messages in:   { type: "load", id, engine, files: [{ path, buffer }] }
//                { type: "say", id, text, voice, speed }
//                { type: "say", id, sentences: [text, …], voice, speed }   — a block (§A5)
// Messages out:  { type: "ready", id, sampleRate, voices, loadMs }
//                { type: "audio", id, samples, length, sampleRate, ms, boundaries }
//                { type: "silence", id, sampleRate }
//                { type: "failed", id, message }
//
// `silence` is not a failure: a span with nothing to pronounce — an ornament paragraph,
// a stray dash — has no audio to give, and the page skips it rather than stopping the
// chapter (§B1).
//
// Every reply carries the caller's `id`, so a sentence cancelled on the page is a
// reply the page drops rather than a sentence it plays.

import { readGGUF, TinyVoca } from "./tiny-voca.js";
import { fromGGUF } from "./dizione/engine.js";
import { ValueError } from "./dizione/symbols.js";
import { MAX_PHON as ONNX_MAX_PHON, loadKitten } from "./kitten.js";
import { loadKokoro } from "./kokoro.js";
import { loadPiper } from "./piper.js";

let model = null;

function post(message, transfer = []) {
  self.postMessage(message, transfer);
}

function describe(error) {
  const message = String(error?.message ?? error ?? "");
  return message || "the local voice failed without a message";
}

/** tiny-voca: one GGUF, decoded and kept. */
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
    // A model that will not decode is a reason to say so once, not to retry: the
    // page falls back to the platform voice and keeps reading.
    model = null;
    post({ type: "failed", id, message: describe(error) });
  }
}

/**
 * The ONNX family: a graph, a voice table, a vocab and the runtime, all from the pack.
 *
 * `kitten` also carries a CMU dictionary and returns durations; `kokoro` carries neither
 * and is trimmed by its own silence; `piper` takes neither Kitten's inputs nor its tokens,
 * only `input`, `input_lengths` and `scales`. Which one is loaded is `engine`, and the
 * message it answers with is the same one `tiny-voca` answers with.
 */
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
  // The engine decides, never the shape of the message: both engines now arrive as a
  // list of files (§18 gave every pack more than one), so guessing from `files` sent
  // the one-file engine down the ONNX path and left the page without a voice.
  if (data.engine === "kitten" || data.engine === "kokoro" || data.engine === "piper") {
    loadOnnxVoice(data);
    return;
  }
  const buffer = data.buffer ?? (Array.isArray(data.files) ? data.files[0]?.buffer : null);
  loadTinyVoca({ ...data, buffer });
}

/**
 * One sentence of audio.
 *
 * `text` is already a sentence from `spine_sentences`, so this does not split on
 * sentence punctuation. A Piper voice does cut its own run at a clause mark, so that a
 * `:` or a `;` inside a sentence gets the pause the stop-pause floor gives one; a `.`
 * inside a sentence is an abbreviation or an initial and is left where it is. It also
 * splits when a sentence phonemises to more phonemes than the model accepts, because
 * losing the tail of a long sentence is worse than a join: the parts are summed with
 * 40 ms of silence between them.
 *
 * No samples at all is an answer, not a failure: a span with nothing to pronounce is
 * silence for the page to skip (§B1), because a throw here used to stop the chapter.
 */
async function audioFor(text, voice, speed) {
  const trimmed = text.trim();
  if (!trimmed) return new Float32Array(0);

  if (model.engine !== "tiny-voca") {
    // The ONNX voices cut their own text into 350-phoneme chunks, as their training did,
    // so a long sentence is their business rather than this function's.
    return clamp(await model.onnx.say(trimmed, voice, speed));
  }

  let phonemes;
  try {
    phonemes = model.phonemizer.phonemize(trimmed);
  } catch (error) {
    // `dizione` refuses text in which no phoneme survives — an ornament paragraph of a
    // lone em dash is exactly that. It is this one span's problem, not the chapter's.
    if (error instanceof ValueError) return new Float32Array(0);
    throw error;
  }
  const { ids, stress } = phonemes;
  if (ids.length && ids.length <= model.maxTokens) {
    const { audio } = model.voca.synthesize(ids, stress, { voice, speed });
    return clamp(audio);
  }
  if (ids.length === 0) return new Float32Array(0);

  // Too many phonemes for one call: halve at a space and add the halves.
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

/** The model can overshoot ±1; a sample past full scale is a click, so it stops there. */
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
    // Piper's graph takes (noise_scale, length_scale, noise_w): the first and the last
    // are its character, and they are set on the voice rather than passed per call (§A4).
    if (model.engine === "piper" && model.onnx?.setCharacter) {
      model.onnx.setCharacter({ noise, noiseW });
    }
    // §A5: a block is several sentences in one buffer, joined with no silence between
    // them, and the reply says where each one starts so the highlight stays
    // sentence-accurate. The models are asked one sentence at a time because none of them
    // reports where a sentence ends inside a longer utterance; what the block buys is the
    // hand-off, which is now nothing at all.
    if (Array.isArray(sentences) && sentences.length) {
      const parts = [];
      const boundaries = [];
      let at = 0;
      for (const sentence of sentences) {
        // A sentence with nothing to pronounce is a zero-length span, and the page still
        // hears about it: the highlight walks past it rather than sticking (§B1).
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
    // No samples is a sentence with nothing to say, and the page is told so in those
    // words: it ends that sentence and reads the next one (§B1).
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
