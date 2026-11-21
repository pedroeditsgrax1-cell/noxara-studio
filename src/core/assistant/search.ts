// Buscador de la ayuda propia (mejora, bloque 8). Puro: sin DOM ni red.
// Tolera faltas de ortografía (distancia de edición), no distingue acentos ni mayúsculas, entiende
// plurales sencillos y algunos sinónimos de uso común. Puntúa cada artículo por dónde aparece cada
// palabra (título, palabras clave, resumen o pasos) y por lo rara que es en toda la ayuda.

export interface HelpArticle {
  id: string;
  title: string;
  /** Respuesta corta de una o dos frases. */
  summary: string;
  /** Palabras y frases con las que alguien podría preguntar. */
  keywords: readonly string[];
  /** Pasos o detalles. */
  steps: readonly string[];
  /** Apartado de la ayuda. */
  section: string;
  /** Recorrido guiado relacionado. */
  tour?: string;
  /** Otros artículos relacionados. */
  related?: readonly string[];
}

export interface SearchHit {
  article: HelpArticle;
  score: number;
  /** Palabras de la pregunta que se encontraron (ya normalizadas). */
  matched: string[];
}

/** Quita acentos, pasa a minúsculas y deja solo letras y números separados por espacios. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/ñ/g, 'n')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Palabras vacías del español (y algunas de pregunta) que no ayudan a buscar. */
const STOPWORDS = new Set(
  (
    'a al algo alguien algun alguna algunas alguno algunos ante antes aqui asi aun cada como con contra cual cuales cuando de del desde donde dos el ella ellas ellos en entre era es esa ese eso esta estan este esto estos estas fue ha hace hacer hay la las le les lo los mas me mi mis mucho muy nada ni no nos o otra otro para pero poco por porque puede puedo pues que quiero se sea ser si sin sobre solo son su sus tambien tan te tengo ti tu tus un una uno unos unas usar uso y ya yo debo deberia necesito quisiera favor ayuda ayudame dime explica explicame saber sabes forma manera cosa cosas'
  ).split(' '),
);

/**
 * Raíz sencilla: quita plurales y la terminación de los verbos y nombres para que «videos» encuentre
 * «video» y «quito» encuentre «quitar». Se aplica igual a la ayuda y a la pregunta.
 */
export function stem(word: string): string {
  let w = word;
  if (w.length > 5 && w.endsWith('mente')) w = w.slice(0, -5);
  else if (w.length > 4 && /[^aeiou]es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s')) w = w.slice(0, -1);
  if (w.length >= 6 && /(?:ar|er|ir)$/.test(w)) return w.slice(0, -2);
  if (w.length >= 5 && /[aeo]$/.test(w)) return w.slice(0, -1);
  return w;
}

export function tokenize(text: string): string[] {
  return normalize(text)
    .split(' ')
    .filter((word) => word.length > 1 && !STOPWORDS.has(word))
    .map(stem);
}

/**
 * Sinónimos y formas de decir lo mismo (ya en raíz). Cada palabra de la pregunta suma también sus
 * equivalentes con un poco menos de peso.
 */
const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ['exportar', 'descargar', 'bajar', 'guardar', 'export', 'sacar'],
  ['borrar', 'eliminar', 'quitar', 'suprimir', 'remover'],
  ['video', 'clip', 'pelicula', 'reel', 'tiktok'],
  ['foto', 'imagen', 'fotografia', 'picture'],
  ['subtitulo', 'leyenda', 'caption', 'subtitular', 'transcribir', 'transcripcion'],
  ['musica', 'cancion', 'audio', 'sonido', 'pista'],
  ['instalar', 'app', 'aplicacion', 'pwa', 'escritorio'],
  ['plantilla', 'modelo', 'diseno'],
  ['fondo', 'background'],
  ['texto', 'letra', 'titulo', 'tipografia', 'fuente'],
  ['error', 'falla', 'fallo', 'problema', 'bug', 'roto'],
  ['queja', 'sugerencia', 'opinion', 'comentario', 'buzon', 'contacto', 'felicitacion'],
  ['tamano', 'formato', 'medida', 'dimension'],
  ['deshacer', 'revertir', 'atras', 'volver'],
  ['sin conexion', 'offline', 'internet', 'conexion'],
  ['recortar', 'cortar', 'crop'],
  ['ampliar', 'agrandar', 'mejorar', 'resolucion', 'nitidez', 'calidad'],
  ['marca', 'logo', 'branding'],
  ['animar', 'animacion', 'movimiento', 'efecto'],
  ['proyecto', 'archivo', 'documento'],
  ['momento', 'destacado', 'resumen', 'mejore'],
  ['velocidad', 'rapido', 'lento', 'camara lenta'],
  ['papelera', 'basura', 'recuperar'],
  ['tema', 'color', 'oscuro', 'claro'],
].map((group) => group.map((word) => tokenize(word).join(' ')).filter(Boolean));

function synonymsOf(term: string): string[] {
  const out: string[] = [];
  for (const group of SYNONYM_GROUPS) if (group.includes(term)) for (const other of group) if (other !== term && !other.includes(' ')) out.push(other);
  return out;
}

/** Distancia de Damerau-Levenshtein (con transposición de vecinas), cortada en `max`. */
export function editDistance(a: string, b: string, max = 3): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const cols = b.length + 1;
  let before = new Uint8Array(cols);
  let previous = new Uint8Array(cols);
  let current = new Uint8Array(cols);
  for (let j = 0; j < cols; j += 1) previous[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i;
    let best = i;
    for (let j = 1; j < cols; j += 1) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      let value = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + cost);
      if (i > 1 && j > 1 && a.charCodeAt(i - 1) === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === b.charCodeAt(j - 1)) value = Math.min(value, before[j - 2]! + 1);
      current[j] = value;
      if (value < best) best = value;
    }
    if (best > max) return max + 1;
    [before, previous, current] = [previous, current, before];
  }
  return previous[b.length]!;
}

/** Errores admitidos según el largo de la palabra. */
function allowedErrors(length: number): number {
  if (length <= 3) return 0;
  if (length <= 5) return 1;
  return 2;
}

/** Parecido entre una palabra de la pregunta y una de la ayuda (0 = nada, 1 = igual). */
export function similarity(query: string, term: string): number {
  if (query === term) return 1;
  // Palabra a medio escribir: «subti» → «subtitulo».
  if (query.length >= 4 && term.startsWith(query)) return 0.85;
  if (term.length >= 5 && query.startsWith(term)) return 0.8;
  const max = allowedErrors(Math.min(query.length, term.length));
  if (max === 0) return 0;
  const distance = editDistance(query, term, max);
  if (distance > max) return 0;
  return distance === 1 ? 0.75 : 0.55;
}

const FIELD_WEIGHTS = { title: 3, keywords: 3, summary: 1.6, steps: 1 } as const;
type Field = keyof typeof FIELD_WEIGHTS;

interface IndexedArticle {
  article: HelpArticle;
  /** Mejor peso de campo por palabra. */
  terms: Map<string, number>;
}

export interface HelpIndex {
  articles: IndexedArticle[];
  /** Cuántos artículos tienen cada palabra. */
  df: Map<string, number>;
  vocabulary: string[];
  /** Palabras de la ayuda parecidas a cada palabra ya buscada (se repiten al escribir). */
  cache: Map<string, Map<string, number>>;
}

export function buildIndex(articles: readonly HelpArticle[]): HelpIndex {
  const df = new Map<string, number>();
  const indexed = articles.map((article) => {
    const terms = new Map<string, number>();
    const add = (text: string, field: Field) => {
      for (const term of tokenize(text)) terms.set(term, Math.max(terms.get(term) ?? 0, FIELD_WEIGHTS[field]));
    };
    add(article.title, 'title');
    for (const keyword of article.keywords) add(keyword, 'keywords');
    add(article.summary, 'summary');
    for (const step of article.steps) add(step, 'steps');
    for (const term of terms.keys()) df.set(term, (df.get(term) ?? 0) + 1);
    return { article, terms };
  });
  return { articles: indexed, df, vocabulary: [...df.keys()], cache: new Map() };
}

/** Las palabras de la ayuda que se parecen a una de la pregunta, con su parecido. */
function expand(index: HelpIndex, word: string): Map<string, number> {
  const cached = index.cache.get(word);
  if (cached) return cached;
  const found = new Map<string, number>();
  const consider = (query: string, factor: number) => {
    for (const term of index.vocabulary) {
      const value = similarity(query, term) * factor;
      if (value > (found.get(term) ?? 0)) found.set(term, value);
    }
  };
  consider(word, 1);
  for (const synonym of synonymsOf(word)) consider(synonym, 0.7);
  // Si la palabra tiene una falta, sus sinónimos se buscan desde la palabra corregida.
  if (!index.df.has(word)) {
    const best = [...found.entries()].filter(([, value]) => value >= 0.75).sort((a, b) => b[1] - a[1])[0];
    if (best) for (const synonym of synonymsOf(best[0])) consider(synonym, 0.6);
  }
  if (index.cache.size > 500) index.cache.clear();
  index.cache.set(word, found);
  return found;
}

/**
 * Artículos que responden a la pregunta, del más al menos útil. `limit` artículos como mucho y
 * solo los que pasan un mínimo de relevancia.
 */
export function searchHelp(index: HelpIndex, query: string, limit = 6): SearchHit[] {
  const words = [...new Set(tokenize(query))];
  if (words.length === 0) return [];
  const total = index.articles.length;
  const expansions = words.map((word) => ({ word, terms: expand(index, word) }));
  const hits: SearchHit[] = [];
  for (const entry of index.articles) {
    let score = 0;
    const matched: string[] = [];
    for (const { word, terms } of expansions) {
      let best = 0;
      for (const [term, similar] of terms) {
        const weight = entry.terms.get(term);
        if (!weight) continue;
        const idf = Math.log(1 + total / (index.df.get(term) ?? 1));
        best = Math.max(best, similar * weight * idf);
      }
      if (best > 0) {
        score += best;
        matched.push(word);
      }
    }
    if (score === 0) continue;
    // Premio por encontrar todas las palabras de la pregunta.
    score *= 0.6 + 0.4 * (matched.length / words.length);
    hits.push({ article: entry.article, score, matched });
  }
  hits.sort((a, b) => b.score - a.score || a.article.title.localeCompare(b.article.title));
  const top = hits[0]?.score ?? 0;
  // Fuera lo que queda muy por debajo del mejor o casi no tiene relación.
  return hits.filter((hit) => hit.score >= Math.max(1.2, top * 0.25)).slice(0, limit);
}

/** ¿La mejor respuesta es clara? Sirve para decir «no lo sé» en vez de inventar. */
export function confident(hits: readonly SearchHit[], query: string): boolean {
  const first = hits[0];
  if (!first) return false;
  const words = new Set(tokenize(query)).size;
  return first.score >= 3 && first.matched.length >= Math.min(words, Math.max(1, Math.ceil(words / 2)));
}
