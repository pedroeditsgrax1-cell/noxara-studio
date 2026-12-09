// Raíz común a todas las pantallas: datos, avisos y diálogos.
import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { AssistantHosts } from '../features/assistant/AssistantButton';
import { OpenFromDesktop } from '../features/desktop/OpenFromDesktop';
import { TermsGate } from '../features/legal/TermsGate';
import { UpdateDialog } from '../features/update/UpdateDialog';
import { startDataSync } from '../state/data';
import { DialogHost } from '../ui/DialogHost';
import { TaskProgress } from '../ui/TaskProgress';
import { Toasts } from '../ui/Toasts';
import { Tooltips } from '../ui/Tooltips';

export function Root() {
  useEffect(() => startDataSync(), []);
  return (
    <>
      <Outlet />
      <Toasts />
      {/* Versión 1.2.5: ventana «Hay una nueva actualización» (antes, un aviso chico abajo). */}
      <UpdateDialog />
      {/* Versión 1.2.5: aceptar los términos la primera vez y si cambian. */}
      <TermsGate />
      <TaskProgress />
      <DialogHost />
      <Tooltips />
      <AssistantHosts />
      <OpenFromDesktop />
    </>
  );
}
