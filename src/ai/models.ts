// Modelos de IA que la app sabe usar. Ninguno viaja con la app: se descargan solo si la
// persona lo acepta (o se cargan desde su disco) y se guardan en el sistema de archivos
// privado del navegador (OPFS). Licencias revisadas el 2026-11-07 (LaMa) y el 2026-11-12
// (Swin2SR e IS-Net); detalle en CONSTRUCCION.md.

export type ModelId =
  | 'lama'
  | 'swin2sr-x4'
  | 'isnet'
  // Mejora, bloque 7: reconocimiento de voz (Whisper), cinco archivos por calidad.
  | `whisper-${'base' | 'small'}-${'encoder' | 'decoder' | 'vocab' | 'config' | 'generation'}`
  // Versión 1.2.2: voz automática en español.
  | 'piper-es-mx';

export interface ModelInfo {
  id: ModelId;
  /** Nombre que ve la persona. */
  name: string;
  /** Archivo que se descarga. */
  fileName: string;
  /** Dirección fija a una revisión concreta: el archivo no puede cambiar sin que lo sepamos. */
  url: string;
  /** Bytes exactos y huella SHA-256 publicados por el repositorio. */
  size: number;
  sha256: string;
  license: string;
  /** LaMa e IS-Net: lado de la imagen que esperan. Superresolución: lado de la tesela de entrada. */
  inputSide: number;
}

export const LAMA_MODEL: ModelInfo = {
  id: 'lama',
  name: 'LaMa (big-lama) en formato ONNX',
  fileName: 'lama_fp32.onnx',
  url: 'https://huggingface.co/Carve/LaMa-ONNX/resolve/c3c0c9e468934d62e79c329e35d82dd09ff8c444/lama_fp32.onnx',
  size: 208_044_816,
  sha256: '1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6',
  license: 'Apache-2.0',
  inputSide: 512,
};

/**
 * Swin2SR «realworld» ×4 (Conde y otros, 2022), entrenado con degradaciones reales (ruido,
 * desenfoque, compresión): amplía ×4 y a la vez reduce esos artefactos. Pesos y código Apache-2.0.
 */
export const SWIN2SR_MODEL: ModelInfo = {
  id: 'swin2sr-x4',
  name: 'Swin2SR realworld ×4 en formato ONNX',
  fileName: 'model.onnx',
  url: 'https://huggingface.co/onnx-community/swin2SR-realworld-sr-x4-64-bsrgan-psnr-ONNX/resolve/9b3baf051f6708d0b697580489e4415b64c7378e/onnx/model.onnx',
  size: 53_827_735,
  sha256: '987d88b356554161cbb8f67b7a8f4162cad6dc147839c344e3d5142140f25d6f',
  license: 'Apache-2.0',
  inputSide: 128,
};

/**
 * IS-Net «general use» (Qin y otros, 2022, repositorio xuebinqin/DIS, Apache-2.0): separa el
 * sujeto principal del fondo. Conversión a ONNX de rembg (MIT); el archivo de este repositorio es
 * idéntico byte a byte al que publica rembg. Entrada 1 × 3 × 1024 × 1024 (RGB / 255 − 0,5);
 * salida 1 × 1 × 1024 × 1024, la probabilidad de «sujeto».
 * Se descartó BiRefNet_lite (MIT, mejor en pelo) porque en una gráfica integrada no corre: con
 * WebGPU pasa del límite de búferes por sombreador y con WebAssembly se queda sin memoria.
 */
export const ISNET_MODEL: ModelInfo = {
  id: 'isnet',
  name: 'IS-Net (uso general) en formato ONNX',
  fileName: 'model.onnx',
  url: 'https://huggingface.co/BritishWerewolf/IS-Net/resolve/9783722d9f964c0286a411e7e8e6fede947d5a53/onnx/model.onnx',
  size: 178_648_008,
  sha256: '60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a',
  license: 'Apache-2.0',
  inputSide: 1024,
};

/**
 * Voz Piper «ald» (español de México, calidad media, 22 050 Hz), versión 1.2.2. Repositorio
 * rhasspy/piper-voices (MIT); grabaciones del conjunto «Ald» (Unlicense), afinada sobre la voz
 * española «davefx». Revisada el 2026-12-08.
 */
const PIPER_REPO = 'rhasspy/piper-voices';
const PIPER_REV = '53a69cdc2086f67104aed8f7e1e35706a90b040d';
const PIPER_PATH = 'es/es_MX/ald/medium/es_MX-ald-medium.onnx';

export const PIPER_ES_MODEL: ModelInfo = {
  id: 'piper-es-mx',
  name: 'Voz Piper «ald» (español de México)',
  fileName: 'es_MX-ald-medium.onnx',
  url: `https://huggingface.co/${PIPER_REPO}/resolve/${PIPER_REV}/${PIPER_PATH}`,
  size: 63_201_294,
  sha256: '019b3803293c93e34a206dd2e53a3889209a514e786fd7144f7b70196c579b63',
  license: 'MIT (voz) · Unlicense (grabaciones)',
  inputSide: 0,
};

/** Ajustes de la voz (su .onnx.json). Si se descarga, su mapa de fonemas sustituye al de la app. */
export const PIPER_ES_CONFIG_URL = `https://huggingface.co/${PIPER_REPO}/resolve/${PIPER_REV}/${PIPER_PATH}.json`;

export const MODELS: readonly ModelInfo[] = [LAMA_MODEL, SWIN2SR_MODEL, ISNET_MODEL];

// ---- Reconocimiento de voz (mejora, bloque 7) ----

export type SpeechQuality = 'fast' | 'precise';
export type SpeechPart = 'encoder' | 'decoder' | 'vocab' | 'config' | 'generation';

export interface SpeechModel {
  quality: SpeechQuality;
  name: string;
  /** Repositorio y revisión fija de Hugging Face. */
  repo: string;
  revision: string;
  license: string;
  files: Record<SpeechPart, ModelInfo>;
}

function speechFile(size: 'base' | 'small', part: SpeechPart, repo: string, revision: string, path: string, bytes: number, sha256: string, license: string): ModelInfo {
  return {
    id: `whisper-${size}-${part}`,
    name: path.split('/').pop() as string,
    fileName: path.split('/').pop() as string,
    url: `https://huggingface.co/${repo}/resolve/${revision}/${path}`,
    size: bytes,
    sha256,
    license,
    inputSide: 0,
  };
}

const BASE_REPO = 'onnx-community/whisper-base';
const BASE_REV = '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c';
const SMALL_REPO = 'Xenova/whisper-small';
const SMALL_REV = '2d67713f236afa48a18992566e7647f6ca848e13';

/**
 * Whisper (OpenAI, 2022): código MIT y pesos publicados con licencia Apache-2.0 en Hugging Face
 * (`openai/whisper-base`, `openai/whisper-small`). Conversiones a ONNX del proyecto Transformers.js
 * con la misma licencia declarada en su ficha. Revisadas el 2026-11-20; detalle en CONSTRUCCION.md.
 * Rápida: «base» (codificador completo y decodificador cuantizado a 8 bits). Precisa: «small»
 * (codificador cuantizado a 4 bits y decodificador a 8 bits).
 */
export const SPEECH_MODELS: Record<SpeechQuality, SpeechModel> = {
  fast: {
    quality: 'fast',
    name: 'Whisper base (multilingüe) en formato ONNX',
    repo: BASE_REPO,
    revision: BASE_REV,
    license: 'Apache-2.0',
    files: {
      encoder: speechFile('base', 'encoder', BASE_REPO, BASE_REV, 'onnx/encoder_model.onnx', 82_468_078, 'a9f3b752833b49e880dec91ee5b6d936112be7c3ea07c221024ba493439f46fe', 'Apache-2.0'),
      decoder: speechFile('base', 'decoder', BASE_REPO, BASE_REV, 'onnx/decoder_model_merged_quantized.onnx', 53_693_315, 'fa3ef9902734ce5ae6f9ef2bdb2ba9a6c4b5785b09f4f420ce036573dc9d090b', 'Apache-2.0'),
      vocab: speechFile('base', 'vocab', BASE_REPO, BASE_REV, 'vocab.json', 1_036_584, '50d6a919f0a0601d56a04eb583c780d18553aa388254ba3158eb6a00f13e2c1a', 'Apache-2.0'),
      config: speechFile('base', 'config', BASE_REPO, BASE_REV, 'config.json', 2_243, 'f4d0608f7d918166da7edb3e188de5ef1bfe70d9802e785d271fd88111e9cf4b', 'Apache-2.0'),
      generation: speechFile('base', 'generation', BASE_REPO, BASE_REV, 'generation_config.json', 3_832, '61070cf8de25b1e9256e8e102ded49d8d24a8369ed36ef84fdf21549e68125a0', 'Apache-2.0'),
    },
  },
  precise: {
    quality: 'precise',
    name: 'Whisper small (multilingüe) en formato ONNX',
    repo: SMALL_REPO,
    revision: SMALL_REV,
    license: 'Apache-2.0',
    files: {
      encoder: speechFile('small', 'encoder', SMALL_REPO, SMALL_REV, 'onnx/encoder_model_q4.onnx', 66_134_815, '7deb48a1db0bc4fb737fdde0d893c9064c678f4c608f2c5d6ca1af8048d610a1', 'Apache-2.0'),
      decoder: speechFile('small', 'decoder', SMALL_REPO, SMALL_REV, 'onnx/decoder_model_merged_quantized.onnx', 156_780_950, 'fcfc6100dc7339e7507e10f8b274350be7c4f8d8b575f0293f94cc0e156d6d24', 'Apache-2.0'),
      vocab: speechFile('small', 'vocab', SMALL_REPO, SMALL_REV, 'vocab.json', 1_036_584, '50d6a919f0a0601d56a04eb583c780d18553aa388254ba3158eb6a00f13e2c1a', 'Apache-2.0'),
      config: speechFile('small', 'config', SMALL_REPO, SMALL_REV, 'config.json', 2_232, '5a6429d21d7a3379dd0861b74510f9f7076f32b563bffc9fcb072482d55ab3be', 'Apache-2.0'),
      generation: speechFile('small', 'generation', SMALL_REPO, SMALL_REV, 'generation_config.json', 3_837, '0b7407a4e53a677f826e03c75d409e6f830663932bf43dda3b08c5efa2223279', 'Apache-2.0'),
    },
  },
};

export const SPEECH_PARTS: readonly SpeechPart[] = ['encoder', 'decoder', 'vocab', 'config', 'generation'];

/** Bytes que se descargan para una calidad. */
export function speechBytes(quality: SpeechQuality): number {
  return SPEECH_PARTS.reduce((sum, part) => sum + SPEECH_MODELS[quality].files[part].size, 0);
}

/** Carpeta del sistema de archivos privado del navegador donde viven los modelos. */
export const MODEL_DIR = 'noxara-modelos';

/** Archivo del modelo y su ficha (la ficha se escribe al final: sin ficha, el modelo no cuenta). */
export function modelFiles(id: ModelId): { data: string; meta: string } {
  return { data: `${id}.onnx`, meta: `${id}.json` };
}

/** De dónde salió el archivo guardado: descargado y verificado, o cargado desde el disco. */
export type ModelSource = 'download' | 'file';

export interface ModelMeta {
  source: ModelSource;
  size: number;
  sha256: string;
  fileName: string;
  savedAt: number;
}

/** Lee el modelo guardado (también desde el Worker). `null` si no está completo. */
export async function readStoredModel(id: ModelId): Promise<{ file: File; meta: ModelMeta } | null> {
  if (typeof navigator === 'undefined' || typeof navigator.storage?.getDirectory !== 'function') return null;
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(MODEL_DIR);
    const names = modelFiles(id);
    const meta = JSON.parse(await (await (await dir.getFileHandle(names.meta)).getFile()).text()) as ModelMeta;
    const file = await (await dir.getFileHandle(names.data)).getFile();
    return file.size === meta.size ? { file, meta } : null;
  } catch {
    return null;
  }
}
