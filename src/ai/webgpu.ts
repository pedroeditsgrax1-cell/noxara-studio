// Si el navegador dice tener WebGPU (sin pedir el adaptador: solo para elegir qué estimación de
// tiempo se enseña; el Worker comprueba de verdad al abrir el modelo).
export function hasWebGpuSync(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator;
}
