/** Nombre de archivo válido en cualquier sistema, con la medida: `foto-2048x2048.png`. */
export function resultFileName(name: string, width: number, height: number): string {
  const base = name
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 80);
  return `${base || 'imagen'}-${width}x${height}.png`;
}
