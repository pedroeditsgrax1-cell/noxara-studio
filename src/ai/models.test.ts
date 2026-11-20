// Registro de modelos: cada uno apunta a una revisión fija, con tamaño y huella, y licencia permisiva.
import { describe, expect, it } from 'vitest';
import { MODELS, modelFiles } from './models';

describe('modelos de IA', () => {
  it('cada modelo tiene dirección con revisión fija, tamaño, SHA-256 y licencia Apache-2.0', () => {
    for (const model of MODELS) {
      expect(model.url).toMatch(/^https:\/\/huggingface\.co\/[\w.-]+\/[\w.-]+\/resolve\/[0-9a-f]{40}\/[\w./-]+\.onnx$/);
      expect(model.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(model.size).toBeGreaterThan(1_000_000);
      expect(model.license).toBe('Apache-2.0');
    }
  });

  it('cada modelo se guarda en archivos propios: borrar uno no toca al otro', () => {
    const files = MODELS.flatMap((model) => Object.values(modelFiles(model.id)));
    expect(new Set(files).size).toBe(files.length);
    expect(new Set(MODELS.map((model) => model.id)).size).toBe(MODELS.length);
  });
});
