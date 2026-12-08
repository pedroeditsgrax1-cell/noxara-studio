// Voz automática en español (versión 1.2.2): del texto a los fonemas que entiende la voz Piper
// «es_MX-ald» (alfabeto fonético de eSpeak, español de América: seseo y «ll» = «y»). El español se
// lee casi como se escribe, así que bastan reglas: sílabas, acento y los sonidos suaves de b, d y g
// entre vocales. Los números se escriben con letra. Puro.

const STRONG = new Set(['a', 'e', 'o']);
const ACCENTED: Record<string, string> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };
const VOWEL_LETTERS = new Set(['a', 'e', 'i', 'o', 'u', 'á', 'é', 'í', 'ó', 'ú', 'ü']);
const FRONT = new Set(['e', 'i', 'é', 'í']);

/** Palabras que se dicen sin acento (artículos, preposiciones, pronombres átonos…). */
const UNSTRESSED = new Set(
  'el la los las lo le les un una unos unas de del al a en con por para sin y o u e ni que se me te nos os mi mis tu tus su sus mas pero si como cuando donde'.split(' '),
);
/** Palabras donde la «x» suena como «j». */
const X_AS_J = new Set(['méxico', 'mexico', 'mexicano', 'mexicana', 'mexicanos', 'mexicanas', 'oaxaca', 'texas', 'xavier', 'ximena']);

// ---- Números con letra ----

const UNITS = [
  'cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince',
  'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco',
  'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve',
];
const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const HUNDREDS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

function belowHundred(n: number): string {
  if (n < 30) return UNITS[n] as string;
  const unit = n % 10;
  return unit === 0 ? (TENS[Math.floor(n / 10)] as string) : `${TENS[Math.floor(n / 10)]} y ${UNITS[unit]}`;
}

function belowThousand(n: number): string {
  if (n === 100) return 'cien';
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  return [hundreds > 0 ? HUNDREDS[hundreds] : '', rest > 0 ? belowHundred(rest) : ''].filter(Boolean).join(' ');
}

/** «uno» delante de mil o de millón se acorta: «veintiún mil», «un millón». */
function shortened(words: string): string {
  return words.replace(/veintiuno$/, 'veintiún').replace(/(^|\s)uno$/, '$1un');
}

export function numberToWords(value: number): string {
  if (!Number.isFinite(value)) return '';
  if (value < 0) return `menos ${numberToWords(-value)}`;
  const n = Math.floor(value);
  if (n === 0) return 'cero';
  if (n >= 1e12) return String(n).split('').map((digit) => UNITS[Number(digit)]).join(' ');
  const parts: string[] = [];
  const millions = Math.floor(n / 1e6);
  const thousands = Math.floor((n % 1e6) / 1000);
  const rest = n % 1000;
  if (millions > 0) parts.push(millions === 1 ? 'un millón' : `${shortened(numberToWords(millions))} millones`);
  if (thousands > 0) parts.push(thousands === 1 ? 'mil' : `${shortened(belowThousand(thousands))} mil`);
  if (rest > 0) parts.push(belowThousand(rest));
  return parts.join(' ');
}

/** Cambia números, símbolos y signos de pesos por palabras. */
export function normalizeSpanish(text: string): string {
  return text
    .replace(/[“”«»"]/g, '')
    .replace(/[¿¡]/g, '')
    .replace(/\$\s?(\d[\d,]*(?:\.\d+)?)/g, (_, amount: string) => `${amount} pesos`)
    .replace(/(\d+)\s?%/g, '$1 por ciento')
    .replace(/&/g, ' y ')
    .replace(/@/g, ' arroba ')
    .replace(/(\d{1,3}(?:,\d{3})+)(?!\d)/g, (match) => match.replace(/,/g, ''))
    .replace(/(\d+)[.,](\d+)/g, (_, whole: string, decimals: string) => `${numberToWords(Number(whole))} punto ${decimals.split('').map((d) => UNITS[Number(d)]).join(' ')}`)
    .replace(/\d+/g, (digits) => ` ${numberToWords(Number(digits))} `)
    .replace(/[ \t]+/g, ' ')
    .trim();
}

// ---- Letras a sonidos ----

interface Segment {
  kind: 'V' | 'C';
  /** Fonema. En las vocales, sin acento escrito. */
  ph: string;
  /** Vocal fuerte (a, e, o) o con tilde (forma sílaba propia). */
  strong?: boolean;
  accent?: boolean;
  /** Consonante que se suaviza entre vocales: b, d, g. */
  soft?: 'b' | 'd' | 'g';
}

function tokenize(word: string): Segment[] {
  const out: Segment[] = [];
  const letters = [...word];
  const at = (index: number) => letters[index] ?? '';
  for (let index = 0; index < letters.length; index++) {
    const letter = at(index);
    const next = at(index + 1);
    if (VOWEL_LETTERS.has(letter)) {
      const base = ACCENTED[letter] ?? (letter === 'ü' ? 'u' : letter);
      const accent = letter in ACCENTED;
      out.push({ kind: 'V', ph: base, strong: STRONG.has(base) || accent, accent });
      continue;
    }
    switch (letter) {
      case 'c':
        if (next === 'h') {
          out.push({ kind: 'C', ph: 'tʃ' });
          index++;
        } else out.push({ kind: 'C', ph: FRONT.has(next) ? 's' : 'k' });
        break;
      case 'l':
        if (next === 'l') {
          out.push({ kind: 'C', ph: 'ʝ' });
          index++;
        } else out.push({ kind: 'C', ph: 'l' });
        break;
      case 'r':
        if (next === 'r') {
          out.push({ kind: 'C', ph: 'r' });
          index++;
        } else {
          const previous = at(index - 1);
          out.push({ kind: 'C', ph: index === 0 || previous === 'l' || previous === 'n' || previous === 's' ? 'r' : 'ɾ' });
        }
        break;
      case 'q':
        out.push({ kind: 'C', ph: 'k' });
        if (next === 'u') index++;
        break;
      case 'g':
        if (FRONT.has(next)) out.push({ kind: 'C', ph: 'x' });
        else {
          out.push({ kind: 'C', ph: 'ɡ', soft: 'g' });
          if (next === 'u' && FRONT.has(at(index + 2))) index++;
        }
        break;
      case 'b':
      case 'v':
        out.push({ kind: 'C', ph: 'b', soft: 'b' });
        break;
      case 'd':
        out.push({ kind: 'C', ph: 'd', soft: 'd' });
        break;
      case 'h':
        break;
      case 'j':
        out.push({ kind: 'C', ph: 'x' });
        break;
      case 'y':
        if (VOWEL_LETTERS.has(next)) out.push({ kind: 'C', ph: 'ʝ' });
        else out.push({ kind: 'V', ph: 'i', strong: false, accent: false });
        break;
      case 'x':
        if (X_AS_J.has(word)) out.push({ kind: 'C', ph: 'x' });
        else if (index === 0) out.push({ kind: 'C', ph: 's' });
        else {
          out.push({ kind: 'C', ph: 'k' });
          out.push({ kind: 'C', ph: 's' });
        }
        break;
      case 'z':
        out.push({ kind: 'C', ph: 's' });
        break;
      case 'ñ':
        out.push({ kind: 'C', ph: 'ɲ' });
        break;
      case 'w':
        out.push({ kind: 'C', ph: 'w' });
        break;
      case 'k':
      case 'f':
      case 'm':
      case 'n':
      case 'p':
      case 's':
      case 't':
        out.push({ kind: 'C', ph: letter });
        break;
      default:
        break;
    }
  }
  return out;
}

/** b, d y g suenan suaves (β, ð, ɣ) salvo al inicio o tras m/n (y la d tras l). n antes de k/g es ŋ. */
function allophones(segments: Segment[]): void {
  segments.forEach((segment, index) => {
    const previous = segments[index - 1];
    const next = segments[index + 1];
    if (segment.kind === 'C' && segment.ph === 'n' && next?.kind === 'C' && (next.ph === 'k' || next.ph === 'ɡ')) segment.ph = 'ŋ';
    if (!segment.soft || index === 0 || !previous) return;
    const afterNasal = previous.kind === 'C' && (previous.ph === 'm' || previous.ph === 'n' || previous.ph === 'ŋ');
    const afterL = previous.kind === 'C' && previous.ph === 'l';
    if (afterNasal || (segment.soft === 'd' && afterL)) return;
    segment.ph = segment.soft === 'b' ? 'β' : segment.soft === 'd' ? 'ð' : 'ɣ';
  });
}

interface Nucleus {
  /** Posiciones de sus vocales en la lista de segmentos. */
  vowels: number[];
  peak: number;
}

/** Sílabas: cada grupo de vocales se parte donde se juntan dos fuertes (hiato). */
function nuclei(segments: Segment[]): Nucleus[] {
  const list: Nucleus[] = [];
  let current: number[] = [];
  const close = () => {
    if (current.length === 0) return;
    const strong = current.find((position) => segments[position]?.strong);
    list.push({ vowels: current, peak: strong ?? (current[current.length - 1] as number) });
    current = [];
  };
  segments.forEach((segment, index) => {
    if (segment.kind !== 'V') return close();
    const hasStrong = current.some((position) => segments[position]?.strong);
    if (current.length > 0 && segment.strong && hasStrong) close();
    current.push(index);
  });
  close();
  return list;
}

function stressedNucleus(word: string, list: Nucleus[], segments: Segment[]): Nucleus | null {
  if (list.length === 0) return null;
  const marked = list.find((nucleus) => nucleus.vowels.some((position) => segments[position]?.accent));
  if (marked) return marked;
  if (list.length === 1) return UNSTRESSED.has(word) ? null : (list[0] as Nucleus);
  if (UNSTRESSED.has(word)) return null;
  const last = word[word.length - 1] ?? '';
  const llana = 'aeiouns'.includes(last);
  return list[llana ? list.length - 2 : list.length - 1] as Nucleus;
}

/** Fonemas de una palabra, con «ˈ» delante de la vocal acentuada. */
export function wordToPhonemes(raw: string): string {
  const word = raw.toLowerCase();
  const segments = tokenize(word);
  if (segments.length === 0) return '';
  allophones(segments);
  const list = nuclei(segments);
  const stressed = stressedNucleus(word, list, segments);
  // Las vocales débiles antes del centro de la sílaba son semivocales: «bueno» → bw, «tiene» → tj.
  const glide = new Set<number>();
  for (const nucleus of list) {
    for (const position of nucleus.vowels) if (position < nucleus.peak) glide.add(position);
  }
  let out = '';
  segments.forEach((segment, index) => {
    if (stressed && index === stressed.peak) out += 'ˈ';
    if (segment.kind === 'V' && glide.has(index)) out += segment.ph === 'i' ? 'j' : 'w';
    else out += segment.ph;
  });
  return out;
}

/** Texto completo a fonemas. Comas y puntos se conservan (la voz hace la pausa). */
const LETTER_NAMES: Record<string, string> = {
  a: 'a', b: 'be', c: 'ce', d: 'de', e: 'e', f: 'efe', g: 'ge', h: 'hache', i: 'i', j: 'jota', k: 'ka', l: 'ele', m: 'eme',
  n: 'ene', ñ: 'eñe', o: 'o', p: 'pe', q: 'cu', r: 'erre', s: 'ese', t: 'te', u: 'u', v: 've', w: 'doble ve', x: 'equis', y: 'ye', z: 'zeta',
};

export function textToPhonemes(text: string): string {
  const normal = normalizeSpanish(text).toLowerCase();
  const pieces = normal.match(/[a-záéíóúüñ]+|[,.;:!?]/g) ?? [];
  let out = '';
  for (const [index, piece] of pieces.entries()) {
    if (/^[,.;:!?]$/.test(piece)) {
      out = out.trimEnd() + piece + ' ';
      continue;
    }
    // Una letra sola (como al decir el abecedario) se dice con el nombre de la letra, con pausa entre letras.
    const single = (value?: string) => /^[a-zñ]$/.test(value ?? '');
    const inRun = single(pieces[index + 1]) || single(pieces[index - 1]);
    // «a, e, o, u, y» sueltas entre palabras son palabras de verdad; solo se deletrean en una serie de letras.
    const spelled = inRun || !'aeouy'.includes(piece) ? LETTER_NAMES[piece] : undefined;
    const phonemes = wordToPhonemes(spelled ?? piece);
    if (!phonemes) continue;
    out += `${phonemes} `;
    if (spelled && single(pieces[index + 1])) out = out.trimEnd() + ', ';
  }
  return out.trim();
}

/** Parte el texto en frases (la voz lee mejor de una en una). Las muy largas se cortan en comas. */
export function splitSentences(text: string, maxLength = 280): string[] {
  const sentences = text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= maxLength) {
      out.push(sentence);
      continue;
    }
    let current = '';
    for (const part of sentence.split(/(?<=[,;:])\s+/)) {
      if (current && current.length + part.length + 1 > maxLength) {
        out.push(current);
        current = part;
      } else current = current ? `${current} ${part}` : part;
    }
    if (current) out.push(current);
  }
  return out;
}
