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
  "ed.": "edition", "e.g.": "for example", "i.e.": "that is", "a.m.": "ay em", "p.m.": "pee em",
};
const PUNCTUATION = new Set([";", ":", ",", ".", "!", "?", "—", "…", "\"", "(", ")", "“", "”"]);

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

  const tail = n % (n < 100 ? 10 : 100);
  if (!tail) return numberWords(n) + "th";
  return numberWords(n - tail) + " " + ordinalWords(tail);
}

const MONEY = {
  "$": ["dollar", "dollars", "cent", "cents"],
  "£": ["pound", "pounds", "penny", "pence"],
  "€": ["euro", "euros", "cent", "cents"],
};

function priceWords(match, symbol, whole, fraction = "") {
  const amount = Number(whole.replaceAll(",", ""));
  if (!Number.isSafeInteger(amount)) return match;
  const change = Number(fraction.padEnd(2, "0"));
  const units = MONEY[symbol];
  const parts = [];
  if (amount || !change) parts.push(numberWords(amount) + " " + units[amount === 1 ? 0 : 1]);
  if (change) parts.push(numberWords(change) + " " + units[change === 1 ? 2 : 3]);
  return " " + parts.join(" and ") + " ";
}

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

export function normalise(text) {
  let out = String(text ?? "");
  out = out.replace(/([$£€])[ \t]*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?![\w]|[.,]\d)/g, priceWords);

  out = out.replace(/\b(?:[ap]\.m|e\.g|i\.e)\./gi, word => ABBREVIATIONS[word.toLowerCase()] + " ");
  for (const [symbol, words] of Object.entries(SYMBOL_WORDS)) out = out.split(symbol).join(words);
  out = out.replace(/\b([A-Za-z]{1,6})\./g, (match, word) => {
    const spoken = ABBREVIATIONS[`${word.toLowerCase()}.`];
    return spoken ? `${spoken} ` : match;
  });

  out = out.replace(/\b(\d{1,2}):(\d{2})\b/g, (match, hour, minute) => {
    const h = Number(hour) % 24;
    const spokenHour = h === 0 ? "twelve" : numberWords(h > 12 ? h - 12 : h);
    return `${spokenHour} ${Number(minute) === 0 ? "o clock" : Number(minute) < 10 ? `oh ${numberWords(Number(minute))}` : numberWords(Number(minute))}`;
  });

  out = out.replace(/\b(\d+)(st|nd|rd|th)\b/gi, (match, digits) => ordinalWords(Number(digits)));

  out = out.replace(/\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/g, (match) => {
    const plain = match.replace(/,/g, "");
    return plain.includes(".") ? decimalWords(plain) : numberWords(Number(plain));
  });
  out = out.replace(/\b(\d+)\.(\d+)\b/g, (match, whole, fraction) => decimalWords(`${whole}.${fraction}`));

  out = out.replace(/\b(1[1-9]\d\d|20[0-2]\d)s\b/g, (match) => yearWords(match.slice(0, 4)).replace(/y$/, "ies").replace(/nine$/, "nies").replace(/one$/, "ones") + "");

  out = out.replace(/\b(\d{4})\b/g, (match) => {
    const value = Number(match);
    if ((value >= 1100 && value <= 1999) || (value >= 2010 && value <= 2099)) return yearWords(match);
    return numberWords(value);
  });

  out = out.replace(/\b\d{13,}\b/g, (match) => [...match].map((digit) => DIGITS[Number(digit)]).join(" "));
  out = out.replace(/\b\d+\b/g, (match) => numberWords(Number(match)));
  return out;
}

const VOWEL_LONG = { a: "A", e: "i", i: "I", o: "O", u: "u" };
const VOWEL_SHORT = { a: "æ", e: "ɛ", i: "ɪ", o: "ɒ", u: "ʌ" };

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

      const open = end || (vowelAt(i + 2) && !vowelAt(next)) || (end && !vowelAt(next));
      out += open ? (VOWEL_LONG[letter] ?? (letter === "y" ? "I" : letter)) : (VOWEL_SHORT[letter] ?? (letter === "y" ? "ɪ" : letter));
      i += 1;
      continue;
    }

    if (letter === letter && /[bdfhklmnprstvwz]/.test(letter)) { out += letter; i += 1; continue; }
    if (letter === "j") { out += "ʤ"; i += 1; continue; }
    if (letter === "q") { out += "k"; i += 1; continue; }
    if (letter === "'" || letter === "-") { i += 1; continue; }

    i += 1;
  }
  return out;
}

function stress(phonemes) {
  if (!phonemes || phonemes.includes("ˈ")) return phonemes;
  for (let i = 0; i < phonemes.length; i += 1) {
    if (!"aeiouæɑɒɐɛɜɪʊʌəɚɜAOI WY".includes(phonemes[i])) continue;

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

export function createPhonemizer({ vocab, dictionary, lexicon }) {
  const known = new Set(Object.keys(vocab));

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

  function phonemizeWord(word) {
    return spellWord(String(word), table);
  }

  const VOWELS = new Set([..."AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻ"]);
  const DIPHTHONGS = new Set([..."AIOQWYʤʧ"]);

  function stressWeight(phonemes) {
    let weight = 0;
    for (const character of phonemes) weight += DIPHTHONGS.has(character) ? 2 : 1;
    return weight;
  }

  function demote(phonemes) {
    return phonemes.replace(/ˌ/g, "").replace(/ˈ/g, "ˌ");
  }

  function capStresses(parts, texts) {
    const words = [];
    for (let index = 0; index < parts.length; index += 1) {
      if ([...parts[index]].some((character) => VOWELS.has(character))) words.push(index);
    }
    if (words.length < 2) return;
    if (words.length === 2 && texts[words[0]] === [...texts[words[0]]][0] && texts[words[0]].length === 1) {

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
        const key = text.toLowerCase();
        const weak = Object.hasOwn(WEAK_READINGS, key) && WEAK_READINGS[key];
        if (weak) parts[index] = weak;
      }
    }
  }

  const NOUN_READINGS = {
    wind: {
      noun: "wˈɪnd",
      after: ["up", "down", "through", "around", "round", "back", "past", "across"],
      before: ["to", "will", "would", "can", "could", "may", "might", "must", "shall", "should"],
    },
  };

  function nounReadings(parts, texts) {

    const beside = (index, step) => {
      for (let at = index + step; at >= 0 && at < parts.length; at += step) {
        if (texts[at]) return texts[at].toLowerCase();
      }
      return "";
    };
    for (let index = 0; index < parts.length; index += 1) {
      const key = texts[index]?.toLowerCase();
      if (key === "read" && /^(to|will|can|could|must|should|would|may|might|shall|please|did|does|do)$/i.test(texts[index - 1] ?? "")) {
        parts[index] = "ɹˈid";
        continue;
      }
      if (!Object.hasOwn(NOUN_READINGS, key)) continue;
      const entry = NOUN_READINGS[key];
      if (entry.after.includes(beside(index, 1)) || entry.before.includes(beside(index, -1))) continue;
      parts[index] = entry.noun;
    }
  }

  function phonemize(text) {
    const spoken = normalise(text);
    const parts = [];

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

        if (PUNCTUATION.has(character)) parts.push(character);
      }
      flush();
    }
    weakForm(parts, texts);
    nounReadings(parts, texts);
    capStresses(parts, texts);
    const joined = parts.join(" ").replace(/\s+/g, " ").trim();

    return [...joined].filter((character) => character === " " || known.has(character)).join("");
  }

  function toIds(phonemes) {
    const ids = [];
    for (const character of phonemes) {

      if (known.has(character)) ids.push(vocab[character]);
      else if (character === "(" || character === ")") ids.push(vocab[","]);
    }
    return ids;
  }

  return { phonemize, phonemizeWord, toIds, vocab };
}
