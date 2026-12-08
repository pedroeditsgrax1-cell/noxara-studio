// Configuración: conexión con apps de IA por MCP (Claude Desktop, Cursor, VS Code, LM Studio…).
// Los textos viven aquí y no en i18n para que el puente se agregue sin tocar archivos grandes.
import { useState } from 'react';
import { isDesktopApp, RELEASES_URL } from '../../config/links';
import { bridgeEnabled, bridgePort, DEFAULT_BRIDGE_PORT, saveBridgeEnabled, saveBridgePort, useBridge } from '../../bridge/bridge-state';
import { probeConnector, reconnectMcpBridge, startMcpBridge, stopMcpBridge, type ProbeResult } from '../../bridge/mcp-bridge';
import { SectionLabel } from '../../ui/Bits';
import { Button } from '../../ui/Button';
import { TextField, Toggle } from '../../ui/Field';

const COPY = {
  title: 'Conexión con IA (MCP)',
  body:
    'Deja que una app de IA compatible con MCP, como Claude Desktop, cree y edite tus diseños. ' +
    'Todo pasa dentro de tu computadora: Noxara solo habla con el conector instalado en ella.',
  toggle: 'Permitir que una app de IA use Noxara',
  toggleHint: 'Necesitas el conector de Noxara instalado en tu app de IA (archivo noxara.mcpb).',
  status: {
    off: 'Apagado.',
    waiting: 'Buscando el conector…',
    connected: 'Conectado',
    replaced: 'Otra pestaña o ventana de Noxara tiene la conexión.',
  },
  useHere: 'Usar esta pestaña',
  test: 'Probar conexión',
  testing: 'Probando…',
  port: 'Puerto local',
  portHint: `Normalmente ${DEFAULT_BRIDGE_PORT}. Cámbialo solo si también lo cambias en el conector.`,
  portError: 'Escribe un número entre 1024 y 65535.',
  download: 'Descargar el conector (noxara.mcpb) y la app de escritorio',
};

function ProbeMessage({ result }: { result: ProbeResult }) {
  if (result.kind === 'ok') {
    return (
      <p className="text-sm">
        El conector responde{result.app ? ` (${result.app})` : ''}. Conectando…
      </p>
    );
  }
  if (result.kind === 'origin') {
    return (
      <p className="text-sm">
        El conector responde, pero no reconoce esta dirección: <span className="font-medium">{result.origin}</span>. Escríbela en
        «Direcciones extra de Noxara» en la configuración del conector (en Claude Desktop: Configuración → Extensiones → NOXARA
        STUDIO).
      </p>
    );
  }
  return (
    <div className="text-sm">
      <p className="font-medium">No encuentro el conector. Revisa esto:</p>
      <ol className="mt-1 list-decimal pl-5 text-muted">
        <li>Que Claude Desktop (o tu app de IA) esté abierto.</li>
        <li>Que la extensión NOXARA STUDIO esté instalada y encendida (Configuración → Extensiones).</li>
        {!isDesktopApp() && (
          <>
            <li>
              Si el navegador pregunta por la «red local» o los «dispositivos de tu red», pulsa Permitir. En Brave: toca el
              escudo de la barra de direcciones y bájalo para este sitio.
            </li>
            <li>Safari no lo permite. Si sigue sin conectar, usa la app de escritorio de Noxara: ahí no hace falta nada de esto.</li>
          </>
        )}
      </ol>
    </div>
  );
}

export function AiBridgeSection() {
  const status = useBridge((state) => state.status);
  const client = useBridge((state) => state.client);
  const [enabled, setEnabled] = useState(bridgeEnabled);
  const [port, setPort] = useState(() => String(bridgePort()));
  const [portError, setPortError] = useState<string | null>(null);
  const [probe, setProbe] = useState<ProbeResult | null>(null);
  const [probing, setProbing] = useState(false);

  const toggle = (checked: boolean) => {
    saveBridgeEnabled(checked);
    setEnabled(checked);
    setProbe(null);
    if (checked) startMcpBridge();
    else stopMcpBridge();
  };

  const commitPort = () => {
    const value = Number(port);
    if (!Number.isInteger(value) || value < 1024 || value > 65535) {
      setPortError(COPY.portError);
      return;
    }
    setPortError(null);
    if (value === bridgePort()) return;
    saveBridgePort(value);
    if (enabled) reconnectMcpBridge();
  };

  const test = async () => {
    setProbing(true);
    setProbe(await probeConnector());
    setProbing(false);
  };

  const statusText = status === 'connected' ? `${COPY.status.connected}${client ? ` con ${client}` : ''}.` : COPY.status[status];

  return (
    <section className="flex flex-col gap-4" data-guia="ia-mcp">
      <SectionLabel>{COPY.title}</SectionLabel>
      <p className="text-sm">{COPY.body}</p>
      <Toggle label={COPY.toggle} hint={COPY.toggleHint} checked={enabled} onChange={toggle} />
      {enabled && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <span
              aria-hidden
              className={status === 'connected' ? 'size-2.5 rounded-full bg-accent' : 'size-2.5 rounded-full border border-control'}
            />
            <p className="text-sm" role="status">
              {statusText}
            </p>
            {status === 'replaced' && <Button onClick={reconnectMcpBridge}>{COPY.useHere}</Button>}
            {status !== 'connected' && (
              <Button onClick={() => void test()} disabled={probing}>
                {probing ? COPY.testing : COPY.test}
              </Button>
            )}
          </div>
          {probe && status !== 'connected' && <ProbeMessage result={probe} />}
          <TextField
            label={COPY.port}
            hint={COPY.portHint}
            error={portError}
            inputMode="numeric"
            className="max-w-xs"
            value={port}
            onChange={(event) => setPort(event.target.value)}
            onBlur={commitPort}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitPort();
            }}
          />
        </>
      )}
      <a href={RELEASES_URL} target="_blank" rel="noopener" className="text-xs text-muted underline hover:text-content">
        {COPY.download}
      </a>
    </section>
  );
}
