import { withStopPause } from "./kitten.js";

const rate = 24000;
const maxLength = 240;
const voiceIndex = new Map([["amelia",0],["oscar",1]]);

function split(text) {
  const chars = Array.from(text);
  const mid = Math.floor(chars.length / 2);
  if (!mid) throw new Error("NeuTTS could not read this character");
  const quarter = Math.ceil(mid / 2);
  for (const boundary of [/[.!?;:,—]/u, /\s/u]) {
    for (let d=0; d<quarter; d++) {
      for (const at of [mid-d,mid+d]) {
        if (boundary.test(chars[at-1])) return [chars.slice(0,at).join(""), chars.slice(at).join("")];
      }
    }
  }
  return [chars.slice(0,mid).join(""), chars.slice(mid).join("")];
}

function trimPadding(pcm) {
  const frame = rate / 100;
  const quiet = start => {
    let energy = 0;
    for (let i=start; i<start+frame; i++) energy += pcm[i]*pcm[i];
    return energy < frame * 10**(-5.5);
  };
  let first = 0;
  let last = pcm.length;
  while (first+frame <= last && quiet(first)) first += frame;
  while (last-frame >= first && quiet(last-frame)) last -= frame;
  return pcm.subarray(Math.max(0,first-2*frame),Math.min(pcm.length,last+18*frame));
}

export function miniPauseMs(text, continuation = false) {
  const end = text.trimEnd().replace(/["'”’»›)\]}]+$/u, "").trimEnd();
  if (/(?:…|\.{3})$/u.test(end)) return 600;
  if (end.endsWith("?")) return 480;
  if (end.endsWith("!")) return 460;
  if (end.endsWith(".")) return 420;
  if (/[;:—–]$/u.test(end)) return 240;
  if (end.endsWith(",")) return 150;
  return continuation ? 70 : 320;
}

export function readMini(runtime, voice, text) {
  const index = voiceIndex.get(voice?.id);
  if (index === undefined || !Number.isInteger(voice.seed)) throw new Error("Unknown NeuTTS voice");
  const parts = [];
  function read(chunk, continuation = false) {
    chunk = chunk.trim();
    if (!/[\p{L}\p{N}]/u.test(chunk)) return;
    if (chunk.length <= maxLength) {
      const count = runtime.ccall("neu_say","number",["number","number","string"],[index,voice.seed,chunk]);
      if (count === 0) return;
      if (count > 0) {
        const start = runtime._neu_pcm() >>> 2;
        const heap = runtime.HEAPF32;
        if (!start || start+count > heap.length) throw new Error("Invalid NeuTTS audio");
        const pcm = trimPadding(heap.subarray(start,start+count));
        if (!pcm.every(Number.isFinite)) throw new Error("Invalid NeuTTS samples");
        const padded = withStopPause(pcm,chunk,rate,miniPauseMs(chunk,continuation));
        parts.push(padded === pcm ? pcm.slice() : padded);
        return;
      }
      if (count !== -2) throw new Error(runtime.UTF8ToString(runtime._neu_error()) || "NeuTTS synthesis failed");
    }
    const [left,right] = split(chunk);
    read(left,true);
    read(right,continuation);
  }
  read(text.replaceAll("\0"," "));
  if (parts.length === 1) return parts[0];
  const joined = new Float32Array(parts.reduce((total,part)=>total+part.length,0));
  let at = 0;
  for (const part of parts) {
    joined.set(part,at);
    at += part.length;
  }
  return joined;
}

function openNarrator(runtime,backbone,threads) {
  const key = "minitts.settings.temp";
  const header = new DataView(backbone,0,Math.min(backbone.byteLength,2048));
  const prefix = new TextDecoder("iso-8859-1").decode(header);
  const at = prefix.indexOf(key);
  const type = at+key.length;
  const tune = prefix.startsWith("GGUF") && at >= 8 && type+12 <= header.byteLength &&
    header.getBigUint64(at-8,true) === BigInt(key.length) &&
    header.getUint32(type,true) === 12 && header.getFloat64(type+4,true) === 0.3;
  try {
    if (tune) header.setFloat64(type+4,0.5,true);
    runtime.FS.writeFile("/backbone.gguf",new Uint8Array(backbone),{canOwn:true});
    return runtime._neu_open(threads);
  } finally {
    if (tune) header.setFloat64(type+4,0.3,true);
  }
}

export function miniThreads(scope = globalThis) {
  if (!scope.crossOriginIsolated || typeof scope.SharedArrayBuffer !== "function" ||
      typeof scope.Worker !== "function") return 1;
  const cores = scope.navigator?.hardwareConcurrency;
  return Number.isInteger(cores) && cores > 1 ? Math.min(4,cores) : 1;
}

async function openRuntime(files,threads) {
  const name = threads > 1 ? "neutts-threaded" : "neutts";
  const glue = files[name+".mjs"];
  const binary = files[name+".wasm"];
  const backbone = files["neutts-backbone-q8_0.gguf"];
  const decoder = files["neutts-decoder-q8_0.gguf"];
  if (![glue,binary,backbone,decoder].every(file=>file?.byteLength)) throw new Error("Incomplete NeuTTS pack");
  const url = URL.createObjectURL(new Blob([glue],{type:"text/javascript"}));
  const options = {wasmBinary:new Uint8Array(binary),locateFile:name=>name};
  let runtime, timer, onError;
  try {
    const {default:create} = await import(url);
    if (threads > 1) {
      options.mainScriptUrlOrBlob = url;
      options.threads = threads;
      const failure = new Promise((_,reject)=>{
        timer = setTimeout(()=>reject(new Error("NeuTTS thread startup timed out")),15000);
        onError = event=>{
          event.preventDefault();
          reject(event.error || new Error("NeuTTS worker refused"));
        };
        globalThis.addEventListener("error",onError);
      });
      runtime = await Promise.race([create(options),failure]);
    } else {
      runtime = await create(options);
    }
    runtime.FS.writeFile("/decoder.gguf",new Uint8Array(decoder),{canOwn:true});
    if (openNarrator(runtime,backbone,threads) !== 0) {
      throw new Error(runtime.UTF8ToString(runtime._neu_error()) || "NeuTTS could not start");
    }
    return runtime;
  } catch (error) {
    (runtime || options).PThread?.terminateAllThreads();
    throw error;
  } finally {
    clearTimeout(timer);
    if (onError) globalThis.removeEventListener("error",onError);
    URL.revokeObjectURL(url);
  }
}

export async function loadNeuTTS({files,pack}) {
  let threads = miniThreads();
  let runtime;
  try {
    runtime = await openRuntime(files,threads);
  } catch (error) {
    if (threads === 1) throw error;
    threads = 1;
    runtime = await openRuntime(files,threads);
  }
  const voices = pack.voices;
  return {
    voices,
    threads,
    sampleRate: rate,
    say(text,id) {
      return readMini(runtime,voices.find(voice=>voice.id===id),text);
    }
  };
}
