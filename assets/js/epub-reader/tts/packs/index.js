import { runtimeFiles } from "./neutts-runtime.js";

export const LOCAL_BASE = "/assets/data/epub-reader/";

export const SPEECH_CONTROLS = ["speed", "volume"];

const REMOTE_BASE = "https://models.alexanderkyriakou.eu/tts/packs/";
export const HOST = "https://models.alexanderkyriakou.eu/";

const miniFiles = [
  {
    path: "neutts-backbone-q8_0.gguf",
    bytes: 54083840,
    sha256: "03385d49ed39ff33cb560cb996b4d687c2bd504d9f9cc4bc1e829ee6deb7c119",
  },
  {
    path: "neutts-decoder-q8_0.gguf",
    bytes: 24452704,
    sha256: "3d08dd4dc9ba827b15aa14dc6e3f84bf5fee78d72f4e70ceb204090025bdc72d",
  },
  ...runtimeFiles,
];

const miniVersion = miniFiles[0].sha256.slice(0, 8);

export const PACKS = [
  {
    id: "tiny-voca",

    controls: ["speed", "volume"],
    label: "tiny-voca",

    version: "8436ad1c",

    base: `${HOST}tts/`,

    files: [
      {
        path: "tiny-voca-js.gguf",
        bytes: 7988384,
        sha256: "8436ad1c9b57c3533c925588a1b3563f906079a89c081ac0bec9f31ad6e28653",
      },
    ],

    bytes: 7988384,
    sampleRate: 24000,

    runtime: "plain JavaScript, vendored",
    licence: {
      name: "Apache-2.0",
      url: "/assets/js/epub-reader/tts/LICENSE",
    },
    upstream: "https://github.com/n4ze3m/tiny-voca",

    voices: [
      { id: "M2", label: "Male" },
      { id: "F2", label: "Female" },
    ],

    speed: "2.3× to 3.5× realtime across sampled runs",
  },
  {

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

      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort.wasm.min.mjs",
        from: `${HOST}tts/ort/1.22.0/ort.wasm.min.mjs`,
        bytes: 48259,
        sha256: "6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.wasm",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.wasm`,
        bytes: 11210254,
        sha256: "71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.mjs",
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

      {
        path: `${REMOTE_BASE}kitten-pico/1968e082/cmu_misaki_us.json?v=1968e082`,
        bytes: 3418388,
        sha256: "ae564e1a76df3501058a5ec99d135d016759c9475042fb6c3811374daee1ef04",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort.wasm.min.mjs",
        from: `${HOST}tts/ort/1.22.0/ort.wasm.min.mjs`,
        bytes: 48259,
        sha256: "6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.wasm",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.wasm`,
        bytes: 11210254,
        sha256: "71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.mjs",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.mjs`,
        bytes: 20856,
        sha256: "30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8",
      },
    ],
    bytes: 25620053,
    sampleRate: 24000,
    styleWidth: 256,
    runtime: "onnxruntime-web 1.22.0, WebAssembly, CPU, one thread",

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

      {
        path: `${REMOTE_BASE}kitten-pico/1968e082/cmu_misaki_us.json?v=1968e082`,
        bytes: 3418388,
        sha256: "ae564e1a76df3501058a5ec99d135d016759c9475042fb6c3811374daee1ef04",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort.wasm.min.mjs",
        from: `${HOST}tts/ort/1.22.0/ort.wasm.min.mjs`,
        bytes: 48259,
        sha256: "6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.wasm",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.wasm`,
        bytes: 11210254,
        sha256: "71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.mjs",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.mjs`,
        bytes: 20856,
        sha256: "30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8",
      },
    ],
    bytes: 109148988,
    sampleRate: 24000,
    styleWidth: 256,
    runtime: "onnxruntime-web 1.22.0, WebAssembly, CPU, one thread",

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
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort.wasm.min.mjs",
        from: `${HOST}tts/ort/1.22.0/ort.wasm.min.mjs`,
        bytes: 48259,
        sha256: "6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.wasm",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.wasm`,
        bytes: 11210254,
        sha256: "71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.mjs",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.mjs`,
        bytes: 20856,
        sha256: "30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8",
      },
    ],
    bytes: 77926036,
    sampleRate: 22050,
    runtime: "onnxruntime-web 1.22.0, WebAssembly, CPU, one thread",
    speed: "2.5× realtime, measured on one thread",

    licence: {
      name: "CC BY 4.0 voice data (Hi-Fi TTS, reader Cori Samuel); Piper is MIT",
      url: "https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_GB/alba/medium",
    },
    upstream: "https://huggingface.co/rhasspy/piper-voices",
    voices: [{ id: "alba", label: "Alba (en-GB, female)" }],
  },
  {

    id: "piper-cori",
    controls: ["speed", "volume", "noise"],
    label: "Piper",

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
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort.wasm.min.mjs",
        from: `${HOST}tts/ort/1.22.0/ort.wasm.min.mjs`,
        bytes: 48259,
        sha256: "6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.wasm",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.wasm`,
        bytes: 11210254,
        sha256: "71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.mjs",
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
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort.wasm.min.mjs",
        from: `${HOST}tts/ort/1.22.0/ort.wasm.min.mjs`,
        bytes: 48259,
        sha256: "6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.wasm",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.wasm`,
        bytes: 11210254,
        sha256: "71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.mjs",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.mjs`,
        bytes: 20856,
        sha256: "30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8",
      },
    ],
    bytes: 15697459,
    sampleRate: 24000,
    runtime: "onnxruntime-web 1.22.0, WebAssembly, CPU, one thread",

    speed: "9× to 16× realtime across sampled runs, one thread",
    licence: {
      name: "Apache-2.0",
      url: "https://huggingface.co/KingNish/Chotu-TTS-v0.3",
    },
    upstream: "https://huggingface.co/KingNish/Chotu-TTS-v0.3",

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

      { path: "tokenizer.model", bytes: 59339, sha256: "d461765ae179566678c93091c5fa6f2984c31bbe990bf1aa62d92c64d91bc3f6" },
      { path: "bundle.json", bytes: 24381, sha256: "bab643150f437f37df080a710520ff39ed9ebd9a339f8ebdc739f7eddfc28b3f" },

      { path: "voices.bin", bytes: 52401928, sha256: "044364b05514d99f72c63830b0675951137c36f836e1e71bb2546e59b8c6d625" },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort.wasm.min.mjs",
        from: `${HOST}tts/ort/1.22.0/ort.wasm.min.mjs`,
        bytes: 48259,
        sha256: "6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.wasm",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.wasm`,
        bytes: 11210254,
        sha256: "71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.mjs",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.mjs`,
        bytes: 20856,
        sha256: "30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8",
      },
    ],
    bytes: 189141087,
    sampleRate: 24000,
    runtime: "onnxruntime-web 1.22.0, WebAssembly, CPU, one thread",

    speed: "0.5× to 0.7× realtime across sampled runs, one thread",
    licence: {

      name: "CC BY 4.0 (model and voice data); the ONNX export is Apache-2.0",
      url: "https://huggingface.co/kyutai/pocket-tts",
    },
    upstream: "https://github.com/kyutai-labs/pocket-tts",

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
  {

    id: "mesm",
    controls: ["speed", "volume"],
    label: "mesm",
    version: "542e0439",
    base: `${REMOTE_BASE}mesm/542e0439/`,
    engine: "mesm",
    files: [
      { path: "heart-v2f.onnx", bytes: 3424978, sha256: "542e0439dbbeee7041c8139c0cf7ce31f01f9fb52d81cf7661cee285abd6b27e" },
      { path: "wren.onnx", bytes: 5340533, sha256: "3b9485e8d546b437ede4c1b31d04879d0378e2167585647775e146ebf0522e93" },
      { path: "everly.onnx", bytes: 5340541, sha256: "5f3240766efd56333f4be0c3a52bddc8e9c3438d37707abf96ed5c8e770875ca" },
      { path: "hadley.onnx", bytes: 5340541, sha256: "045069a58980ad74e141f6f61eb2a0611841dbba5a45a1fa7aac8eed17a4b2dc" },
      { path: "bryony.onnx", bytes: 5340541, sha256: "80c0f9e939e64220806622bf9c86d35330fde1dd72bbdb8e535094d94f57d1ab" },
      { path: "maeve.onnx", bytes: 5340540, sha256: "c690e522715d142f37f99bec07e1dbe8b7a2f2197b15a55514ee66910f2eeeb1" },
      { path: "miles.onnx", bytes: 5340540, sha256: "ef9d59b43885b8806b100773fae52c086abc2d5afb59c4fcf3e93644856f22b6" },
      { path: "trevor.onnx", bytes: 5340541, sha256: "ff8f8fba5fc1f2436e37d54c3cc7fe40499d35c5e3373dfe55e25168573cba1f" },
      { path: "edwin.onnx", bytes: 6503216, sha256: "4a6953592d78f0b23dda16c96a7f343d919bfc6cf84baa1cccf661b9bf25e234" },
      { path: "hugh.onnx", bytes: 5340539, sha256: "36db3b18dcdfe1e5bf7e0bd4828a0d2e7cd80556e2b8cdd03ca3026434457232" },
      { path: "vocab.json", bytes: 1195, sha256: "d60022be611218cdd0142a15a496f671be6859ab3179f197c82a698ecaf9142f" },

      {
        path: `${REMOTE_BASE}kitten-pico/1968e082/cmu_misaki_us.json?v=1968e082`,
        bytes: 3418388,
        sha256: "ae564e1a76df3501058a5ec99d135d016759c9475042fb6c3811374daee1ef04",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort.wasm.min.mjs",
        from: `${HOST}tts/ort/1.22.0/ort.wasm.min.mjs`,
        bytes: 48259,
        sha256: "6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.wasm",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.wasm`,
        bytes: 11210254,
        sha256: "71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4",
      },
      {
        path: "/assets/js/epub-reader/tts/ort/1.22.0/ort-wasm-simd-threaded.mjs",
        from: `${HOST}tts/ort/1.22.0/ort-wasm-simd-threaded.mjs`,
        bytes: 20856,
        sha256: "30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8",
      },
    ],
    bytes: 67351462,
    sampleRate: 24000,
    runtime: "onnxruntime-web 1.22.0, WebAssembly, CPU, one thread",

    speed: "16× to 32× realtime across sampled runs, one thread",
    licence: {
      name: "Apache-2.0",
      url: "https://huggingface.co/mesmertech/mesm-tts",
    },
    upstream: "https://huggingface.co/mesmertech/mesm-tts",
    voices: [
      { id: "heart", label: "Heart", gain: 1.318 },
      { id: "wren", label: "Wren", gain: 1.175 },
      { id: "everly", label: "Everly", gain: 1.216 },
      { id: "hadley", label: "Hadley", gain: 1.288 },
      { id: "bryony", label: "Bryony", gain: 1.012 },
      { id: "maeve", label: "Maeve", gain: 1.175 },
      { id: "miles", label: "Miles", gain: 1.38 },
      { id: "trevor", label: "Trevor", gain: 1.148 },
      { id: "edwin", label: "Edwin", gain: 0.813 },
      { id: "hugh", label: "Hugh", gain: 0.813 },
    ],
  },
  {
    id: "neutts-mini-1",
    engine: "neutts",
    label: "NeuTTS Mini 1",
    sentenceAtATime: true,
    controls: [],
    version: miniVersion,
    base: `${REMOTE_BASE}neutts-mini-1/${miniVersion}/`,
    files: miniFiles,
    bytes: miniFiles.reduce((sum, file) => sum + file.bytes, 0),
    sampleRate: 24000,
    runtime: "WebAssembly SIMD, up to four CPU threads",
    licence: { name: "NeuTTS Open License 1.1", url: "https://github.com/neuphonic/neutts/blob/main/LICENSE" },
    upstream: "https://huggingface.co/neuphonic/neutts-mini-1",
    voices: [
      { id: "amelia", label: "Amelia", seed: 83 },
      { id: "oscar", label: "Oscar", seed: 17 },
    ],
  },
];

export function packById(id) {
  return PACKS.find((pack) => pack.id === id) ?? null;
}

export function voiceOf(pack, voiceId) {
  if (!pack) return null;
  return pack.voices.find((voice) => voice.id === voiceId) ?? pack.voices[0] ?? null;
}
