// Modelos de IA que la app sabe usar. Ninguno viaja con la app: se descargan solo si la
// persona lo acepta (o se cargan desde su disco) y se guardan en el sistema de archivos
// privado del navegador (OPFS). Licencias revisadas el 2026-11-07 (LaMa) y el 2026-11-12
// (Swin2SR e IS-Net); detalle en CONSTRUCCION.md.

export type ModelId = 'lama' | 'swin2sr-x4' | 'isnet';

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

export const MODELS: readonly ModelInfo[] = [LAMA_MODEL, SWIN2SR_MODEL, ISNET_MODEL];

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
