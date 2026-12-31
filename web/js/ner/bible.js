// Scripture for Ner, retrieved exactly from the bundled King James Version (1769, public domain),
// never from the language model's memory. Ner names a reference; Elah looks up the words.
import { VERSES } from "../data.js";

let KJV = null, loading = null;
export const TRANSLATION = "KJV";

export function loadBible() {
  if (KJV) return Promise.resolve(KJV);
  return loading ||= fetch(new URL("../../kjv.json", import.meta.url)).then(r => { if (!r.ok) throw new Error("bible"); return r.json(); })
    .then(j => (KJV = j)).catch(e => { loading = null; throw e; });
}

const ALIAS = { psalm: "Psalms", ps: "Psalms", psa: "Psalms", song: "Song of Solomon", "song of songs": "Song of Solomon", canticles: "Song of Solomon",
  gen: "Genesis", ex: "Exodus", exod: "Exodus", deut: "Deuteronomy", josh: "Joshua", judg: "Judges", prov: "Proverbs", eccl: "Ecclesiastes", eccles: "Ecclesiastes",
  isa: "Isaiah", jer: "Jeremiah", lam: "Lamentations", ezek: "Ezekiel", dan: "Daniel", matt: "Matthew", mt: "Matthew", mk: "Mark", lk: "Luke", jn: "John",
  rom: "Romans", gal: "Galatians", eph: "Ephesians", phil: "Philippians", col: "Colossians", heb: "Hebrews", jas: "James", rev: "Revelation", revelations: "Revelation" };

/** "1 Corinthians 10:13", "Ps 119:9-11", "Romans 8:1–2" → { book, chapter, from, to } or null. */
export function parseRef(ref) {
  const m = String(ref || "").trim().replace(/[–—]/g, "-").match(/^((?:[1-3]\s*)?[A-Za-z][A-Za-z .]*?)\.?\s+(\d{1,3})\s*:\s*(\d{1,3})(?:\s*-\s*(\d{1,3}))?$/);
  if (!m) return null;
  const low = m[1].replace(/\s+/g, " ").trim().toLowerCase().replace(/^([1-3]) ?/, "$1 ");
  const books = KJV?.books || [];
  const book = books.find(b => b.toLowerCase() === low) || ALIAS[low] || (low.length >= 3 && books.find(b => b.toLowerCase().startsWith(low)));
  if (!book) return null;
  const from = +m[3], to = Math.max(from, +(m[4] || m[3]));
  return to - from > 7 ? null : { book, chapter: +m[2], from, to };
}

/** Exact KJV text for a reference, or null if it doesn't exist. Loads the Bible if needed. */
export async function lookup(ref) {
  const local = VERSES.find(v => v.id === ref || v.ref.replace(/[–—]/g, "-") === String(ref).replace(/[–—]/g, "-"));
  if (local) return { ref: local.ref, text: local.text, translation: TRANSLATION, id: local.id };
  try { await loadBible(); } catch { return null; }
  const p = parseRef(ref); if (!p) return null;
  const bi = KJV.books.indexOf(p.book), ch = KJV.text[bi]?.[p.chapter - 1];
  if (!ch || !ch[p.from - 1]) return null;
  const vs = ch.slice(p.from - 1, p.to);
  const label = (p.book === "Psalms" ? "Psalm" : p.book) + ` ${p.chapter}:${p.from}${p.to > p.from && vs.length > 1 ? "–" + (p.from + vs.length - 1) : ""}`;
  return { ref: label, text: vs.join(" "), translation: TRANSLATION };
}

/** A whole chapter, for "read more". */
export async function chapter(book, n) {
  await loadBible();
  const bi = KJV.books.indexOf(book);
  return KJV.text[bi]?.[n - 1] || null;
}

// Passages Ner reaches for by theme. Every reference here is looked up in the KJV at display time.
export const TOPICS = {
  temptation: ["1 Corinthians 10:13", "James 1:12-15", "Hebrews 4:15-16", "Matthew 26:41", "James 4:7"],
  "self-control": ["Galatians 5:22-23", "Titus 2:11-12", "Proverbs 25:28", "2 Timothy 1:7", "1 Corinthians 9:25-27"],
  grace: ["2 Corinthians 12:9", "Ephesians 2:8-9", "Titus 2:11-12", "Romans 5:20"],
  forgiveness: ["1 John 1:9", "Psalm 103:10-12", "Micah 7:18-19", "Isaiah 1:18"],
  "renewing the mind": ["Romans 12:2", "Philippians 4:8", "2 Corinthians 10:5", "Ephesians 4:22-24"],
  identity: ["2 Corinthians 5:17", "Galatians 2:20", "1 Peter 2:9", "Ephesians 2:10", "1 John 3:1"],
  "walking in the Spirit": ["Galatians 5:16", "Romans 8:5-6", "Galatians 5:25", "Romans 8:13-14"],
  prayer: ["Philippians 4:6-7", "Matthew 6:9-13", "Hebrews 4:16", "1 Thessalonians 5:17"],
  hope: ["Jeremiah 29:11", "Romans 15:13", "Lamentations 3:22-23", "Isaiah 40:31"],
  perseverance: ["Galatians 6:9", "Hebrews 12:1-2", "James 1:2-4", "Philippians 3:13-14"],
  peace: ["John 14:27", "Isaiah 26:3", "Psalm 4:8", "Philippians 4:7"],
  accountability: ["James 5:16", "Ecclesiastes 4:9-10", "Galatians 6:1-2", "Proverbs 27:17"],
  "starting again": ["Lamentations 3:22-23", "Isaiah 43:18-19", "Micah 7:8", "Proverbs 24:16", "Philippians 3:13-14"],
  shame: ["Romans 8:1", "Psalm 34:5", "Hebrews 12:2", "Isaiah 54:4"],
  loneliness: ["Psalm 34:18", "Deuteronomy 31:6", "Psalm 68:6", "Matthew 28:20"],
  purity: ["Psalm 119:9-11", "1 Corinthians 6:19-20", "Matthew 5:8", "Job 31:1", "Philippians 4:8"],
  anxiety: ["1 Peter 5:7", "Philippians 4:6-7", "Matthew 6:34", "Psalm 94:19"],
  "God's love": ["Romans 8:38-39", "Zephaniah 3:17", "1 John 4:18-19", "Psalm 103:13-14"],
  stillness: ["Psalm 46:10", "Isaiah 30:15", "Psalm 62:1-2", "Exodus 14:14"]
};
