//
// English text to phonemes for the Kitten TTS 2 vocab, in the browser.
//
// §18.3: the training front end is `tts_norm` → misaki's lexicon → CMUdict → a small
// BART for the words neither knows. This is that path without the BART and without
// misaki's tagger: the numbers and symbols are expanded here, the words are looked up
// in the CMU dictionary the pack carries (124,915 entries, converted to misaki's
// alphabet by its author), and whatever is left is spelled by rule. The deviation is
// known and is measured against the Python reference — heteronyms take the
// dictionary's default ("read" is the past tense) and a name nothing knows is
// guessed. Nothing here claims to match misaki word for word.
//
// The alphabet is misaki's, which is why `A I O W Y` are vowels: eɪ, aɪ, oʊ, aʊ, ɔɪ.

const DIGITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const TEENS = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
  "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES = ["", "thousand", "million", "billion", "trillion"];
const ORDINAL_ONES = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh",
  "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth",
  "sixteenth", "seventeenth", "eighteenth", "nineteenth"];
const ORDINAL_TENS = ["", "", "twentieth", "thirtieth", "fortieth", "fiftieth", "sixtieth",
  "seventieth", "eightieth", "ninetieth"];
const SYMBOL_WORDS = {
  "&": " and ", "+": " plus ", "=": " equals ", "@": " at ", "%": " percent ",
  "#": " number ", "§": " section ", "£": " pounds ", "€": " euros ", "$": " dollars ",
  "°": " degrees ", "×": " times ", "÷": " divided by ", "±": " plus or minus ",
  "½": " one half ", "¼": " one quarter ", "¾": " three quarters ",
};
const ABBREVIATIONS = {
  "mr.": "mister", "mrs.": "missus", "ms.": "miz", "dr.": "doctor", "st.": "saint",
  "prof.": "professor", "rev.": "reverend", "capt.": "captain", "col.": "colonel",
  "gen.": "general", "lt.": "lieutenant", "sgt.": "sergeant", "mt.": "mount",
  "ft.": "fort", "jr.": "junior", "sr.": "senior", "vs.": "versus", "etc.": "etcetera",
  "no.": "number", "vol.": "volume", "ch.": "chapter", "pp.": "pages", "p.": "page",
  "ed.": "edition", "e.g.": "for example", "i.e.": "that is", "a.m.": "a m", "p.m.": "p m",
};
const PUNCTUATION = new Set([";", ":", ",", ".", "!", "?", "—", "…", "\"", "(", ")", "“", "”"]);

/** 1, 2, … 999,999,999,999 as words. */
export function numberWords(value) {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n)) return "";
  if (n < 0) return `minus ${numberWords(-n)}`;
  if (n < 10) return DIGITS[n];
  if (n < 20) return TEENS[n - 10];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${DIGITS[n % 10]}` : "");
  if (n < 1000) {
    const rest = n % 100;
    return `${DIGITS[Math.floor(n / 100)]} hundred${rest ? ` ${numberWords(rest)}` : ""}`;
  }
  for (let scale = SCALES.length - 1; scale >= 1; scale -= 1) {
    const size = 1000 ** scale;
    if (n >= size) {
      const rest = n % size;
      return `${numberWords(Math.floor(n / size))} ${SCALES[scale]}${rest ? ` ${numberWords(rest)}` : ""}`;
    }
  }
  return DIGITS[n];
}

function ordinalWords(value) {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n) || n <= 0) return numberWords(value);
  if (n < 20) return ORDINAL_ONES[n] || numberWords(n);
  if (n < 100 && n % 10 === 0) return ORDINAL_TENS[n / 10] || numberWords(n);
  const last = n % 10;
  const head = numberWords(n - last);
  return last ? `${head} ${ORDINAL_ONES[last]}` : `${head}th`;
}

/** A year reads "nineteen eighty-four", not "one thousand nine hundred and eighty-four". */
function yearWords(text) {
  const n = Number(text);
  const digits = String(text).padStart(4, "0");
  if (digits.length !== 4) return numberWords(n);
  const high = Number(digits.slice(0, 2));
  const low = Number(digits.slice(2));
  if (low === 0) return `${numberWords(high)} hundred`;
  if (low < 10) return `${numberWords(high)} oh ${DIGITS[low]}`;
  return `${numberWords(high)} ${numberWords(low)}`;
}

function decimalWords(text) {
  const [whole, fraction] = String(text).split(".");
  const head = whole === "0" ? "zero" : numberWords(Number(whole));
  const tail = [...fraction].map((digit) => DIGITS[Number(digit)]).join(" ");
  return `${head} point ${tail}`;
}

/**
 * Text as the G2P sees it: symbols and numbers spoken, abbreviations spelled out.
 *
 * Deliberately small. `tts_norm` is 15 KB of Python covering currency, units, ranges
 * and dates; what a novel actually contains is years, chapter numbers, ordinals and
 * the odd "Mr.", and those are what this covers. Anything it does not understand is
 * left as characters, and characters the vocab does not have are dropped later — the
 * same treatment misaki gives an unsayable token, minus the report.
 */
export function normalise(text) {
  let out = String(text ?? "");
  for (const [symbol, words] of Object.entries(SYMBOL_WORDS)) out = out.split(symbol).join(words);
  out = out.replace(/\b([A-Za-z]{1,6})\./g, (match, word) => {
    const spoken = ABBREVIATIONS[`${word.toLowerCase()}.`];
    return spoken ? `${spoken} ` : match;
  });
  // 3:30, 12:05 — a clock time, not a ratio.
  out = out.replace(/\b(\d{1,2}):(\d{2})\b/g, (match, hour, minute) => {
    const h = Number(hour) % 24;
    const spokenHour = h === 0 ? "twelve" : numberWords(h > 12 ? h - 12 : h);
    return `${spokenHour} ${Number(minute) === 0 ? "o clock" : Number(minute) < 10 ? `oh ${numberWords(Number(minute))}` : numberWords(Number(minute))}`;
  });
  // Ordinals first: "3rd" is not "3" followed by letters.
  out = out.replace(/\b(\d+)(st|nd|rd|th)\b/gi, (match, digits) => ordinalWords(Number(digits)));
  // Grouped numbers first, decimals included: "1,000.50" is one number, and reading the
  // separator as a full stop turned it into "one, zero point five zero".
  out = out.replace(/\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/g, (match) => {
    const plain = match.replace(/,/g, "");
    return plain.includes(".") ? decimalWords(plain) : numberWords(Number(plain));
  });
  out = out.replace(/\b(\d+)\.(\d+)\b/g, (match, whole, fraction) => decimalWords(`${whole}.${fraction}`));
  // A decade: "the 1990s" is the nineteen nineties, and without this the word boundary
  // skipped it and the reader said the letter "s" instead.
  out = out.replace(/\b(1[1-9]\d\d|20[0-2]\d)s\b/g, (match) => yearWords(match.slice(0, 4)).replace(/y$/, "ies").replace(/nine$/, "nies").replace(/one$/, "ones") + "");
  // A year reads "nineteen eighty-four": 1100–1999 and 2010–2099. 2000 is "two thousand",
  // not "twenty hundred", and 2001–2009 are "two thousand and one" onwards.
  out = out.replace(/\b(\d{4})\b/g, (match) => {
    const value = Number(match);
    if ((value >= 1100 && value <= 1999) || (value >= 2010 && value <= 2099)) return yearWords(match);
    return numberWords(value);
  });
  // Longer than a trillion, so it is a string of digits rather than a quantity: a phone
  // number, an identifier, a chapter reference.
  out = out.replace(/\b\d{13,}\b/g, (match) => [...match].map((digit) => DIGITS[Number(digit)]).join(" "));
  out = out.replace(/\b\d+\b/g, (match) => numberWords(Number(match)));
  return out;
}

// ---------------------------------------------------------------------------------
// The rule set, for the words the dictionary does not have.
// ---------------------------------------------------------------------------------

const VOWEL_LONG = { a: "A", e: "i", i: "I", o: "O", u: "u" };
const VOWEL_SHORT = { a: "æ", e: "ɛ", i: "ɪ", o: "ɒ", u: "ʌ" };

/** Digraphs that are the same whatever follows them. */
const DIGRAPHS = [
  ["tch", "ʧ"], ["dge", "ʤ"], ["igh", "I"], ["ough", "ɔ"], ["augh", "ɔ"],
  ["tion", "ʃən"], ["sion", "ʒən"], ["cious", "ʃəs"], ["tious", "ʃəs"], ["ture", "ʧəɹ"],
  ["ch", "ʧ"], ["sh", "ʃ"], ["th", "θ"], ["ph", "f"], ["wh", "w"], ["ck", "k"],
  ["ng", "ŋ"], ["qu", "kw"], ["gh", ""], ["kn", "n"], ["wr", "ɹ"], ["mb", "m"],
  ["ee", "i"], ["ea", "i"], ["ai", "A"], ["ay", "A"], ["oa", "O"], ["oe", "O"],
  ["oo", "u"], ["ou", "W"], ["ow", "W"], ["oi", "Y"], ["oy", "Y"], ["au", "ɔ"],
  ["aw", "ɔ"], ["ei", "A"], ["ie", "i"], ["ue", "u"], ["ew", "u"], ["ui", "u"],
];

function spell(word) {
  const text = word.toLowerCase();
  let out = "";
  let i = 0;
  const vowelAt = (index) => "aeiouy".includes(text[index] ?? "");
  while (i < text.length) {
    // A digraph, longest first, and never one that starts inside a consonant cluster
    // the word needed ("mb" only counts at the end).
    let matched = false;
    for (const [pattern, phonemes] of DIGRAPHS) {
      if (!text.startsWith(pattern, i)) continue;
      if (pattern === "mb" && i + 2 !== text.length) continue;
      if ((pattern === "kn" || pattern === "wr") && i !== 0) continue;
      if (pattern === "gh" && i === 0) continue;
      out += phonemes;
      i += pattern.length;
      matched = true;
      break;
    }
    if (matched) continue;

    const letter = text[i];
    const next = text[i + 1] ?? "";
    const end = i + 1 === text.length;

    // A silent final "e" lengthens the vowel before it: "made", "time", "note", "cute".
    if (letter === "e" && end && i > 0 && !vowelAt(i - 1)) {
      const previous = text[i - 2] ?? "";
      if ("aiou".includes(previous) && !vowelAt(i - 3)) {
        out = out.slice(0, -1) + VOWEL_LONG[previous];
        i += 1;
        continue;
      }
      if (previous === "e" && i >= 2) {
        i += 1;
        continue;
      }
    }

    if (letter === "c" && "eiy".includes(next)) { out += "s"; i += 1; continue; }
    if (letter === "c") { out += "k"; i += 1; continue; }
    if (letter === "g" && "eiy".includes(next)) { out += "ʤ"; i += 1; continue; }
    if (letter === "g") { out += "ɡ"; i += 1; continue; }
    if (letter === "x") { out += "ks"; i += 1; continue; }
    if (letter === "s" && vowelAt(i - 1) && vowelAt(i + 1)) { out += "z"; i += 1; continue; }
    if (letter === "y" && i === 0) { out += "j"; i += 1; continue; }
    if (letter === "y" && end) { out += "i"; i += 1; continue; }
    if (letter === "h" && vowelAt(i - 1) && !vowelAt(next)) { i += 1; continue; }

    if (vowelAt(i)) {
      // An open syllable at the end of a word or before one consonant and a vowel is
      // long: "go", "table", "music". Otherwise short.
      const open = end || (vowelAt(i + 2) && !vowelAt(next)) || (end && !vowelAt(next));
      out += open ? (VOWEL_LONG[letter] ?? (letter === "y" ? "I" : letter)) : (VOWEL_SHORT[letter] ?? (letter === "y" ? "ɪ" : letter));
      i += 1;
      continue;
    }

    if (letter === letter && /[bdfhklmnprstvwz]/.test(letter)) { out += letter; i += 1; continue; }
    if (letter === "j") { out += "ʤ"; i += 1; continue; }
    if (letter === "q") { out += "k"; i += 1; continue; }
    if (letter === "'" || letter === "-") { i += 1; continue; }
    // Anything else — a digit that survived normalisation, an accent, a script this
    // set has no rule for — contributes nothing rather than a wrong sound.
    i += 1;
  }
  return out;
}

/** One stress mark on the first vowel group, which is where an English word carries it. */
function stress(phonemes) {
  if (!phonemes || phonemes.includes("ˈ")) return phonemes;
  for (let i = 0; i < phonemes.length; i += 1) {
    if (!"aeiouæɑɒɐɛɜɪʊʌəɚɜAOI WY".includes(phonemes[i])) continue;
    // Skip a leading consonant cluster's "j"/"w", which are consonants here.
    return `${phonemes.slice(0, i)}ˈ${phonemes.slice(i)}`;
  }
  return phonemes;
}

function spellWord(word, dictionary) {
  const lower = word.toLowerCase();
  const known = dictionary[lower];
  if (known) return known;
  if (lower.endsWith("'s") && dictionary[lower.slice(0, -2)]) {
    const stem = dictionary[lower.slice(0, -2)];
    const last = stem.slice(-1);
    return stem + ("ptkfθ".includes(last) ? "s" : "szʃʒʧʤ".includes(last) ? "ᵻz" : "z");
  }
  if (lower.endsWith("s'") && dictionary[lower.slice(0, -1)]) return dictionary[lower.slice(0, -1)];
  if (lower.includes("-")) {
    const parts = lower.split("-").filter(Boolean);
    if (parts.length > 1) return parts.map((part) => spellWord(part, dictionary)).join(" ");
  }
  return stress(spell(lower));
}

/**
 * A phonemizer bound to one pack's vocabulary and dictionary.
 *
 * `vocab` is the pack's `vocab.json` (phoneme → token id), `dictionary` its
 * `cmu_misaki_us.json`. Both are read once, from bytes the store already checked.
 */
export function createPhonemizer({ vocab, dictionary, lexicon }) {
  const known = new Set(Object.keys(vocab));
  // A pack may carry misaki's English lexicon as a third table. Both it and the CMU
  // dictionary are consulted with misaki's own fold applied (`ɾ`→`T`, `ʔ`→`t`), which is
  // the substitution its own front end makes before the model sees a phoneme string, so a
  // word here and a word there are transcribed the same way.
  /** A lexicon entry is a string, or a reading per part of speech. This page has no tagger. */
  const readingOf = (value) => {
    if (typeof value === "string") return value;
    if (value && typeof value === "object") {
      return String(value.DEFAULT ?? value[Object.keys(value)[0]] ?? "");
    }
    return "";
  };
  const folded = lexicon
    ? Object.fromEntries(
        Object.entries(lexicon)
          .map(([word, value]) => [word, readingOf(value)])
          .filter(([, phonemes]) => phonemes)
          .map(([word, phonemes]) => [word, phonemes.replace(/ɾ/g, "T").replace(/ʔ/g, "t")]),
      )
    : null;
  const table = folded ? { ...dictionary, ...folded } : dictionary;

  /**
   * One word, as this file would say it: the dictionary if it has it, the rules if not.
   *
   * Exported because §18.4's gate is a percentage against misaki's own lexicon, and that
   * measurement happens word by word in `tools/g2p-report.mjs` rather than by ear.
   */
  function phonemizeWord(word) {
    return spellWord(String(word), table);
  }

  /**
   * The vowels and diphthongs, exactly as misaki counts them.
   *
   * `stressWeight` is misaki's own ordering key: a diphthong weighs two, anything else one.
   * It is what decides which half of a clause keeps its primary stress.
   */
  const VOWELS = new Set([..."AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻ"]);
  const DIPHTHONGS = new Set([..."AIOQWYʤʧ"]);

  function stressWeight(phonemes) {
    let weight = 0;
    for (const character of phonemes) weight += DIPHTHONGS.has(character) ? 2 : 1;
    return weight;
  }

  /** misaki's `apply_stress(ps, -0.5)`: a primary stress becomes a secondary one. */
  function demote(phonemes) {
    return phonemes.replace(/ˌ/g, "").replace(/ˈ/g, "ˌ");
  }

  /**
   * Take the primary stress off the weaker half of a clause.
   *
   * This is misaki's `cap_stresses` pass, and its absence was audible: with every word
   * carrying `ˈ`, a sentence has no stressed-versus-unstressed contrast at all, and a model
   * renders it as a list of words rather than a phrase — the fourth listening report's
   * complaint, on three packs at once. The rule, from `misaki/en.py`: if more than half a
   * clause's words carry a primary stress, sort them by (primary last, lightest first) and
   * demote the first half.
   *
   * Two deviations, both because the tagger is not here. Words are counted by having a
   * vowel, so punctuation neither raises the threshold nor is ever demoted; and misaki's
   * special case for a two-word clause that opens with a single letter (`I`) is applied by
   * word text, which is all it needs.
   */
  function capStresses(parts, texts) {
    const words = [];
    for (let index = 0; index < parts.length; index += 1) {
      if ([...parts[index]].some((character) => VOWELS.has(character))) words.push(index);
    }
    if (words.length < 2) return;
    if (words.length === 2 && texts[words[0]] === [...texts[words[0]]][0] && texts[words[0]].length === 1) {
      // "I said": the pronoun keeps its stress and the second word gives way, as misaki does.
      parts[words[1]] = demote(parts[words[1]]);
      return;
    }
    let primaries = 0;
    for (const index of words) if (parts[index].includes("ˈ")) primaries += 1;
    if (primaries <= (words.length + 1) >> 1) return;
    const rows = words.map((index) => ({
      index,
      primary: parts[index].includes("ˈ") ? 1 : 0,
      weight: stressWeight(parts[index]),
    }));
    rows.sort((a, b) => a.primary - b.primary || a.weight - b.weight || a.index - b.index);
    for (const row of rows.slice(0, words.length >> 1)) parts[row.index] = demote(parts[row.index]);
  }

  /**
   * The weak forms misaki's `get_special_case` gives five words, which the lexicon alone
   * cannot: it holds one reading per word, and `to` there is the citation `tˈu`.
   *
   * That is why "to" arrived emphasised in Kokoro — every `to` in every sentence was the
   * stressed form. The context is the sound that follows: `tʊ` before a vowel, `tə`
   * otherwise, and `ði`/`ðə` for `the` on the same test. Where there is no next word, the
   * lexicon's own reading stands.
   */
  /**
   * The weak forms of the words English reduces, and the lexicon does not.
   *
   * `cmu_misaki_us.json` holds one reading per headword and it is the citation one: measured
   * over thirty function words, **twenty-five carried a primary stress** — `of` was `ˈʌv`,
   * `for` `fˈɔɹ`, `with` `wˈɪð`, `from` `fɹˈʌm`, `as` `ˈæz`. A sentence read that way is a list
   * of words, which is what the last listening report heard — "like its word in isolation,
   * instead of sentences" — and it is heard most plainly where a voice was trained on careful
   * read speech; an audiobook corpus hides the same phonemes better. The front end is one file
   * for every ONNX pack, so this is the front end's share of the defect and it helps all of
   * them.
   *
   * Only words whose grammar is fixed are here: a preposition, a conjunction, a copula, a
   * pronoun. `that`, `have`, `had`, `can` and `her` are not, because they are as often stressed
   * as not, and this page has no tagger (§18.4) — the same limit `NOUN_READINGS` accepts below.
   */
  const WEAK_READINGS = {
    of: "əv",
    for: "fə",
    from: "fɹəm",
    with: "wɪð",
    as: "əz",
    at: "ət",
    but: "bət",
    or: "ɔɹ",
    than: "ðən",
    was: "wəz",
    is: "ɪz",
    be: "bi",
    are: "ə",
    and: "ənd",
    his: "hɪz",
    it: "ɪt",
    this: "ðɪs",
    them: "ðəm",
    us: "əs",
    some: "səm",
    such: "sətʃ",
    on: "ɑn",
    been: "bɪn",
    you: "ju",
  };

  function weakForm(parts, texts) {
    const nextIsVowel = (index) => {
      for (let at = index + 1; at < parts.length; at += 1) {
        const piece = parts[at];
        if (![...piece].some((character) => VOWELS.has(character))) continue;
        for (const character of piece) {
          if (character === "ˈ" || character === "ˌ") continue;
          return VOWELS.has(character);
        }
      }
      return null;
    };
    for (let index = 0; index < parts.length; index += 1) {
      const text = texts[index];
      if (!text) continue;
      const vowel = nextIsVowel(index);
      if (/^[aA]$/.test(text)) parts[index] = "ɐ";
      else if (/^an$/i.test(text)) parts[index] = "ɐn";
      else if (/^the$/i.test(text)) parts[index] = vowel === true ? "ði" : "ðə";
      else if (/^to$/i.test(text)) parts[index] = vowel === null ? table.to ?? "tˈu" : vowel ? "tʊ" : "tə";
      else if (text === "I") parts[index] = "ˌI";
      else {
        const weak = WEAK_READINGS[text.toLowerCase()];
        if (weak) parts[index] = weak;
      }
    }
  }

  /**
   * The words whose grammar the dictionary cannot see.
   *
   * misaki's table holds one reading per headword, and for `wind` it holds the verb's —
   * `wˈInd`, /waɪnd/ — so "the morning wind" was read aloud as "to wind" by every pack that
   * consults this file: Kitten, Kokoro and the two Pipers. tiny-voca's own front end has a
   * homograph model and says /wɪnd/; this one has no tagger, and does not need one for a
   * word whose grammar is in the next word or two. Each entry below is the noun's reading,
   * the word after it that makes it a verb ("wind up the clock") and the word before it that
   * does the same ("to wind", "can wind"). Anything else is the noun, which is what prose
   * means by the word almost every time.
   */
  const NOUN_READINGS = {
    wind: {
      noun: "wˈɪnd",
      after: ["up", "down", "through", "around", "round", "back", "past", "across"],
      before: ["to", "will", "would", "can", "could", "may", "might", "must", "shall", "should"],
    },
  };

  function nounReadings(parts, texts) {
    // The nearest word on either side: punctuation has no text of its own, so it is looked
    // through rather than counted as context.
    const beside = (index, step) => {
      for (let at = index + step; at >= 0 && at < parts.length; at += step) {
        if (texts[at]) return texts[at].toLowerCase();
      }
      return "";
    };
    for (let index = 0; index < parts.length; index += 1) {
      const entry = texts[index] ? NOUN_READINGS[texts[index].toLowerCase()] : null;
      if (!entry) continue;
      if (entry.after.includes(beside(index, 1)) || entry.before.includes(beside(index, -1))) continue;
      parts[index] = entry.noun;
    }
  }

  /** The phoneme string, with only the symbols this model has a row for. */
  function phonemize(text) {
    const spoken = normalise(text);
    const parts = [];
    // The word each part came from, for the two rules above that need it; punctuation has
    // no entry because it is not a word.
    const texts = [];
    for (const token of spoken.split(/\s+/)) {
      if (!token) continue;
      let word = "";
      const flush = () => {
        if (!word) return;
        parts.push(spellWord(word, table));
        texts[parts.length - 1] = word;
        word = "";
      };
      for (const character of token) {
        if (/[A-Za-z'’]/.test(character)) {
          word += character === "’" ? "'" : character;
          continue;
        }
        flush();
        // A punctuation mark is a token of its own, as misaki emits it, so the model
        // gets the pause it was trained on.
        if (PUNCTUATION.has(character)) parts.push(character);
      }
      flush();
    }
    weakForm(parts, texts);
    nounReadings(parts, texts);
    capStresses(parts, texts);
    const joined = parts.join(" ").replace(/\s+/g, " ").trim();
    // Drop what the model cannot say rather than passing an id it does not have.
    return [...joined].filter((character) => character === " " || known.has(character)).join("");
  }

  /** Phonemes to the model's token ids, as the reference's `_tokens`. */
  function toIds(phonemes) {
    const ids = [];
    for (const character of phonemes) {
      // The space is a phoneme the model was trained with (`" " -> 16` in every Kitten
      // vocab), not a separator to tidy away: dropping it ran the words together and made
      // the token count — and so the style row — shorter than the reference's.
      if (known.has(character)) ids.push(vocab[character]);
      else if (character === "(" || character === ")") ids.push(vocab[","]);
    }
    return ids;
  }

  return { phonemize, phonemizeWord, toIds, vocab };
}
