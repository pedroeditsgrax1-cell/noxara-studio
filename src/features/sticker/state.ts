// Objeto al que se le pone contorno de sticker (versión 1.2.2). Aparte del diálogo para
// descargarlo solo al abrirlo.
import { create } from 'zustand';

export const useSticker = create<{ objectId: string | null }>(() => ({ objectId: null }));
export const openSticker = (objectId: string) => useSticker.setState({ objectId });
