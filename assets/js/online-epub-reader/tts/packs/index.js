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
  {
    // §18b: the smallest voice here by two orders of magnitude. Nine hundred and ninety-one
    // kilobytes of int8 graph, 792 K parameters, eight voices at 896 B each — the whole pack
    // is smaller than Kitten's style table, and it is smaller than this registry file's own
    // commentary. What it is not is a sentence model: it is a duplex streamer (§`chotu`), so
    // `tts/chotu.js` feeds it eight phonemes at a time and concatenates the audio back.
    //
    // Its front end is the one this tree already has. Its vocab is Kokoro's 114 phonemes with
    // one symbol fewer (`$`), by the same ids, so `g2p-en.js` and Kitten's copy of the CMU
    // dictionary — named here by absolute URL, as every ONNX pack names it — feed it without a
    // line of new code. Two of the eight voices are British (`bf_emma`, `bm_lewis`) and the
    // dictionary is American: the accent is the model's, the vowels are the lexicon's, the
    // same sentence `piper-alba` carries.
    //
    // The alternative builds are on the model's own card and are one line away — int8_mm
    // (1,246,743 B, the fastest) and the fp32 reference (3,687,316 B). The one chosen is the
    // card's flagship, `int8_all`, because a pack this size changes nothing about the
    // download and everything about the wait: the runtime's 11,279,369 B and the dictionary's
    // 3,418,388 B are the pack, and every ONNX pack in this list already paid them.
    id: "chotu-v0-3",
    controls: ["speed", "volume"],
    label: "Chotu v0.3",
    version: "6683ac19",
    base: `${REMOTE_BASE}chotu-v0-3/6683ac19/`,
    engine: "chotu",
    files: [
      {
        path: "chotu_tts_v0_3_int8_all.onnx",
        bytes: 991390,
        sha256: "6683ac199bbf523ef74e01fb4ec79880e7cb7ec1f8dadcd0650b940988db8ac4",
      },
      { path: "vocab.json", bytes: 1144, sha256: "5a648d3e7d4e2a961671c5e01b1a183341fd73859d160ad5b4d6efb9e4624835" },
      // One file per voice, 224 float32 each, in the model's own order (`voices/index.json`).
      // The reader hands the graph the one the visitor chose; the other seven are on disk
      // because the store's contract is that a pack is a list of files with a size and a hash
      // each, and the picker's figure is the sum of them (§8.6).
      { path: "voices/af_heart.bin", bytes: 896, sha256: "6452ae6529f835d0331f427150f55c84f8e3f643959ae864bafb1134aeac33fb" },
      { path: "voices/af_bella.bin", bytes: 896, sha256: "d9345e7ccf291d86bfcebed7d1dd451123e6acb72c7a6129fe6462517624009a" },
      { path: "voices/af_nicole.bin", bytes: 896, sha256: "f9ffe877a441a8d59dc2f4064085c426384f659281c2a2db7bfc6d9170b8e4f9" },
      { path: "voices/am_adam.bin", bytes: 896, sha256: "f0c61ed8b50da5e1c90000ddf8b7919c3beca3c572cdfa0245617a7fa28d4183" },
      { path: "voices/am_fenrir.bin", bytes: 896, sha256: "f6716398b1b00b1e66c16b42eee0f04ba1eb721db8cd8c4f8e338266b654708d" },
      { path: "voices/am_michael.bin", bytes: 896, sha256: "c1a4ede452168785d34c320407cdc4ab71b7f958b8626a01e094dc90b07965b6" },
      { path: "voices/bf_emma.bin", bytes: 896, sha256: "c3b192c8b6682f9e0919d0f239f2d56e35eb3f5ad9070df96dd3e5e7da5b7780" },
      { path: "voices/bm_lewis.bin", bytes: 896, sha256: "4c0286be891b2c6841965e2fe2911f2d66820ae391225236085147cab1e4ea14" },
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
    bytes: 15697459,
    sampleRate: 24000,
    runtime: "onnxruntime-web 1.22.0, WebAssembly, CPU, one thread",
    // Measured in the page, one WASM thread, through the store and the worker: five runs of one
    // 4.25 s sentence came back in 478, 442, 416, 426 and 268 ms — 8.9× to 15.9× realtime, and
    // the spread is the machine rather than the model. The eight voices ranged 171 ms to 334 ms
    // on a warm session. The card's own figure (96× on a native CPU core) is not repeated: it is
    // not this runtime, and one thread in WebAssembly is not one native thread.
    speed: "9× to 16× realtime across sampled runs, one thread",
    licence: {
      name: "Apache-2.0",
      url: "https://huggingface.co/KingNish/Chotu-TTS-v0.3",
    },
    upstream: "https://huggingface.co/KingNish/Chotu-TTS-v0.3",
    // Names only, and Bella first: the first voice of a pack is the one its sample is made from
    // and the one a reader hears before choosing, so the order is a decision and not the export's.
    // Lewis (`bm_lewis`) is in `voices.bin` and left out here — a voice the picker does not offer
    // costs nothing, because the pack ships all eight records either way.
    voices: [
      { id: "af_bella", label: "Bella" },
      { id: "af_heart", label: "Heart" },
      { id: "af_nicole", label: "Nicole" },
      { id: "am_adam", label: "Adam" },
      { id: "am_fenrir", label: "Fenrir" },
      { id: "am_michael", label: "Michael" },
      { id: "bf_emma", label: "Emma" },
    ],
  },
  {
    // §18b: Kyutai's Pocket TTS, and the largest pack here — one hundred and eighty megabytes
    // for a model whose own name promises the opposite. The name is about the *model*: 100 M
    // parameters, six layers, a 1,024-wide transformer, built to run on a CPU at several times
    // realtime. It is a quarter of a gigabyte here because an export is not a model: four
    // graphs in a fixed chain (a text conditioner, an autoregressive transformer, a flow
    // network, a decoder), int8 where the export quantised and fp32 where it did not
    // (`text_conditioner` is 16,388,384 B either way), and `voices.bin` — eight voice states at
    // 6.55 MB each, because a voice here is a filled key/value cache and not a 224-float row.
    //
    // It is here for one reason the others cannot answer: it is the only pack whose text is not
    // phonemes. A subword tokenizer carries the pronunciation, so it reads a sentence this
    // tree's rules would mangle, and it reads digits as digits ("1776" is not "seventeen
    // seventy-six"). The cost is the wait: `tts/pocket.js` says what each number in the loop is.
    //
    // The voices are the eight the export publishes: alba, azelma, cosette, eponine, fantine,
    // javert, jean, marius. Kyutai's own catalogue is five languages and twenty English voices,
    // and it is gated on Hugging Face — `embeddings_v3/*.safetensors` answers 401 without an
    // accepted licence — so the twelve that are not in this file are a line to add here and an
    // upload when someone with the licence converts them. `mimi_encoder` is deliberately not in
    // this pack: it exists to turn a recording into a voice, and cloning is not a feature of
    // this page.
    id: "pocket-tts",
    controls: ["speed", "volume"],
    label: "Pocket TTS",
    version: "f9bd8106",
    base: `${REMOTE_BASE}pocket-tts/f9bd8106/`,
    engine: "pocket",
    files: [
      {
        path: "flow_lm_main_int8.onnx",
        bytes: 76341079,
        sha256: "f9bd8106b79a0192c1c43399ab938fb24900a95c1c599870d75a884e99000116",
      },
      {
        path: "flow_lm_flow_int8.onnx",
        bytes: 9962530,
        sha256: "3dd781ee5abee9e195320bf0106bebd6372a852b3b36352524ee78b40554635d",
      },
      {
        path: "mimi_decoder_int8.onnx",
        bytes: 22684077,
        sha256: "3630450a3297a101792a6ac66619ebc70ab916b265e6220c2afaef8b1673f925",
      },
      {
        path: "text_conditioner_int8.onnx",
        bytes: 16388384,
        sha256: "24c0642bff11a4e1435c004d0c2aa6c68e093fadfa35f0f0dba849ac67f25ac3",
      },
      // The tokenizer and the bundle are the two small files that decide everything: 4,000
      // subword pieces and the manifest that names the graphs' state. Neither is read by a
      // package; both are read here (`sentencepiece.js`, `pocket.js`).
      { path: "tokenizer.model", bytes: 59339, sha256: "d461765ae179566678c93091c5fa6f2984c31bbe990bf1aa62d92c64d91bc3f6" },
      { path: "bundle.json", bytes: 24381, sha256: "bab643150f437f37df080a710520ff39ed9ebd9a339f8ebdc739f7eddfc28b3f" },
      // Every voice in one file, as the export publishes it: 52,401,928 B, eight records.
      { path: "voices.bin", bytes: 52401928, sha256: "044364b05514d99f72c63830b0675951137c36f836e1e71bb2546e59b8c6d625" },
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
    bytes: 189141087,
    sampleRate: 24000,
    runtime: "onnxruntime-web 1.22.0, WebAssembly, CPU, one thread",
    // Measured in the page, one WASM thread, through the store and the worker: four sentences
    // came back in 6,008 / 5,057 / 5,788 / 934 ms for 3.04 / 2.88 / 3.68 / 0.85 s of speech —
    // 0.51×, 0.57×, 0.64× and 0.91× — and the same paragraph read twice more at 0.44× and
    // 0.62×. Below realtime, so the reader builds its cushion before it starts (twelve seconds of
    // it), and the picker prints the figure before the download because 180 MB and a wait is a
    // thing to know first.
    speed: "0.5× to 0.7× realtime across sampled runs, one thread",
    licence: {
      // Both halves matter: the model is CC BY 4.0, which asks for the attribution, and the
      // voices are drawn from corpora with their own terms — VCTK and Expresso among them.
      name: "CC BY 4.0 (model and voice data); the ONNX export is Apache-2.0",
      url: "https://huggingface.co/kyutai/pocket-tts",
    },
    upstream: "https://github.com/kyutai-labs/pocket-tts",
    // `gain` is measured, not chosen: five sentences per voice through `audio-check.mjs`, the
    // speech RMS of each taken from the samples themselves, and every voice brought to the
    // pack's own median of 0.086. It matters because the records are not at one level — `jean`
    // and `alba` make 0.134 and 0.137 where `javert` and `marius` make 0.051 and 0.045, so
    // switching voices was a thirteen-decibel step and a hand on the volume. Each gain is capped
    // at 0.95/peak as well, which is why `cosette`, `javert` and `marius` stop short of the
    // median: they were the quiet three and they are also the ones whose peaks would reach full
    // scale first. `eponine` and `jean`, whose peaks already touched 1.0 and were clamped, are
    // turned down for the same reason.
    voices: [
      { id: "eponine", label: "Eponine", gain: 0.79 },
      { id: "alba", label: "Alba", gain: 0.62 },
      { id: "azelma", label: "Azelma", gain: 1.04 },
      { id: "cosette", label: "Cosette", gain: 2.21 },
      { id: "fantine", label: "Fantine", gain: 0.96 },
      { id: "javert", label: "Javert", gain: 1.4 },
      { id: "jean", label: "Jean", gain: 0.64 },
      { id: "marius", label: "Marius", gain: 1.53 },
    ],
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

