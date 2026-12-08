// Código QR propio (versión 1.2.2): de un enlace, texto, WhatsApp, WiFi, correo o teléfono, con
// estilos (puntos, esquinas redondas, colores) y una imagen o logo al centro. Se inserta como
// dibujo vectorial: nítido a cualquier tamaño y listo para imprimir.
import { ImagePlus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { encodeQr, QrTooLongError, type QrLevel } from '../../core/qr/encode';
import { QR_DEFAULT_LOOK, qrParts, qrText, type QrContent, type QrEyeStyle, type QrLook, type QrModuleStyle } from '../../core/qr/vector';
import { assetRef } from '../../core/document/model';
import { contrast } from '../../theme/color';
import { insertQrCode } from '../../state/editor/actions';
import { toastSuccess } from '../../state/toasts';
import { listLibraryAssets } from '../../storage/assets';
import type { AssetRecord } from '../../storage/types';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { SelectField, TextField, Toggle } from '../../ui/Field';
import { ColorField } from '../editor/panels/fields';
import { importFiles } from '../library/actions';
import { useQr } from './state';

type Kind = QrContent['kind'];

const COPY = {
  title: 'Código QR',
  lead: 'Escribe a dónde lleva tu código. Se crea aquí mismo, sin servicios de internet, y no caduca.',
  kinds: { link: 'Enlace', text: 'Texto', whatsapp: 'WhatsApp', wifi: 'WiFi', email: 'Correo', phone: 'Teléfono' } satisfies Record<Kind, string>,
  url: 'Enlace (tu página, Instagram, TikTok, Facebook…)',
  urlHint: 'Por ejemplo: instagram.com/tumarca',
  text: 'Texto',
  phone: 'Número con lada del país (México: 52)',
  message: 'Mensaje que se escribe solo (opcional)',
  ssid: 'Nombre de la red WiFi',
  password: 'Contraseña (vacía si es abierta)',
  hidden: 'La red está oculta',
  email: 'Correo',
  subject: 'Asunto (opcional)',
  style: 'Estilo',
  modules: 'Puntos del código',
  moduleOptions: { square: 'Cuadros', dots: 'Círculos', rounded: 'Redondeados' } satisfies Record<QrModuleStyle, string>,
  eyes: 'Esquinas',
  eyeOptions: { square: 'Cuadradas', rounded: 'Redondeadas', circle: 'Círculos' } satisfies Record<QrEyeStyle, string>,
  color: 'Color',
  eyeColor: 'Color de las esquinas',
  background: 'Fondo',
  transparent: 'Fondo transparente',
  transparentHint: 'Solo si lo pones sobre un color claro y liso.',
  logo: 'Imagen o logo al centro',
  logoHint: 'Se agranda la corrección de errores para que se siga leyendo con el logo encima.',
  logoNone: 'Sin imagen',
  upload: 'Subir imagen',
  backing: 'Recuadro detrás del logo',
  preview: 'Vista previa del código',
  empty: 'Escribe el contenido para ver tu código.',
  tooLong: 'Es demasiado texto para un código QR. Acórtalo (por ejemplo, usa un enlace).',
  lowContrast: 'Poco contraste entre el código y el fondo: muchos celulares no lo van a leer. Usa un color oscuro sobre uno claro.',
  fancy: 'Las esquinas redondas o en círculo son más decorativas: escanéalo con tu celular antes de imprimir.',
  insert: 'Poner en el diseño',
  cancel: 'Cancelar',
  done: 'Código QR agregado. Pruébalo con la cámara de tu celular.',
  name: (kind: Kind) => `Código QR (${COPY.kinds[kind].toLowerCase()})`,
};

const empty: Record<Kind, QrContent> = {
  link: { kind: 'link', url: '' },
  text: { kind: 'text', text: '' },
  whatsapp: { kind: 'whatsapp', phone: '', message: '' },
  wifi: { kind: 'wifi', ssid: '', password: '', hidden: false },
  email: { kind: 'email', to: '', subject: '' },
  phone: { kind: 'phone', phone: '' },
};

function ContentFields({ content, onChange }: { content: QrContent; onChange: (content: QrContent) => void }) {
  switch (content.kind) {
    case 'link':
      return <TextField label={COPY.url} hint={COPY.urlHint} value={content.url} inputMode="url" autoFocus onChange={(event) => onChange({ ...content, url: event.target.value })} />;
    case 'text':
      return (
        <label className="grid gap-1.5 text-xs font-medium text-muted">
          {COPY.text}
          <textarea className="min-h-20 w-full border border-control bg-field p-2 text-sm text-content" value={content.text} autoFocus onChange={(event) => onChange({ ...content, text: event.target.value })} />
        </label>
      );
    case 'whatsapp':
      return (
        <>
          <TextField label={COPY.phone} value={content.phone} inputMode="tel" autoFocus onChange={(event) => onChange({ ...content, phone: event.target.value })} />
          <TextField label={COPY.message} value={content.message} onChange={(event) => onChange({ ...content, message: event.target.value })} />
        </>
      );
    case 'wifi':
      return (
        <>
          <TextField label={COPY.ssid} value={content.ssid} autoFocus onChange={(event) => onChange({ ...content, ssid: event.target.value })} />
          <TextField label={COPY.password} value={content.password} onChange={(event) => onChange({ ...content, password: event.target.value })} />
          <Toggle label={COPY.hidden} checked={content.hidden} onChange={(hidden) => onChange({ ...content, hidden })} />
        </>
      );
    case 'email':
      return (
        <>
          <TextField label={COPY.email} value={content.to} inputMode="email" autoFocus onChange={(event) => onChange({ ...content, to: event.target.value })} />
          <TextField label={COPY.subject} value={content.subject} onChange={(event) => onChange({ ...content, subject: event.target.value })} />
        </>
      );
    case 'phone':
      return <TextField label={COPY.phone} value={content.phone} inputMode="tel" autoFocus onChange={(event) => onChange({ ...content, phone: event.target.value })} />;
  }
}

export default function QrDialog() {
  const close = () => useQr.setState({ open: false });
  const [content, setContent] = useState<QrContent>(empty.link);
  const [look, setLook] = useState<QrLook>(QR_DEFAULT_LOOK);
  const [images, setImages] = useState<AssetRecord[]>([]);
  const [logoId, setLogoId] = useState('');
  const [backing, setBacking] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void listLibraryAssets().then((assets) => setImages(assets.filter((asset) => asset.type.startsWith('image/'))));
  }, []);

  const logo = images.find((asset) => asset.id === logoId) ?? null;
  const text = qrText(content);
  const level: QrLevel = logo ? 'H' : 'M';
  const result = useMemo(() => {
    if (!text) return null;
    try {
      return { vector: qrParts(encodeQr(text, level), look), error: null };
    } catch (error) {
      return { vector: null, error: error instanceof QrTooLongError ? COPY.tooLong : String(error) };
    }
  }, [text, level, look]);
  const vector = result?.vector ?? null;
  const background = look.background;
  const lowContrast = background !== null && Math.min(contrast(look.color.slice(0, 7), background.slice(0, 7)), contrast((look.eyeColor ?? look.color).slice(0, 7), background.slice(0, 7))) < 3;
  const logoUrl = useMemo(() => (logo ? URL.createObjectURL(logo.blob) : null), [logo]);
  useEffect(() => () => {
    if (logoUrl) URL.revokeObjectURL(logoUrl);
  }, [logoUrl]);

  const upload = async (file: File) => {
    const [asset] = await importFiles([file]);
    if (!asset || !asset.type.startsWith('image/')) return;
    setImages((list) => [asset, ...list.filter((entry) => entry.id !== asset.id)]);
    setLogoId(asset.id);
  };

  const insert = () => {
    if (!vector) return;
    const aspect = logo?.width && logo.height ? logo.width / logo.height : 1;
    insertQrCode(vector, COPY.name(content.kind), logo ? { src: assetRef(logo.id), aspect, backing: backing ? (background ?? QR_DEFAULT_LOOK.background) : null } : undefined);
    toastSuccess(COPY.done);
    close();
  };

  const setKind = (kind: Kind) => setContent(content.kind === kind ? content : empty[kind]);
  const previewLogo = vector && logoUrl ? 0.22 * vector.viewWidth : 0;

  return (
    <Dialog
      title={COPY.title}
      onClose={close}
      wide
      footer={
        <>
          <Button onClick={close}>{COPY.cancel}</Button>
          <Button variant="primary" disabled={!vector} onClick={insert}>
            {COPY.insert}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 text-sm md:grid-cols-[1fr_15rem]">
        <div className="grid content-start gap-3">
          <p className="text-muted">{COPY.lead}</p>
          <div className="flex flex-wrap gap-1" role="group" aria-label={COPY.title}>
            {(Object.keys(COPY.kinds) as Kind[]).map((kind) => (
              <button key={kind} type="button" className="chip" aria-pressed={content.kind === kind} onClick={() => setKind(kind)}>
                {COPY.kinds[kind]}
              </button>
            ))}
          </div>
          <ContentFields content={content} onChange={setContent} />

          <p className="mt-2 text-xs font-semibold">{COPY.style}</p>
          <div className="grid grid-cols-2 gap-2">
            <SelectField label={COPY.modules} value={look.modules} onChange={(event) => setLook({ ...look, modules: event.target.value as QrModuleStyle })}>
              {(Object.keys(COPY.moduleOptions) as QrModuleStyle[]).map((value) => (
                <option key={value} value={value}>
                  {COPY.moduleOptions[value]}
                </option>
              ))}
            </SelectField>
            <SelectField label={COPY.eyes} value={look.eyes} onChange={(event) => setLook({ ...look, eyes: event.target.value as QrEyeStyle })}>
              {(Object.keys(COPY.eyeOptions) as QrEyeStyle[]).map((value) => (
                <option key={value} value={value}>
                  {COPY.eyeOptions[value]}
                </option>
              ))}
            </SelectField>
            <ColorField label={COPY.color} value={look.color} disabled={false} onChange={(color) => setLook({ ...look, color })} />
            <ColorField label={COPY.eyeColor} value={look.eyeColor ?? look.color} disabled={false} onChange={(eyeColor) => setLook({ ...look, eyeColor })} />
            {background !== null && <ColorField label={COPY.background} value={background} disabled={false} onChange={(color) => setLook({ ...look, background: color })} />}
          </div>
          <Toggle
            label={COPY.transparent}
            hint={COPY.transparentHint}
            checked={background === null}
            onChange={(transparent) => setLook({ ...look, background: transparent ? null : QR_DEFAULT_LOOK.background })}
          />

          <p className="mt-2 text-xs font-semibold">{COPY.logo}</p>
          <div className="flex flex-wrap items-end gap-2">
            <SelectField label={COPY.logo} hideLabel value={logoId} onChange={(event) => setLogoId(event.target.value)} className="min-w-40 flex-1">
              <option value="">{COPY.logoNone}</option>
              {images.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.name}
                </option>
              ))}
            </SelectField>
            <Button onClick={() => fileRef.current?.click()}>
              <ImagePlus size={15} aria-hidden />
              {COPY.upload}
            </Button>
            {logo && (
              <Button onClick={() => setLogoId('')} aria-label={COPY.logoNone}>
                <X size={15} aria-hidden />
              </Button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void upload(file);
              }}
            />
          </div>
          {logo && (
            <>
              <p className="text-xs text-muted">{COPY.logoHint}</p>
              <Toggle label={COPY.backing} checked={backing} onChange={setBacking} />
            </>
          )}
        </div>

        <div className="grid content-start gap-2">
          <div className="grid aspect-square place-items-center border border-line bg-raised p-2" aria-label={COPY.preview} role="img">
            {vector ? (
              <svg viewBox={`0 0 ${vector.viewWidth} ${vector.viewHeight}`} className="size-full" aria-hidden>
                {vector.parts.map((part, index) => (
                  <path key={index} d={part.d} fill={part.fill ?? 'none'} fillRule={part.fillRule} />
                ))}
                {logoUrl && previewLogo > 0 && (
                  <>
                    {backing && (
                      <rect
                        x={(vector.viewWidth - previewLogo) / 2 - 0.8}
                        y={(vector.viewHeight - previewLogo) / 2 - 0.8}
                        width={previewLogo + 1.6}
                        height={previewLogo + 1.6}
                        rx={0.8}
                        fill={background ?? QR_DEFAULT_LOOK.background ?? undefined}
                      />
                    )}
                    <image href={logoUrl} x={(vector.viewWidth - previewLogo) / 2} y={(vector.viewHeight - previewLogo) / 2} width={previewLogo} height={previewLogo} preserveAspectRatio="xMidYMid meet" />
                  </>
                )}
              </svg>
            ) : (
              <p className="p-3 text-center text-xs text-muted">{result?.error ?? COPY.empty}</p>
            )}
          </div>
          {lowContrast && <p className="text-xs text-soft">{COPY.lowContrast}</p>}
          {look.eyes !== 'square' && <p className="text-xs text-muted">{COPY.fancy}</p>}
          {text && <p className="break-all text-xs text-muted">{text}</p>}
        </div>
      </div>
    </Dialog>
  );
}

