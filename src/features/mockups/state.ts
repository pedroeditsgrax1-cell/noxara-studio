// ¿Está abierto «Crear mockup»? (versión 1.2.2). Aparte para descargar el diálogo solo al abrirlo.
import { create } from 'zustand';

export const useMockup = create<{ open: boolean }>(() => ({ open: false }));
export const openMockup = () => useMockup.setState({ open: true });
