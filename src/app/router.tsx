import type { RouteObject } from 'react-router-dom';
import { CreatePage } from '../features/projects/CreatePage';
import { EditorPage } from '../features/editor/EditorPage';
import { HomePage } from '../features/home/HomePage';
import { LobbyPage } from '../features/lobby/LobbyPage';
import { LibraryPage } from '../features/library/LibraryPage';
import { ProjectsPage } from '../features/projects/ProjectsPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { TemplatesPage } from '../features/templates/TemplatesPage';
import { ToolsPage } from '../features/tools/ToolsPage';
import { TrashPage } from '../features/trash/TrashPage';
import { CrashScreen, NotFoundPage, RouteLoading } from './Fallbacks';
import { Root } from './Root';
import { Shell } from './Shell';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <Root />,
    errorElement: <CrashScreen />,
    children: [
      // El editor va a pantalla completa, fuera del marco con la navegación.
      { path: 'proyecto/:id', element: <EditorPage /> },
      // Versión 1.2.3: Excel y Word de Oficina, a pantalla completa y descargados al abrirlos.
      {
        path: 'hoja/:id',
        hydrateFallbackElement: <RouteLoading />,
        lazy: () => import('../features/office/sheet/SheetPage').then((module) => ({ Component: module.SheetPage })),
      },
      {
        path: 'documento/:id',
        hydrateFallbackElement: <RouteLoading />,
        lazy: () => import('../features/office/doc/DocPage').then((module) => ({ Component: module.DocPage })),
      },
      // Versión 1.2.3: menú principal (los cuatro modos), también a pantalla completa.
      { index: true, element: <LobbyPage /> },
      {
        element: <Shell />,
        children: [
          { path: 'inicio', element: <HomePage /> },
          { path: 'nuevo', element: <CreatePage /> },
          { path: 'proyectos', element: <ProjectsPage /> },
          { path: 'plantillas', element: <TemplatesPage /> },
          { path: 'biblioteca', element: <LibraryPage /> },
          { path: 'herramientas', element: <ToolsPage /> },
          // «Mejorar y ampliar» se descarga al abrirla (Etapa 6).
          {
            path: 'herramientas/ampliar',
            hydrateFallbackElement: <RouteLoading />,
            lazy: () => import('../features/upscale/UpscalePage').then((module) => ({ Component: module.UpscalePage })),
          },
          // Herramientas IA (Etapa 7): el apartado y sus dos pantallas se descargan al abrirlas.
          {
            path: 'herramientas/ia',
            hydrateFallbackElement: <RouteLoading />,
            lazy: () => import('../features/ai/AiToolsPage').then((module) => ({ Component: module.AiToolsPage })),
          },
          {
            path: 'herramientas/ia/quitar-fondo',
            hydrateFallbackElement: <RouteLoading />,
            lazy: () => import('../features/matte/MattePage').then((module) => ({ Component: module.MattePage })),
          },
          {
            path: 'herramientas/ia/expandir',
            hydrateFallbackElement: <RouteLoading />,
            lazy: () => import('../features/expand/ExpandPage').then((module) => ({ Component: module.ExpandPage })),
          },
          {
            path: 'pedidos',
            hydrateFallbackElement: <RouteLoading />,
            lazy: () => import('../features/orders/OrdersPage').then((module) => ({ Component: module.OrdersPage })),
          },
          { path: 'papelera', element: <TrashPage /> },
          { path: 'configuracion', element: <SettingsPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
