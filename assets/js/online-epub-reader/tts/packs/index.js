// The voice packs this reader knows about.
//
// A pack is a model file, a size, a licence and a list of voices: the reader
// itself knows nothing else about it, so a bigger voice later is an entry here
// and a download, not a rewrite of the queue, the highlight or the position.
//
// Nothing in this file is fetched until a visitor chooses it. `bytes` is what the
// picker shows before anything happens, and it is a measured number, not an
// estimate: `tools/fetch-model.mjs` checks it against the file on disk.

/**
 * Where the packs live. The model is no longer in this repository: it is served from
 * the R2 bucket behind `models.alexanderkyriakou.eu`, the one origin outside this site
 * the page is allowed to contact (§3), so the copy that publishes this reader carries
 * the code and not the 8 MB. `LOCAL_BASE` stays because a pack small enough to commit
 * — a fixture, a future voice — still can be.
 */
export const LOCAL_BASE = "/assets/data/online-epub-reader/";

/**
 * The bucket, and the two layouts in use. `HOST` is the bare origin: this domain mounts
 * the bucket under `/tts/`, and answers anything else with the site's own 404 page —
 * measured, `…/packs/kitten-pico/` is that 404 while `…/tts/packs/kitten-pico/` is the
 * object. So `REMOTE_BASE` is §8.6's `packs/<id>/<version>/` *as mounted*, which is
 * `tts/` + that layout, and tiny-voca sits at `tts/` beside it. A pack that cannot be
 * read is a line in the picker and the device voice, not a broken control.
 */
// The platform's own voice: `rate` and `volume` are native properties of an utterance,
// and pitch is one too — but v3 does not offer pitch anywhere (§2.4), so it is not here.
export const SPEECH_CONTROLS = ["speed", "volume"];

const REMOTE_BASE = "https://models.alexanderkyriakou.eu/tts/packs/";
export const HOST = "https://models.alexanderkyriakou.eu/";

export const PACKS = [
  {
    id: "tiny-voca",
    // Speed is a playback rate here, so it also moves the pitch: the panel says so.
    controls: ["speed", "volume"],
    label: "tiny-voca",
    // The pack's version, carried in every file's URL as `?v=`. It changes when the
    // bytes do, so a cached copy can never be read as the new one.
    version: "8436ad1c",
    // The bucket, where the model actually lives. First use fetches it once, from an
    // origin the page is allowed to contact; after that it is in this browser's cache
    // and reads offline like anything else.
    base: `${HOST}tts/`,
    // The pack's descriptor, beside this file, is `tiny-voca.json` (§10.3): it used to sit
    // at the site root as `manifest.json`, where every browser and every tool reads that
    // name as a web manifest. Nothing fetches it — this entry is what the page reads — it
    // is the pack's own statement of its files, kept so the layout can be checked by eye.
    // One file. A larger pack lists a model, its weights and its runtime here, and
    // nothing else in the page changes (§8.6).
    files: [
      {
        path: "tiny-voca-js.gguf",
        bytes: 7988384,
        sha256: "8436ad1c9b57c3533c925588a1b3563f906079a89c081ac0bec9f31ad6e28653",
      },
    ],
    // The whole download, measured with tools/fetch-model.mjs. The picker prints
    // it before anything is fetched, and the progress figure divides by it;
    // `verify-offline.mjs` checks it against the sum of the files above.
    bytes: 7988384,
    sampleRate: 24000,
    // No ONNX runtime, no WebAssembly, no npm package: the model and its
    // phonemizer are plain modules, vendored unmodified beside this file.
    runtime: "plain JavaScript, vendored",
    licence: {
      name: "Apache-2.0",
      url: "/assets/js/online-epub-reader/tts/LICENSE",
    },
    upstream: "https://github.com/n4ze3m/tiny-voca",
    // The id is what the engine speaks with; the label is only ever shown. Upstream calls
    // these F2 and M2, which means nothing to a reader, so the picker says what they are
    // and the ids are left alone — a pack's ids are its interface. The male voice is
    // listed first: it is the one a reader expects to hear first when neither is chosen.
    voices: [
      { id: "M2", label: "Male" },
      { id: "F2", label: "Female" },
    ],
    // Measured in the browser, in the page, on one thread: 2.31× to 3.46× realtime
    // across the harness runs and a verifier's runs on the build machine — a sample
    // of runs, not a range the device is promised, and no phone has been tried. The
    // upstream "70× realtime" figure is not repeated: it was four native threads,
    // not one browser thread.
    speed: "2.3× to 3.5× realtime across sampled runs",
  },
  {
    // §18: a second voice, on ONNX Runtime. The graph and its four voices are Kitten
    // TTS 2 pico, Apache-2.0, 7.6 MB of model for 7.2 M parameters per language, and no
    // phonemizer to ship: the front end is a dictionary the pack carries plus rules for
    // the words it lacks, all in `tts/g2p-en.js`. The runtime is 11,279,369 B and it is
    // named by absolute URL so that a *second* ONNX pack finds it already here.
    id: "kitten-pico",
    controls: ["speed", "volume"],
    label: "Kitten pico",
    version: "1968e082",
    base: `${REMOTE_BASE}kitten-pico/1968e082/`,
    engine: "kitten",
    files: [
      { path: "kitten-pico-en.onnx", bytes: 7953526, sha256: "1968e082b71154a1e0e64ebea01d659b75683729b23869d021e183364dcd338a" },
      { path: "voices.f32", bytes: 2088960, sha256: "842ddb7c3400aae64434ebd9a985030aa107ef3e99338f4c7595cc5abc12f770" },
      { path: "cmu_misaki_us.json", bytes: 3418388, sha256: "ae564e1a76df3501058a5ec99d135d016759c9475042fb6c3811374daee1ef04" },
      { path: "vocab.json", bytes: 1313, sha256: "f96ba7baac25095152c28d9d23bca33685cd7411aad802f9fb1c9a3d2b06d046" },
      // Fetched from the bucket, kept under a path on this origin: ONNX Runtime resolves
      // its thread proxy and its `.wasm` relative to the module's URL, which a `blob:` URL
      // cannot answer and the service worker can (§18.3, `sw.js` `ortReply`). Both packs
      // name the same three paths, so the second one finds the 11,279,369 B already here.
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort.wasm.min.mjs",
        from: `${HOST}tts/ort/1.22.0/ort.wasm.min.mjs`,
        bytes: 48259,
        sha256: "6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265",
      },
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.wasm",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.wasm`,
        bytes: 11210254,
        sha256: "71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4",
      },
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.mjs",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.mjs`,
        bytes: 20856,
        sha256: "30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8",
      },
    ],
    bytes: 24741556,
    sampleRate: 24000,
    styleWidth: 256,
    runtime: "onnxruntime-web 1.22.0, WebAssembly, CPU, one thread",
    licence: {
      name: "Apache-2.0",
      url: "https://huggingface.co/KittenML/kitten-tts-2-pico",
    },
    upstream: "https://huggingface.co/KittenML/kitten-tts-2-pico",
    voices: [
      { id: "eleanor", label: "Eleanor" },
      { id: "edith", label: "Edith" },
      { id: "otis", label: "Otis" },
      { id: "frank", label: "Frank" },
    ],
  },
  {
    // Kitten's int4 build: 8,832,023 B of graph against pico's 7,953,526, the same engine and
    // the same [510, 256] style table, and four voices of its own — Martha and Max are not in
    // pico's set, which is the reason to offer it at all. It shares pico's runtime and
    // dictionary by absolute URL, so choosing it after pico downloads 10,922,296 B and no
    // runtime and no dictionary at all; a visitor who has neither pays the 25,620,053 B the
    // picker prints, and gets the slower reading below for it.
    //
    // It is not faster than pico and does not pretend to be: measured in the page on this
    // machine, 3.45 s of speech in 1,532 ms (2.25×) against pico's 4.3×, and the sentence
    // opened its graph in 1,268 ms. Its own config says `style_dim: 128` while the voice table
    // measures 256, exactly as mini's does, which is why the adapter takes the width from the
    // table and checks it rather than trusting the config.
    //
    // One caveat, and it is in the pack's own config: int4 weights need ONNX Runtime 1.20 or
    // later. The page ships 1.22.0 and speaks it; a native `onnxruntime` 1.19.2 refuses the
    // graph with "two nodes with same node name (/GatherSliceToSplitFusion/)".
    id: "kitten-nano",
    controls: ["speed", "volume"],
    label: "Kitten nano",
    version: "f6a5c905",
    base: `${REMOTE_BASE}kitten-nano/f6a5c905/`,
    engine: "kitten",
    files: [
      { path: "kitten-nano-en.onnx", bytes: 8832023, sha256: "f6a5c905c0cdc079c224dd569e934dd7aa1a3fd10b045624b34d3128779c21c2" },
      { path: "voices.f32", bytes: 2088960, sha256: "ef8449e5dadc5090b6d39281da7b55834d6640ada99259a11f9f45797061a964" },
      { path: "vocab.json", bytes: 1313, sha256: "f96ba7baac25095152c28d9d23bca33685cd7411aad802f9fb1c9a3d2b06d046" },
      // The readings and the runtime are the files pico already brought: named by absolute URL
      // so there is one copy on the bucket and one in this browser, not two.
      {
        path: `${REMOTE_BASE}kitten-pico/1968e082/cmu_misaki_us.json?v=1968e082`,
        bytes: 3418388,
        sha256: "ae564e1a76df3501058a5ec99d135d016759c9475042fb6c3811374daee1ef04",
      },
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort.wasm.min.mjs",
        from: `${HOST}tts/ort/1.22.0/ort.wasm.min.mjs`,
        bytes: 48259,
        sha256: "6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265",
      },
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.wasm",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.wasm`,
        bytes: 11210254,
        sha256: "71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4",
      },
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.mjs",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.mjs`,
        bytes: 20856,
        sha256: "30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8",
      },
    ],
    bytes: 25620053,
    sampleRate: 24000,
    styleWidth: 256,
    runtime: "onnxruntime-web 1.22.0, WebAssembly, CPU, one thread",
    // Measured, not estimated: 3.45 s of speech made in 1,532 ms, one WASM thread, this
    // machine. A voice that is slower than pico and four times the graph's honesty to say so.
    speed: "2.2× realtime, measured on one thread",
    licence: {
      name: "Apache-2.0",
      url: "https://huggingface.co/KittenML/kitten-tts-2-nano",
    },
    upstream: "https://huggingface.co/KittenML/kitten-tts-2-nano",
    voices: [
      { id: "eleanor", label: "Eleanor" },
      { id: "martha", label: "Martha" },
      { id: "otis", label: "Otis" },
      { id: "max", label: "Max" },
    ],
  },
  {
    // §8.1's large voice, at last. Kokoro 82M, Apache-2.0, int8 weights: 92,361,116 B of graph
    // against pico's 7.9 MB, and it is the same three inputs and the same [510, 256] style
    // table, so the engine is `kitten`'s with one output instead of two (`tts/kokoro.js`).
    // No CMU dictionary either: Kokoro's vocab is the 115 phonemes `g2p-en.js` already
    // emits, measured against the front end before this entry was written. The runtime is
    // the same three absolute paths, so choosing this after pico downloads no runtime at
    // all — and choosing it first downloads it once, for both.
    id: "kokoro-82m",
    controls: ["speed", "volume"],
    label: "Kokoro 82M",
    version: "fbae9257",
    base: `${REMOTE_BASE}kokoro-82m/fbae9257/`,
    engine: "kokoro",
    files: [
      { path: "kokoro-82m-en.onnx", bytes: 92361116, sha256: "fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478" },
      { path: "voices.f32", bytes: 2088960, sha256: "c7dc5332c56f5786afb6ef28a08d6f248370c18523894bd76d049aca8d9d71a1" },
      { path: "vocab.json", bytes: 1155, sha256: "4ba5f68e5485016a7ecb7fc666bf86b900d3c776ebdcf80ef9e4bb06c63c9622" },
      // The readings, and the one file this pack does not own. Kokoro's tokens are the
      // phonemes, but which phonemes a word has comes from the CMU dictionary — Kitten
      // pico's pack already carries the same 3,418,388 B file, and naming that absolute URL
      // means one copy on the bucket and one in the cache instead of two. Without it the
      // rules read 61 of 76 words differently ("the" as θˈi, not ðə), which is what "it
      // reads a bit weirdly" turned out to be.
      {
        path: `${REMOTE_BASE}kitten-pico/1968e082/cmu_misaki_us.json?v=1968e082`,
        bytes: 3418388,
        sha256: "ae564e1a76df3501058a5ec99d135d016759c9475042fb6c3811374daee1ef04",
      },
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort.wasm.min.mjs",
        from: `${HOST}tts/ort/1.22.0/ort.wasm.min.mjs`,
        bytes: 48259,
        sha256: "6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265",
      },
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.wasm",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.wasm`,
        bytes: 11210254,
        sha256: "71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4",
      },
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.mjs",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.mjs`,
        bytes: 20856,
        sha256: "30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8",
      },
    ],
    bytes: 109148988,
    sampleRate: 24000,
    styleWidth: 256,
    runtime: "onnxruntime-web 1.22.0, WebAssembly, CPU, one thread",
    // Measured, not estimated, and printed in the consent line before a byte is fetched:
    // 7.98 s of speech made in 27,193 ms on the build machine, one WASM thread — 0.29×,
    // so a reader hears a sentence and then waits for the next one. The number is here
    // because a 101 MB download that cannot keep up is something to know *before* choosing
    // it, and because pretence about speed is the one thing this pack invites.
    speed: "0.29× realtime, measured on one thread",
    licence: {
      name: "Apache-2.0",
      url: "https://huggingface.co/hexgrad/Kokoro-82M",
    },
    upstream: "https://huggingface.co/hexgrad/Kokoro-82M",
    voices: [
      { id: "af_heart", label: "Heart" },
      { id: "am_michael", label: "Michael" },
      { id: "af_bella", label: "Bella" },
      { id: "am_fenrir", label: "Fenrir" },
    ],
  },
  {
    // Piper, at last, and a different shape of voice: a VITS graph trained on espeak-ng's
    // phonemes, `en-gb-x-rp` for both of these, taking `input`, `input_lengths` and
    // `scales` rather than Kitten's tokens and style row. One file is one voice, so each of
    // the two en_GB voices is a pack of its own, and `tts/piper.js` is the mapping from
    // misaki's alphabet to espeak's: eleven of the 45 symbols differ, and a coda `ɹ` is
    // dropped the way the RP voice that trained it does.
    //
    // 63,221,984 B of weights, and the same shared files every ONNX pack names — the
    // runtime's three, and Kitten's copy of the CMU dictionary, which is where the readings
    // come from. That dictionary is American, so this is an American lexicon spoken with a
    // British voice: the vowels are the dictionary's, the accent is the model's.
    id: "piper-alba",
    controls: ["speed", "volume", "noise"],
    label: "Piper",
    version: "1f9da809",
    base: `${REMOTE_BASE}piper-alba/1f9da809/`,
    engine: "piper",
    files: [
      { path: "en_GB-alba-medium.onnx", bytes: 63221984, sha256: "1f9da809b6da1ef4190bb5dd6cce4f4af803274539e9cf9e0693085150bac3d7" },
      { path: "en_GB-alba-medium.onnx.json", bytes: 6295, sha256: "ed4b1f015a8aae5eb26d4bdeed7b712c660f5698a0dd954aa6df9c8be60b900b" },
      {
        path: `${REMOTE_BASE}kitten-pico/1968e082/cmu_misaki_us.json?v=1968e082`,
        bytes: 3418388,
        sha256: "ae564e1a76df3501058a5ec99d135d016759c9475042fb6c3811374daee1ef04",
      },
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort.wasm.min.mjs",
        from: `${HOST}tts/ort/1.22.0/ort.wasm.min.mjs`,
        bytes: 48259,
        sha256: "6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265",
      },
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.wasm",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.wasm`,
        bytes: 11210254,
        sha256: "71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4",
      },
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.mjs",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.mjs`,
        bytes: 20856,
        sha256: "30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8",
      },
    ],
    bytes: 77926036,
    sampleRate: 22050,
    runtime: "onnxruntime-web 1.22.0, WebAssembly, CPU, one thread",
    speed: "2.5× realtime, measured on one thread",
    // CC BY 4.0 is the training set's licence — Hi-Fi TTS, the reader Cori Samuel — not a
    // formality: the attribution rides in this field, and the page's licence paragraph
    // names her beside it.
    licence: {
      name: "CC BY 4.0 voice data (Hi-Fi TTS, reader Cori Samuel); Piper is MIT",
      url: "https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_GB/alba/medium",
    },
    upstream: "https://huggingface.co/rhasspy/piper-voices",
    voices: [{ id: "alba", label: "Alba (en-GB, female)" }],
  },
  {
    // The same reader as Alba, one quality tier up. Not the same weights: Alba is a
    // fine-tune of the Hi-Fi TTS base model (CC BY 4.0), this one was trained from scratch
    // on 24 hours of LibriVox by Bryce Beattie, and it is the same person speaking — Cori
    // Samuel. Which is why it is here: the two packs differ in the model and not in the
    // voice, so the difference you hear is `high` against `medium` and nothing else.
    //
    // The graph is twice the depth, 114,219,352 B against 63,221,984, and it costs what that
    // costs: five runs in the page put it at 0.33× to 0.45× realtime against Alba's 2.4–3.0×,
    // so 2.8 s of speech takes six to nine seconds to make. The figure is in `speed` and printed before the
    // download, because a reader should know it before spending 123 MB, not after. Same front
    // end, same espeak phones, same id arrangement — `tts/piper.js` is untouched by this
    // pack, which is the point of a separate engine: a new voice is an entry here.
    id: "piper-cori",
    controls: ["speed", "volume", "noise"],
    label: "Piper",
    // The high model at its own `length_scale` of 1.0 reads a shade robotic, so the pack
    // gives the graph a little more length per phoneme.
    scales: { lengthScale: 1.06 },
    version: "470b4dd6",
    base: `${REMOTE_BASE}piper-cori/470b4dd6/`,
    engine: "piper",
    files: [
      { path: "en_GB-cori-high.onnx", bytes: 114219352, sha256: "470b4dd634c98f8a4850d7626ffc3dfc90774628eeef6605a6dd8f88f30a5903" },
      { path: "en_GB-cori-high.onnx.json", bytes: 4963, sha256: "9e7fb5b5671612c22f3c81cbe46c1ae87b031a4632bcb509e499dad6f1e2adec" },
      {
        path: `${REMOTE_BASE}kitten-pico/1968e082/cmu_misaki_us.json?v=1968e082`,
        bytes: 3418388,
        sha256: "ae564e1a76df3501058a5ec99d135d016759c9475042fb6c3811374daee1ef04",
      },
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort.wasm.min.mjs",
        from: `${HOST}tts/ort/1.22.0/ort.wasm.min.mjs`,
        bytes: 48259,
        sha256: "6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265",
      },
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.wasm",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.wasm`,
        bytes: 11210254,
        sha256: "71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4",
      },
      {
        path: "/assets/js/online-epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.mjs",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.mjs`,
        bytes: 20856,
        sha256: "30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8",
      },
    ],
    bytes: 128922072,
    sampleRate: 22050,
    runtime: "onnxruntime-web 1.22.0, WebAssembly, CPU, one thread",
    speed: "0.4× realtime, measured on one thread",
    licence: {
      name: "Public domain voice data (LibriVox, reader Cori Samuel); Piper is MIT",
      url: "https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_GB/cori/high",
    },
    upstream: "https://huggingface.co/rhasspy/piper-voices",
    voices: [{ id: "cori", label: "Cori (en-GB, female, high)" }],
  },
];

/** The pack with this id, or null. */
export function packById(id) {
  return PACKS.find((pack) => pack.id === id) ?? null;
}

/** A pack's voice, or the pack's first voice when the id is unknown. */
export function voiceOf(pack, voiceId) {
  if (!pack) return null;
  return pack.voices.find((voice) => voice.id === voiceId) ?? pack.voices[0] ?? null;
}

