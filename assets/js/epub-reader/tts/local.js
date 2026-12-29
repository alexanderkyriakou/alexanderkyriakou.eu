import { PACKS, packById, voiceOf } from "./packs/index.js";
import { installPack, packFiles, packPresence, readFile } from "./packs/store.js";

const HELD_SENTENCES = 24;

async function packBuffers(pack, { cacheName, onProgress, signal } = {}) {
  const files = packFiles(pack);
  if (!files.length) throw new Error("this voice pack declares no files");

  const presence = await packPresence(pack, cacheName);
  const complete = presence.total > 0 && presence.present === presence.total;
  const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
  let source = "cache";
  if (complete) {

    onProgress?.({ loaded: 0, total: totalBytes, cached: true, file: files[0].path, index: 0, files: files.length });
  } else {

    source = (await installPack(pack, { cacheName, signal, onProgress })).source;
  }

  const buffers = [];
  let checked = 0;
  for (const [index, file] of files.entries()) {
    const buffer = await readFile(pack, file.path, cacheName);
    if (!buffer) throw new Error("the local voice could not be kept on this device");
    buffers.push({ path: file.path, buffer });
    checked += file.bytes;

    if (complete) {
      onProgress?.({ loaded: checked, total: totalBytes, cached: true, file: file.path, index, files: files.length });
    }
  }
  return { files: buffers, source };
}

function replyWithTick(reply, onProgress, tick, everyMs = 4000) {
  if (typeof onProgress !== "function") return reply;
  const timer = setInterval(() => onProgress(tick()), everyMs);
  const stop = () => clearInterval(timer);
  reply.then(stop, stop);
  return reply;
}

function quantise(result) {
  const samples = result.samples;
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

function blockKey(sentences, voice) {
  return `block:${voice}:${JSON.stringify(sentences)}`;
}

function clampRate(value) {
  const rate = Number(value);
  if (!Number.isFinite(rate)) return 1;
  return Math.min(2, Math.max(0.5, rate));
}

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

    this.volume = clampVolume(options.volume);
    this.character = {
      noise: clampUnit(options.character?.noise, 0.667),
      noiseW: clampUnit(options.character?.noiseW, 0.8),
    };
    this.voice = options.voice || pack.voices[0]?.id || "";

    this.engine = pack.engine || "tiny-voca";
    this.cacheName = options.cacheName || "";

    this.build = String(options.build ?? "");

    this.context = options.context ?? null;

    this.token = 0;
    this.worker = null;
    this.ready = false;
    this.preparing = null;
    this.info = null;

    this.modelSource = "";
    this.requestId = 0;
    this.loadWaiters = new Map();
    this.sayWaiters = new Map();

    this.audio = new Map();
    this.making = new Map();
    this.order = [];
    this.sources = new Set();
    this.cursor = 0;
    this.startTimer = 0;
    this.queueTimer = 0;
    this.paused = false;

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

    this.wanted = new Set();

    this.sentenceTimers = [];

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
    if (options.voice && options.voice !== this.voice) {

      this.audio.clear();
      this.order = [];
      this.making.clear();
      this.wanted.clear();
      this.token += 1;
      this.voice = options.voice;
    }

  }

  voices() {
    return this.pack.voices.map((voice) => ({ id: voice.id, label: voice.label, lang: this.lang }));
  }

  prepare({ onProgress, signal } = {}) {
    if (this.ready) return Promise.resolve(this.info);
    if (this.preparing) return this.preparing;
    const preparing = (async () => {
      const { files, source } = await packBuffers(this.pack, {
        cacheName: this.cacheName,
        signal,
        onProgress: (info) => {
          if (typeof info.cached === "boolean") this.modelSource = info.cached ? "cache" : "network";
          onProgress?.(info);
        },
      });
      if (this.preparing !== preparing) throw new Error("Voice closed");
      this.modelSource = source;
      const worker = this.createWorker();
      const id = ++this.requestId;

      worker.postMessage(
        {
          type: "load",
          id,
          engine: this.engine,
          files,

          pack: { voices: this.pack.voices ?? [], sampleRate: this.pack.sampleRate, scales: this.pack.scales },
        },
        files.map((file) => file.buffer),
      );
      const reply = new Promise((resolve, reject) => this.loadWaiters.set(id, { resolve, reject }));
      const info = await replyWithTick(
        reply,

        onProgress,
        () => ({ keeping: true, loaded: 1, total: 1, cached: true, file: "", index: 0, files: 1 }),
      );
      if (this.preparing !== preparing) throw new Error("Voice closed");
      this.ready = true;
      this.info = info;
      return info;
    })();
    this.preparing = preparing;
    preparing.catch(() => {

      if (this.preparing === preparing) this.preparing = null;
    });
    return preparing;
  }

  createWorker() {
    if (this.worker) return this.worker;
    const url = new URL("./worker.js", import.meta.url);

    if (this.build) url.searchParams.set("v", this.build);
    const worker = new Worker(url, {
      type: "module",
      name: "oer-voice",
    });
    worker.onmessage = (event) => this.receive(event.data ?? {});
    worker.onerror = worker.onmessageerror = (event) => {
      if (this.worker !== worker) return;
      this.worker = null;
      worker.terminate();
      this.failPending(new Error(event?.message || "the local voice could not start"));
    };
    this.worker = worker;
    return worker;
  }

  receive(data) {
    if (data.type === "ready") {
      const waiter = this.loadWaiters.get(data.id);
      this.loadWaiters.delete(data.id);
      waiter?.resolve({ sampleRate: data.sampleRate, voices: data.voices, loadMs: data.loadMs, threads: data.threads });
      return;
    }
    if (data.type === "failed") {

      const loading = this.loadWaiters.get(data.id);
      if (loading) {
        this.loadWaiters.delete(data.id);
        this.ready = false;
        this.preparing = null;

        this.error = data.message || "the local voice could not be decoded";
        loading.reject(new Error(this.error));
        return;
      }
    }
    if (data.type === "silence") {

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

          boundaries: Array.isArray(data.boundaries) ? data.boundaries : null,
        });
      } else {
        waiter?.reject(new Error(data.message || "the local voice failed"));
      }
    }
  }

  make(text) {
    return this.requestSpeech(sentenceKey(text, this.voice), { text });
  }

  makeBlock(sentences) {
    const list = (sentences ?? []).map((entry) => String(entry ?? "").trim());
    return this.requestSpeech(blockKey(list, this.voice), { sentences: list });
  }

  hasAudio(next) {
    if (!next) return false;
    const key = typeof next === "string" ? sentenceKey(next, this.voice)
      : blockKey(next.sentences.map((line) => line.trim()), this.voice);
    return Boolean(this.audio.get(key)?.ints.length);
  }

  requestSpeech(key, input) {
    const made = this.audio.get(key);
    if (made) return Promise.resolve(made);
    this.wanted.add(key);
    const running = this.making.get(key);
    if (running) return running;

    const id = ++this.requestId;
    const promise = new Promise((resolve, reject) => {
      this.sayWaiters.set(id, { resolve, reject });
      this.worker.postMessage({
        type: "say",
        id,
        ...input,
        voice: this.voice,
        noise: this.character.noise,
        noiseW: this.character.noiseW,
      });
    }).then((result) => {
      if (result.silent || this.making.get(key) !== promise) {
        return { silent: true, ints: new Int16Array(0), sampleRate: result.sampleRate };
      }
      const entry = quantise(result);
      if (input.sentences) entry.boundaries = result.boundaries ?? null;
      if (this.wanted.has(key)) this.remember(key, entry);
      return entry;
    }).finally(() => {
      this.sayWaiters.delete(id);

      if (this.making.get(key) === promise) {
        this.making.delete(key);
        this.wanted.delete(key);
      }
    });
    this.making.set(key, promise);
    return promise;
  }

  failPending(error) {
    this.preparing = null;
    this.ready = false;
    this.info = null;
    for (const waiters of [this.loadWaiters, this.sayWaiters]) {
      for (const { reject } of waiters.values()) reject(error);
      waiters.clear();
    }
  }

  remember(key, entry) {
    this.audio.set(key, entry);
    this.order = this.order.filter((entry) => entry !== key);
    this.order.push(key);
    while (this.order.length > HELD_SENTENCES) {
      const oldest = this.order.shift();
      if (oldest !== key) this.audio.delete(oldest);
    }
  }

  async prepareAhead(texts, options = {}) {
    if (!this.ready) return { seconds: 0, sentences: 0 };
    const token = this.token;
    const target = Number(options.targetSeconds) || 0;
    let seconds = 0;
    let sentences = 0;
    for (const entry of texts ?? []) {
      if (token !== this.token) break;
      if (target && seconds >= target) break;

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

  prefetch(text) {
    if (!this.ready) return false;
    const block = text && typeof text === "object" && Array.isArray(text.sentences);
    const sentence = block ? "" : String(text ?? "").trim();
    if (!block && !sentence) return false;
    const made = block ? this.makeBlock(text.sentences) : this.make(sentence);
    made.catch(() => {

    });
    return true;
  }

  speak(text, handlers = {}) {
    const sentence = String(text ?? "").trim();
    if (!sentence) {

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

    const key = blockKey(sentences, this.voice);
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

    source.playbackRate.value = this.rate;

    source.connect(this.gain ?? context.destination);

    const when = Math.max(context.currentTime + 0.02, this.cursor);

    if (this.cursor > context.currentTime + 0.02) this.stats.seams += 1;
    else if (!this.freshRun) this.stats.gaps += 1;
    this.freshRun = false;
    this.cursor = when + buffer.duration / this.rate;
    this.sources.add(source);
    source.onended = () => {
      this.sources.delete(source);
      if (token !== this.token) return;
      if (this.queueTimer) window.clearTimeout(this.queueTimer);
      this.queueTimer = 0;
      handlers.onend?.();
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

    if (handlers.onqueue && buffer.duration > 0.12) {
      this.queueTimer = window.setTimeout(() => {
        this.queueTimer = 0;
        const remaining = this.cursor - context.currentTime;
        if (token === this.token && context.state === "running" && remaining > 0.02 && remaining <= 0.12) {
          handlers.onqueue();
        }
      }, Math.max(0, (this.cursor - context.currentTime - 0.08) * 1000));
    }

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

  retained() {
    let bytes = 0;
    for (const entry of this.audio.values()) bytes += entry.ints.length * 2;
    return { sentences: this.audio.size, bytes };
  }

  cancel() {
    this.token += 1;
    this.freshRun = true;
    if (this.queueTimer) window.clearTimeout(this.queueTimer);
    this.queueTimer = 0;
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

      }
    }
    this.sources.clear();
    this.cursor = 0;
    this.paused = false;

    this.wanted.clear();
    if (this.engine === "neutts" && this.sayWaiters.size) {
      this.worker?.terminate();
      this.worker = null;
      this.making.clear();
      this.failPending(new Error("Reading stopped"));
    }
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
    this.failPending(new Error("Voice closed"));
    try {
      this.worker?.terminate();
    } catch {

    }
    this.worker = null;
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

export function create(options = {}) {
  const pack = packById(options.pack ?? PACKS[0]?.id ?? "");
  if (!pack) return null;
  return new LocalEngine(pack, { ...options, voice: voiceOf(pack, options.voice)?.id ?? "" });
}
