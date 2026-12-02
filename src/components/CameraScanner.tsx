import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, RefreshCw } from 'lucide-react';
import { Spinner } from './ui';

interface Props {
  onDecoded: (text: string) => void;
  /** Increment to restart scanning after a result was handled. */
  resumeKey: number;
}

const READER_ID = 'qr-camera-reader';

function friendlyError(e: unknown): string {
  const name = (e as { name?: string })?.name ?? '';
  const msg = String((e as { message?: string })?.message ?? e ?? '');
  if (!window.isSecureContext) return 'The camera only works on a secure page (https:// or localhost). See the README for running over HTTPS on a phone.';
  if (name === 'NotAllowedError' || /permission|denied/i.test(msg)) return 'Camera access was blocked. Allow camera access for this site in your browser settings, then try again.';
  if (name === 'NotFoundError' || /no camera|not found/i.test(msg)) return 'No camera was found on this device.';
  if (name === 'NotReadableError' || /in use|could not start/i.test(msg)) return 'The camera is in use by another app. Close it and try again.';
  return msg || 'The camera could not be started.';
}

export function CameraScanner({ onDecoded, resumeKey }: Props) {
  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([]);
  const [cameraId, setCameraId] = useState('');
  const [state, setState] = useState<'idle' | 'starting' | 'running' | 'error'>('idle');
  const [error, setError] = useState('');
  const scanner = useRef<Html5Qrcode | null>(null);
  const callback = useRef(onDecoded);
  callback.current = onDecoded;

  const stop = async () => {
    const s = scanner.current;
    if (s?.isScanning) {
      try {
        await s.stop();
      } catch {
        /* already stopped */
      }
    }
  };

  const start = async (requestedId?: string) => {
    setError('');
    setState('starting');
    try {
      let list = cameras;
      if (!list.length) {
        list = (await Html5Qrcode.getCameras()).map((c, i) => ({ id: c.id, label: c.label || `Camera ${i + 1}` }));
        setCameras(list);
      }
      if (!list.length) throw Object.assign(new Error('No camera found'), { name: 'NotFoundError' });
      const id = requestedId || cameraId || (list.find((c) => /back|rear|environment/i.test(c.label)) ?? list[list.length - 1]).id;
      setCameraId(id);
      await stop();
      if (!scanner.current) scanner.current = new Html5Qrcode(READER_ID, false);
      await scanner.current.start(
        id,
        {
          fps: 10,
          qrbox: (w: number, h: number) => {
            const s = Math.floor(Math.min(w, h) * 0.7);
            return { width: s, height: s };
          },
        },
        (text) => {
          stop().then(() => setState('idle'));
          callback.current(text);
        },
        () => {
          /* no QR in this frame */
        },
      );
      setState('running');
    } catch (e) {
      setState('error');
      setError(friendlyError(e));
    }
  };

  useEffect(() => {
    if (resumeKey > 0) start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeKey]);

  useEffect(
    () => () => {
      const s = scanner.current;
      if (s?.isScanning) s.stop().then(() => s.clear()).catch(() => {});
    },
    [],
  );

  return (
    <div>
      <div className="relative min-h-[280px] overflow-hidden rounded-xl bg-slate-900">
        <div id={READER_ID} className="w-full [&_video]:!w-full [&_video]:object-cover" />
        {state !== 'running' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-slate-300">
            {state === 'starting' ? (
              <>
                <Spinner className="h-8 w-8 text-slate-300" />
                <p className="text-sm">Starting camera…</p>
              </>
            ) : state === 'error' ? (
              <>
                <CameraOff className="h-10 w-10 text-red-300" />
                <p className="max-w-sm text-sm">{error}</p>
                <button className="btn btn-secondary btn-lg" onClick={() => start()}>
                  <RefreshCw className="h-5 w-5" /> Try again
                </button>
              </>
            ) : (
              <>
                <Camera className="h-10 w-10" />
                <p className="text-sm">Point the camera at a product label QR code.</p>
                <button className="btn btn-primary btn-lg" onClick={() => start()}>
                  <Camera className="h-5 w-5" /> Start camera
                </button>
              </>
            )}
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        {cameras.length > 1 && (
          <div className="min-w-[200px] flex-1">
            <label className="label" htmlFor="camera-select">
              Camera
            </label>
            <select
              id="camera-select"
              className="input input-lg"
              value={cameraId}
              onChange={(e) => {
                setCameraId(e.target.value);
                if (state === 'running') start(e.target.value);
              }}
            >
              {cameras.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        )}
        {state === 'running' && (
          <button className="btn btn-secondary btn-lg" onClick={() => stop().then(() => setState('idle'))}>
            <CameraOff className="h-5 w-5" /> Stop camera
          </button>
        )}
      </div>
    </div>
  );
}
