// Textos del asistente y del buzón de quejas y sugerencias (mejora, bloque 8), en español de México.
// El contenido de la ayuda (artículos y recorridos) vive en `src/assistant/`, que se descarga al abrir
// el asistente.
import type { FeedbackKind, FeedbackProblem } from '../core/feedback';

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

export const asistente = {
  // ---- Botón y panel ----
  button: 'Ayuda',
  buttonWithTip: 'Ayuda (hay una sugerencia para esta pantalla)',
  shortcutHint: 'F1',
  title: '¿En qué te ayudo?',
  lead: 'Pregunta con tus palabras, sigue un recorrido o escríbenos. Funciona sin conexión.',
  close: 'Cerrar el asistente',
  tabsLabel: 'Secciones del asistente',
  tabs: { ask: 'Preguntar', tours: 'Recorridos', inbox: 'Buzón' },
  loading: 'Abriendo la ayuda…',

  // ---- Preguntar ----
  searchLabel: 'Escribe tu pregunta',
  searchPlaceholder: 'Por ejemplo: cómo quito el fondo de una foto',
  searchHint: 'No importan los acentos ni las faltas de ortografía.',
  answerTitle: 'Esto es lo que encontré',
  alsoTitle: 'También te puede servir',
  noAnswerTitle: 'No encontré nada sobre eso en la ayuda',
  noAnswerBody: 'Prueba con otras palabras o mira los temas de abajo. Si crees que falta algo, cuéntanos en el buzón.',
  lowConfidence: 'No estoy seguro de que sea esto. Revisa si te sirve:',
  resultsCount: (count: number) => `${count} ${plural(count, 'resultado', 'resultados')}`,
  noResultsStatus: 'Sin resultados',
  steps: 'Cómo se hace',
  startTour: 'Hacer el recorrido guiado',
  related: 'Relacionado',
  back: 'Volver a la búsqueda',
  openArticle: (title: string) => `Ver «${title}»`,
  browseTitle: 'Temas de la ayuda',
  popularTitle: 'Lo más preguntado',
  onlyHelp: 'Respondo solo con la ayuda de NOXARA. No invento nada ni envío tu pregunta a ningún sitio.',

  // ---- Sugerencias según la pantalla ----
  tipTitle: 'Sugerencia para aquí',
  tipDismiss: 'No volver a mostrar',
  tipDismissed: 'Listo, no volverá a salir. Puedes recuperarla en Configuración.',
  tipAction: 'Ver cómo',
  tipTour: 'Empezar recorrido',

  // ---- Recorridos ----
  toursLead: 'Te señalo los botones reales, paso a paso. Siguiente, Atrás y Salir siempre están a la vista.',
  tourSteps: (count: number) => `${count} ${plural(count, 'paso', 'pasos')}`,
  tourStart: 'Empezar',
  tourLabel: (title: string) => `Recorrido: ${title}`,
  tourProgress: (step: number, total: number) => `Paso ${step} de ${total}`,
  tourNext: 'Siguiente',
  tourBack: 'Atrás',
  tourExit: 'Salir',
  tourDone: 'Terminar',
  tourFinished: 'Recorrido terminado. Puedes repetirlo cuando quieras desde el asistente.',
  tourMissing: 'Este botón no está a la vista en esta pantalla. Puedes seguir con «Siguiente».',
  tourWaiting: 'Cuando llegues ahí, te lo señalo. También puedes seguir con «Siguiente».',
  tourEditorOnly: 'Este paso es dentro del editor. Abre un diseño (o crea uno) y te lo señalo.',

  // ---- Buzón ----
  inboxTitle: 'Buzón de quejas y sugerencias',
  inboxLead: 'Cuéntanos qué te gusta, qué falla o qué te gustaría tener. Lo lee la persona que hace NOXARA.',
  inboxOpen: 'Escribir al buzón',
  kind: 'Tipo',
  kinds: {
    queja: 'Queja',
    sugerencia: 'Sugerencia',
    error: 'Error',
    felicitacion: 'Felicitación',
    otro: 'Otro',
  } satisfies Record<FeedbackKind, string>,
  message: 'Mensaje',
  messagePlaceholder: 'Escribe aquí. Si es un error, cuenta qué hacías y qué pasó.',
  messageCount: (used: number, max: number) => `${used} / ${max}`,
  email: 'Correo (opcional)',
  emailHint: 'Opcional. Solo se usa para responderte sobre este mensaje; no se comparte ni se usa para nada más. Déjalo vacío si no quieres respuesta.',
  deviceTitle: 'Se añadirá a tu mensaje',
  deviceHint: 'La versión de la app y tu navegador ayudan a entender un error. No se envía nada más: ni tus proyectos, ni tus archivos, ni lo que haya en pantalla.',
  privacy: 'Se envía a un formulario de Google de la persona autora de NOXARA.',
  send: 'Enviar',
  sending: 'Enviando…',
  sent: '¡Gracias! Recibimos tu mensaje.',
  sentBody: 'Si dejaste tu correo, te responderemos ahí.',
  queued: 'Sin conexión: tu mensaje quedó guardado en este equipo.',
  queuedBody: 'Se enviará solo en cuanto vuelva la conexión, aunque cierres esta ventana. No tienes que hacer nada más.',
  queuedFailed: 'No se pudo enviar ahora: tu mensaje quedó guardado en este equipo y se enviará solo más tarde.',
  pending: (count: number) => `${count} ${plural(count, 'mensaje pendiente', 'mensajes pendientes')} de enviar: se enviarán al volver la conexión.`,
  flushed: (count: number) => `Se ${plural(count, 'envió tu mensaje pendiente', `enviaron tus ${count} mensajes pendientes`)} del buzón.`,
  another: 'Escribir otro',
  fallback: 'Abrir el formulario en el navegador',
  fallbackHint: 'Si prefieres, o si el envío no funciona, puedes escribir directamente en el formulario.',
  problems: {
    'message-empty': 'Escribe tu mensaje.',
    'message-long': 'El mensaje es demasiado largo.',
    'email-invalid': 'Ese correo no parece válido. Revísalo o déjalo vacío.',
    'email-long': 'El correo es demasiado largo.',
    cooldown: 'Espera un momento antes de enviar otro mensaje.',
    'queue-full': 'Hay demasiados mensajes pendientes de enviar. Espera a tener conexión o usa el formulario en el navegador.',
    'storage': 'No se pudo enviar ni guardar el mensaje en este equipo. Usa el formulario en el navegador.',
  } satisfies Record<FeedbackProblem | 'storage', string>,
  cooldownWait: (seconds: number) => `Podrás enviar otro mensaje en ${seconds} s.`,
  modes: { web: 'web', installed: 'app instalada', desktop: 'app de Windows' },

  // ---- Configuración ----
  settingsTitle: 'Ayuda y sugerencias',
  settingsOpenAssistant: 'Abrir el asistente',
  settingsTips: 'Sugerencias según la pantalla',
  settingsTipsHint: 'El asistente marca con un punto cuando tiene una idea para la pantalla en la que estás.',
  settingsResetTips: 'Volver a mostrar las sugerencias cerradas',
  settingsTipsReset: 'Las sugerencias cerradas volverán a aparecer.',
  settingsNoDismissed: 'No has cerrado ninguna sugerencia',
};
