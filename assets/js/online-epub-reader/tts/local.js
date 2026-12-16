// The local voice: one model, one worker, Web Audio.
//
// This file is fetched the first time a visitor chooses a voice pack, not with the
// page. It is the half of read-aloud that costs bytes, so it travels with the
// feature rather than with every visit — the picker's own three questions are
// answered by `tts.js`, and everything else waits until someone presses play.
//
// A sentence is the unit of work. Three are held at most: the one playing, the
// next, and the one being made. Nothing is written to IndexedDB or to a cache
// except the pack's own files, which the visitor asked for; the samples live in
// memory while they play and are dropped when they end.

import { PACKS, packById, voiceOf } from "./packs/index.js";
import { installPack, packFiles, packPresence, readFile } from "./packs/store.js";

/**
 * How many made sentences the engine keeps.
 *
 * It was three while the queue only ever looked one sentence ahead. A voice slower than
 * realtime needs a cushion instead — 12 s of audio is four or five sentences, and the
 * top-up during playback wants room for the next few — so the window holds 24: about
 * 3.5 MB at the worst case, since a sentence is kept as `Int16` at 48 KB per second.
 */
const HELD_SENTENCES = 24;

/**
 * The pack's files, from where the pack store keeps them.
 *
 * Every pack is files with a size and a SHA-256 each (see `packs/store.js`), so this
 * is the same call for tiny-voca's one GGUF and for an ONNX pack's graph, voices,
 * dictionary and runtime (§18). The store checks what it keeps and keeps only what it
 * checked; what comes back is bytes the pack declared.
 */
async function packBuffers(pack, { cacheName, onProgress, signal } = {}) {
  const files = packFiles(pack);
  if (!files.length) throw new Error("this voice pack declares no files");

  // Every file is here, or the pack is installed again — not just the first one. A
  // browser under storage pressure can evict the 11 MB runtime and keep the 8 MB model,
  // and the model being cached is not proof that the voice can speak.
  const presence = await packPresence(pack, cacheName);
  const complete = presence.total > 0 && presence.present === presence.total;
  const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
  let source = "cache";
  if (complete) {
    // A pack already here starts its figure at zero, not at the whole of itself: what
    // happens next is real work — every file read back and hashed — and the page reports
    // it as it goes, so "Preparing 42 %" is a measurement rather than a guess.
    onProgress?.({ loaded: 0, total: totalBytes, cached: true, file: files[0].path, index: 0, files: files.length });
  } else {
    // One install for the whole pack: it fetches what is missing (a shared runtime is
    // already here), checks each file, and reports one figure across all of them.
    source = (await installPack(pack, { cacheName, signal, onProgress })).source;
  }

  const buffers = [];
  let checked = 0;
  for (const [index, file] of files.entries()) {
    const buffer = await readFile(pack, file.path, cacheName);
    if (!buffer) throw new Error("the local voice could not be kept on this device");
    buffers.push({ path: file.path, buffer });
    checked += file.bytes;
    // The bytes already here are verified one file at a time (`readFile` hashes each as it
    // reads it), so a cached pack can say how much of itself has been checked. A pack that
    // has just been fetched is already at 100 and is not walked back down.
    if (complete) {
      onProgress?.({ loaded: checked, total: totalBytes, cached: true, file: file.path, index, files: files.length });
    }
  }
  return { files: buffers, source };
}

/**
 * Wait for the worker, telling the page that work is still happening.
 *
 * A promise that waits on 8 MB of graph and 11 MB of runtime with no news looks exactly
 * like a stalled download to anything watching the clock, so the same `keeping` tick the
 * store sends while it hashes is sent here while the engine opens: it refreshes the
 * page's guard and paints nothing.
 */
function replyWithTick(reply, onProgress, tick, everyMs = 4000) {
  if (typeof onProgress !== "function") return reply;
  const timer = setInterval(() => onProgress(tick()), everyMs);
  const stop = () => clearInterval(timer);
  reply.then(stop, stop);
  return reply;
}

function quantise(result) {  const samples = result.samples;
  const ints = new Int16Array(samples.length);
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const value = samples[i];
    const size = Math.abs(value);
    if (size > peak) peak = size;
    ints[i] = Math.max(-32768, Math.min(32767, Math.round(value * 32767)));
  }
  return { ints, sampleRate: result.sampleRate, ms: result.ms, peak };
}

function sentenceKey(text, voice) {
  return `${voice}|${text}`;
}

function clampRate(value) {
  const rate = Number(value);
  if (!Number.isFinite(rate)) return 1;
  return Math.min(2, Math.max(0.5, rate));
}

/** A gain between silence and unity, and a character input between 0 and 1. */
function clampVolume(value) {
  const volume = Number(value);
  if (!Number.isFinite(volume)) return 1;
  return Math.min(1, Math.max(0, volume));
}

function clampUnit(value, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(1, Math.max(0, number));
}

class LocalEngine {
  constructor(pack, options = {}) {
    this.name = "local";
    this.pack = pack;
    this.lang = options.lang || "en-GB";
    this.rate = clampRate(options.rate);
    // §A4: a gain for every local pack, and Piper's own two character inputs. Nothing
    // else is offered, because nothing else is an input to these graphs.
    this.volume = clampVolume(options.volume);
    this.character = {
      noise: clampUnit(options.character?.noise, 0.667),
      noiseW: clampUnit(options.character?.noiseW, 0.8),
    };
    this.voice = options.voice || pack.voices[0]?.id || "";
    // Which engine speaks this pack, decided by the pack rather than by the page: a
    // GGUF through plain JavaScript, or an ONNX graph through the runtime in the pack
    // (§18). A pack that says nothing is the one-file engine, which is what shipped.
    this.engine = pack.engine || "tiny-voca";
    this.cacheName = options.cacheName || "";
    // The context comes from `tts.unlockAudio()`, which ran inside the tap: a
    // context created here, after an await, may never be allowed to start.
    this.context = options.context ?? null;
    // Bumped by both speak() and cancel(): a reply that arrives late compares
    // against it and does nothing, which is what stops a reader talking to an
    // empty room.
    this.token = 0;
    this.worker = null;
    this.ready = false;
    this.preparing = null;
    this.info = null;
    // "cache" or "network": which one the model came from, so "downloaded once"
    // is a measurement rather than a claim.
    this.modelSource = "";
    this.loadId = 0;
    this.loadWaiters = new Map();
    this.sayId = 0;
    this.sayWaiters = new Map();
    // Sentence key → samples not yet played, and key → the promise making them.
    this.audio = new Map();
    this.making = new Map();
    this.order = [];
    this.sources = new Set();
    this.cursor = 0;
    this.startTimer = 0;
    this.paused = false;
    // Measured, not assumed: what has been played, how long it took to make, and
    // the loudest sample, so §12's figures come out of the code that produces them.
    // `seams` and `gaps` are §A5's measurement: a buffer that joined one already
    // scheduled is a seam with no silence in it, and a buffer that had to start "now"
    // because the queue had run dry is the silence the block exists to remove.
    this.stats = {
      played: 0,
      audioSeconds: 0,
      synthMs: 0,
      peak: 0,
      lastPeak: 0,
      hits: 0,
      misses: 0,
      seams: 0,
      gaps: 0,
    };
    // The sentences asked for since the last stop. A reply that arrives after a
    // stop is kept only if a sentence still wants it, and it is never played by a
    // cancel it outlived (§8.2).
    this.wanted = new Set();
    // One timer per sentence boundary of the block being played (§A5).
    this.sentenceTimers = [];
    // True until the first buffer of a run is scheduled: the silence *before* a press is
    // not a gap between two sentences.
    this.freshRun = true;
  }

  configure(options = {}) {
    if (options.lang) this.lang = options.lang;
    if (options.rate !== undefined) this.rate = clampRate(options.rate);
    if (options.volume !== undefined) this.volume = clampVolume(options.volume);
    if (options.character) {
      this.character = {
        noise: clampUnit(options.character.noise, this.character.noise),
        noiseW: clampUnit(options.character.noiseW, this.character.noiseW),
      };
    }
    if (options.voice) this.voice = options.voice;
    // Rate is applied at playout, so a change speeds the sentence that is playing
    // and every one after it, and re-synthesises nothing (§8.4).
  }

  voices() {
    return this.pack.voices.map((voice) => ({ id: voice.id, label: voice.label, lang: this.lang }));
  }

  /**
   * Load the model: cache first, download only when it is not here.
   *
   * Called from a press, so the audio context is already unlocked and a long
   * download does not have to hold a gesture.
   */
  prepare({ onProgress, signal } = {}) {
    if (this.ready) return Promise.resolve(this.info);
    if (this.preparing) return this.preparing;
    this.preparing = (async () => {
      const { files, source } = await packBuffers(this.pack, {
        cacheName: this.cacheName,
        signal,
        onProgress: (info) => {
          if (typeof info.cached === "boolean") this.modelSource = info.cached ? "cache" : "network";
          onProgress?.(info);
        },
      });
      this.modelSource = source;
      const worker = this.createWorker();
      const id = ++this.loadId;
      const reply = new Promise((resolve, reject) => this.loadWaiters.set(id, { resolve, reject }));
      // Every file goes across in one message, as transferred buffers: one crossing of
      // the WebAssembly boundary for the whole pack, not one per file.
      worker.postMessage(
        {
          type: "load",
          id,
          engine: this.engine,
          files,
          pack: { voices: this.pack.voices ?? [], sampleRate: this.pack.sampleRate },
        },
        files.map((file) => file.buffer),
      );
      const info = await replyWithTick(
        reply,
        // Opening the model is not the network, and it is not instant either: an ONNX
        // graph of 8 MB and an 11 MB runtime take longer to compile than the pack took
        // to arrive (§18). The page's own guard is 30 s of silence, so it is told that
        // work is still happening rather than being allowed to abandon a download that
        // has already finished.
        onProgress,
        () => ({ keeping: true, loaded: 1, total: 1, cached: true, file: "", index: 0, files: 1 }),
      );
      this.ready = true;
      this.info = info;
      return info;
    })();
    this.preparing.catch(() => {
      // A failed preparation is forgotten, so a second press tries again instead
      // of replaying the first failure for the rest of the session.
      this.preparing = null;
    });    return this.preparing;
  }

  createWorker() {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL("./worker.js", import.meta.url), {
      type: "module",
      name: "oer-voice",
    });
    worker.onmessage = (event) => this.receive(event.data ?? {});
    worker.onerror = (event) => {
      const message = event?.message || "the local voice could not start";
      for (const { reject } of this.loadWaiters.values()) reject(new Error(message));
      this.loadWaiters.clear();
      for (const { reject } of this.sayWaiters.values()) reject(new Error(message));
      this.sayWaiters.clear();
      this.worker = null;
      this.ready = false;
    };
    this.worker = worker;
    return worker;
  }

  receive(data) {
    if (data.type === "ready") {
      const waiter = this.loadWaiters.get(data.id);
      this.loadWaiters.delete(data.id);
      waiter?.resolve({ sampleRate: data.sampleRate, voices: data.voices, loadMs: data.loadMs });
      return;
    }
    if (data.type === "failed") {
      // A model that will not decode fails the *load*. Routing it to the sentence
      // waiters would leave the promise `prepare()` returned unsettled for ever,
      // which is a bar stuck on "Opening the local voice…" and no fallback: the
      // one failure the visitor cannot get out of.
      const loading = this.loadWaiters.get(data.id);
      if (loading) {
        this.loadWaiters.delete(data.id);
        this.ready = false;
        this.preparing = null;
        // Kept, not only thrown: the page shows one sentence for every failure of this
        // kind, and the reason the engine gave is what a person debugging it needs.
        this.error = data.message || "the local voice could not be decoded";
        loading.reject(new Error(this.error));
        return;
      }
    }
    if (data.type === "silence") {
      // A span with nothing to pronounce: the engine answered with no samples at all,
      // and that is an answer. `make` hands it back as a sentence with no audio, and
      // `speak` ends it (§B1).
      const waiter = this.sayWaiters.get(data.id);
      this.sayWaiters.delete(data.id);
      waiter?.resolve({ silent: true, sampleRate: data.sampleRate || this.pack.sampleRate });
      return;
    }
    if (data.type === "audio" || data.type === "failed") {
      const waiter = this.sayWaiters.get(data.id);
      this.sayWaiters.delete(data.id);
      if (data.type === "audio") {
        waiter?.resolve({
          samples: new Float32Array(data.samples),
          sampleRate: data.sampleRate,
          ms: data.ms,
          // §A5: where each sentence of a block starts and ends, in sample frames. A
          // single sentence has no boundaries and no entry here.
          boundaries: Array.isArray(data.boundaries) ? data.boundaries : null,
        });
      } else {
        waiter?.reject(new Error(data.message || "the local voice failed"));
      }
    }
  }


  /** Ask the worker for one sentence, once, whatever asks for it twice. */
  make(text) {
    const key = sentenceKey(text, this.voice);
    const made = this.audio.get(key);
    if (made) return Promise.resolve(made);
    const running = this.making.get(key);
    if (running) return running;

    this.wanted.add(key);
    const id = ++this.sayId;
    const promise = new Promise((resolve, reject) => {
      this.sayWaiters.set(id, { resolve, reject });
      this.worker.postMessage({
        type: "say",
        id,
        text,
        voice: this.voice,
        noise: this.character.noise,
        noiseW: this.character.noiseW,
      });
    }).then((result) => {
      this.making.delete(key);
      // Silence is not kept: it costs nothing to ask again, and a stored entry of zero
      // samples would take a place in the window a sentence could use.
      if (result.silent) return { silent: true, ints: new Int16Array(0), sampleRate: result.sampleRate };
      const entry = quantise(result);
      if (this.wanted.has(key)) this.remember(key, entry);
      return entry;
    });
    this.making.set(key, promise);
    return promise;
  }

  /**
   * Ask the worker for one block: several sentences, one buffer (§A5).
   *
   * The key is the sentences themselves, so a block made once is not made again while it
   * is still in hand. The reply carries the sentence boundaries in sample frames, which is
   * what keeps the highlight sentence-accurate without a second synthesis per sentence.
   */
  makeBlock(sentences) {
    const list = (sentences ?? []).map((entry) => String(entry ?? "").trim());
    const key = `block:${JSON.stringify(list)}`;
    const made = this.audio.get(key);
    if (made) return Promise.resolve(made);
    const running = this.making.get(key);
    if (running) return running;

    this.wanted.add(key);
    const id = ++this.sayId;
    const promise = new Promise((resolve, reject) => {
      this.sayWaiters.set(id, { resolve, reject });
      this.worker.postMessage({
        type: "say",
        id,
        sentences: list,
        voice: this.voice,
        noise: this.character.noise,
        noiseW: this.character.noiseW,
      });
    }).then((result) => {
      this.making.delete(key);
      if (result.silent) return { silent: true, ints: new Int16Array(0), sampleRate: result.sampleRate };
      const entry = quantise(result);
      entry.boundaries = result.boundaries ?? null;
      if (this.wanted.has(key)) this.remember(key, entry);
      return entry;
    });
    this.making.set(key, promise);
    return promise;
  }

  /**
   * Keep the sentences in hand, up to `HELD_SENTENCES`.
   *
   * That used to be three — playing, next, being made — because the queue only ever
   * looked one sentence ahead. A voice slower than realtime needs a cushion rather than
   * a lookahead (M12: Cori 0.42×, Kokoro 0.33×), so the window is now large enough to
   * hold one: 24 sentences is about 3.5 MB at the worst case, held as `Int16` — 48 KB
   * per second at 24 kHz — and the conversion back is one pass per sentence at the
   * moment it is scheduled.
   */
  remember(key, entry) {
    this.audio.set(key, entry);
    this.order = this.order.filter((entry) => entry !== key);
    this.order.push(key);
    while (this.order.length > HELD_SENTENCES) {
      const oldest = this.order.shift();
      if (oldest !== key) this.audio.delete(oldest);
    }
  }

  /**
   * Make sentences ahead of the playhead until there is `targetSeconds` of them.
   *
   * The point of the change M12 asks for: below realtime a one-sentence lookahead is not a
   * buffer, it is the sentence that will arrive late. So the queue fills a cushion first
   * and starts when it is full, and the wait is the price of continuous speech.
   *
   * Sequential on purpose: the worker answers in the order it is asked, and asking for ten
   * sentences at once would only move the same work into a queue the visitor cannot see.
   * Stops early when a cancel bumps the generation, so a cushion is never built for a
   * reader who has stopped.
   *
   * Not called `prepare`: `prepare(options)` is the pack installer, the call that fetches,
   * hashes and opens the model, and shadowing it made every download return at once with
   * nothing fetched — the failure this name exists to prevent.
   */
  async prepareAhead(texts, options = {}) {
    if (!this.ready) return { seconds: 0, sentences: 0 };
    const token = this.token;
    const target = Number(options.targetSeconds) || 0;
    let seconds = 0;
    let sentences = 0;
    for (const entry of texts ?? []) {
      if (token !== this.token) break;
      if (target && seconds >= target) break;
      // A string is one sentence; an object with `sentences` is a block (§A5), and the
      // cushion is filled in the same unit the queue plays.
      const isBlock = entry && typeof entry === "object" && Array.isArray(entry.sentences);
      const result = isBlock
        ? await this.makeBlock(entry.sentences).catch(() => null)
        : await this.make(String(entry ?? "")).catch(() => null);
      if (!result || !result.ints.length) continue;
      seconds += result.ints.length / (result.sampleRate || this.pack.sampleRate);
      sentences += 1;
      options.onProgress?.({ seconds, sentences });
    }
    return { seconds, sentences };
  }

  /** Warm the next sentence — or the next block — while this one plays (§8.2, §A5). */
  prefetch(text) {
    if (!this.ready) return false;
    const block = text && typeof text === "object" && Array.isArray(text.sentences);
    const sentence = block ? "" : String(text ?? "").trim();
    if (!block && !sentence) return false;
    const made = block ? this.makeBlock(text.sentences) : this.make(sentence);
    made.catch(() => {
      // A sentence that will not make is reported when it is asked for aloud, not
      // from a lookahead the visitor never hears.
    });
    return true;
  }

  /**
   * Say one sentence.
   *
   * Returns at once when the samples are already here, which is what a prefetched
   * sentence is: the gap between sentences is then the scheduling latency and
   * nothing else. Otherwise the sentence is made first, and `onstart` fires when
   * its first sample is actually scheduled.
   */
  speak(text, handlers = {}) {
    const sentence = String(text ?? "").trim();
    if (!sentence) {
      // No text is no sound, which is a sentence that has ended rather than a failure:
      // the queue has to reach the end of the chapter whatever it is handed (§B1).
      handlers.onend?.();
      return true;
    }
    if (!this.ready) {
      handlers.onerror?.("The voice is still loading.");
      return false;
    }
    const context = this.context;
    if (!context) {
      handlers.onerror?.("This browser has no sound output for the local voice.");
      return false;
    }
    if (context.state === "suspended" && !this.paused) context.resume().catch(() => {});

    this.token += 1;
    const token = this.token;
    const key = sentenceKey(sentence, this.voice);
    const here = this.audio.get(key);
    if (here) {
      this.stats.hits += 1;
      this.play(token, here, handlers);
      return true;
    }
    this.stats.misses += 1;
    this.make(sentence).then(
      (result) => {
        if (token !== this.token) return;
        this.play(token, result, handlers);
      },
      (error) => {
        if (token === this.token) handlers.onerror?.(localErrorText(error));
      },
    );
    return true;
  }

  /**
   * Say one block: several sentences in one buffer, with a callback per sentence (§A5).
   *
   * The sentences are made at once and joined with no silence between them, which is the
   * whole point: a block has no hand-off, so the seam that used to be a worker round trip
   * is now nothing at all. What it does *not* do is carry intonation across the seam —
   * each engine is handed one sentence at a time inside the block, because none of them
   * reports where a sentence ends inside a longer utterance, and a highlight that guesses
   * is worse than a seam. `BUILD.md` says so plainly.
   */
  speakBlock(block, handlers = {}) {
    const sentences = (block?.sentences ?? []).map((entry) => String(entry ?? "").trim());
    if (!sentences.length) {
      handlers.onend?.();
      return true;
    }
    if (!this.ready) {
      handlers.onerror?.("The voice is still loading.");
      return false;
    }
    const context = this.context;
    if (!context) {
      handlers.onerror?.("This browser has no sound output for the local voice.");
      return false;
    }
    if (context.state === "suspended" && !this.paused) context.resume().catch(() => {});

    this.token += 1;
    const token = this.token;
    const key = `block:${JSON.stringify(sentences)}`;
    const here = this.audio.get(key);
    if (here) {
      this.stats.hits += 1;
      this.play(token, here, handlers);
      return true;
    }
    this.stats.misses += 1;
    this.makeBlock(sentences).then(
      (result) => {
        if (token !== this.token) return;
        this.play(token, result, handlers);
      },
      (error) => {
        if (token === this.token) handlers.onerror?.(localErrorText(error));
      },
    );
    return true;
  }

  play(token, result, handlers) {
    const context = this.context;
    if (!context || token !== this.token) return;
    // A sentence with nothing to say has no samples and no sound: it ends here, so the
    // queue moves to the next one instead of stopping on an ornament (§B1). The reader
    // is not told a sentence started, because none did.
    if (!result?.ints?.length) {
      handlers.onend?.();
      return;
    }
    let buffer;
    try {
      const floats = new Float32Array(result.ints.length);
      for (let i = 0; i < result.ints.length; i += 1) floats[i] = result.ints[i] / 32768;
      buffer = context.createBuffer(
        1,
        Math.max(1, floats.length),
        result.sampleRate || this.pack.sampleRate,
      );
      buffer.copyToChannel(floats, 0);
    } catch (error) {
      handlers.onerror?.(localErrorText(error));
      return;
    }
    this.stats.played += 1;
    this.stats.lastPeak = result.peak;
    this.stats.peak = Math.max(this.stats.peak, result.peak);
    this.stats.audioSeconds += buffer.duration;
    this.stats.synthMs += Number(result.ms) || 0;

    if (!this.gain && context.createGain) {
      this.gain = context.createGain();
      this.gain.connect(context.destination);
    }
    if (this.gain) this.gain.gain.value = clampVolume(this.volume);
    const source = context.createBufferSource();
    source.buffer = buffer;
    // Playout speed, not synthesis speed: 1.5× plays the samples 1.5× as fast,
    // which retimes speech by resampling it, so a speed far from 1 raises or
    // lowers the pitch with it. The alternative — the model's own duration
    // parameter — costs a synthesis per speed change, which §8.4 rules out here.
    source.playbackRate.value = this.rate;
    // One gain node for the whole engine: a volume change is a number, not a re-synthesis.
    source.connect(this.gain ?? context.destination);
    // Back to back with whatever is still playing, with a hair of slack so the
    // schedule is not already in the past when the audio thread sees it.
    const when = Math.max(context.currentTime + 0.02, this.cursor);
    // A buffer that joined one already scheduled had no silence in front of it. The first
    // buffer of a run is always a fresh start and is not a gap: the run began there.
    if (this.cursor > context.currentTime + 0.02) this.stats.seams += 1;
    else if (!this.freshRun) this.stats.gaps += 1;
    this.freshRun = false;
    this.cursor = when + buffer.duration / this.rate;
    this.sources.add(source);
    source.onended = () => {
      this.sources.delete(source);
      if (token === this.token) handlers.onend?.();
    };
    if (this.startTimer) window.clearTimeout(this.startTimer);
    this.startTimer = window.setTimeout(
      () => {
        this.startTimer = 0;
        if (token === this.token) handlers.onstart?.();
      },
      Math.max(0, (when - context.currentTime) * 1000),
    );
    try {
      source.start(when);
    } catch (error) {
      this.sources.delete(source);
      handlers.onerror?.(localErrorText(error));
      return;
    }
    // §A5: the sentences inside the block start where the worker said they did. One timer
    // per boundary, on the same clock the buffer was scheduled against, so the highlight
    // says the same words the voice does.
    const boundaries = result.boundaries;
    if (handlers.onsentence && Array.isArray(boundaries) && boundaries.length) {
      const rate = this.rate || 1;
      const sampleRate = result.sampleRate || this.pack.sampleRate;
      const ahead = Math.max(0, (when - context.currentTime) * 1000);
      boundaries.forEach((boundary, index) => {
        const at = ahead + (Number(boundary.start || 0) / sampleRate / rate) * 1000;
        this.sentenceTimers.push(
          window.setTimeout(() => {
            if (token === this.token) handlers.onsentence?.(index);
          }, Math.max(0, at)),
        );
      });
    }
  }

  /** How much audio is held, in samples and bytes, for §12's memory figure. */
  retained() {
    let bytes = 0;
    for (const entry of this.audio.values()) bytes += entry.ints.length * 2;
    return { sentences: this.audio.size, bytes };
  }

  /**
   * Silence now.
   *
   * The sound stops and the sentence being made is dropped when it arrives — the
   * generation below is what makes that true (§8.2). The samples already in hand
   * are kept, at most three of them: pressing play again then starts from the
   * voice rather than from the back of a worker queue, and they are dropped when
   * the engine is destroyed or when newer sentences push them out.
   */
  cancel() {
    this.token += 1;
    this.freshRun = true;
    for (const timer of this.sentenceTimers) window.clearTimeout(timer);
    this.sentenceTimers.length = 0;
    if (this.startTimer) {
      window.clearTimeout(this.startTimer);
      this.startTimer = 0;
    }
    for (const source of this.sources) {
      try {
        source.stop();
      } catch {
        // Already stopped: the token is what silences it either way.
      }
    }
    this.sources.clear();
    this.cursor = 0;
    this.paused = false;
    // Nothing is wanted any more: a reply that arrives from here on is dropped
    // unless a later press asks for that same sentence, which is why `making` is
    // left alone — a second press for a sentence already being made joins it
    // rather than starting the work again.
    this.wanted.clear();
  }

  pause() {
    if (!this.context || this.paused) return false;
    try {
      this.context.suspend();
      this.paused = true;
      return true;
    } catch {
      return false;
    }
  }

  resume() {
    if (!this.context || !this.paused) return false;
    try {
      this.context.resume();
      this.paused = false;
      return true;
    } catch {
      return false;
    }
  }

  destroy() {
    this.cancel();
    this.audio.clear();
    this.order = [];
    this.making.clear();
    try {
      this.worker?.terminate();
    } catch {
      // Nothing to terminate.
    }
    this.worker = null;
    this.ready = false;
    this.info = null;
  }
}

function localErrorText(error) {
  const message = String(error?.message ?? error ?? "");
  if (/too long|too many|single word/.test(message)) {
    return "That sentence was too long for the local voice.";
  }
  if (/not loaded|refused|could not start/.test(message)) {
    return "The local voice could not start. The device voice is still available.";
  }
  return message ? `The local voice stopped (${message}).` : "The local voice stopped.";
}

/** Build one engine for the chosen pack, or null when there is no such pack. */
export function create(options = {}) {
  const pack = packById(options.pack ?? PACKS[0]?.id ?? "");
  if (!pack) return null;
  return new LocalEngine(pack, { ...options, voice: voiceOf(pack, options.voice)?.id ?? "" });
}
