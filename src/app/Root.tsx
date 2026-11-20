// Raíz común a todas las pantallas: datos, avisos y diálogos.
import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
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
      <TaskProgress />
      <DialogHost />
      <Tooltips />
    </>
  );
}
