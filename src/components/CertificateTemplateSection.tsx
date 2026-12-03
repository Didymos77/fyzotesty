import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, CheckCircle2, FileUp, Trash2 } from 'lucide-react';
import { db, removeCertificateTemplate, saveCertificateTemplate } from '../db/database';
import { buildTemplateAsset } from '../io/certificate-template';
import { CERTIFICATE_TEMPLATE_ID } from '../types/models';

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} kB`;
}

export function CertificateTemplateSection() {
  const template = useLiveQuery(() => db.assets.get(CERTIFICATE_TEMPLATE_ID), []);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const asset = await buildTemplateAsset(file.name, bytes);
      await saveCertificateTemplate(asset);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Šablonu se nepodařilo nahrát.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRemove = async () => {
    if (!window.confirm('Odstranit šablonu osvědčení z tohoto zařízení?')) return;
    await removeCertificateTemplate();
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div>
        <div className="text-xs font-bold uppercase tracking-wide text-slate-600">
          Šablona osvědčení (vyplňovaný formulář s podpisem a razítkem)
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Nahrajte jednou na tomto zařízení (PDF, PNG nebo JPEG, A4 na výšku). Šablona se uloží
          pouze do paměti prohlížeče (IndexedDB), funguje offline a je součástí JSON zálohy termínu.
          Nikdy se neodesílá na server ani do repozitáře. Má to být celý prázdný formulář
          osvědčení (včetně podpisu a razítka); aplikace do něj jen doplní hodnoty uchazeče.
        </p>
      </div>

      {template ? (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Šablona nahrána:</strong> {template.fileName} ({formatSize(template.size)},{' '}
            {template.mimeType === 'application/pdf' ? 'PDF – použita 1. strana' : 'obrázek'})
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Šablona není nahrána.</strong> Osvědčení se vytisknou bez podkladu (bez
            podpisu a razítka). Nahrajte šablonu tlačítkem níže.
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">{error}</div>
      )}

      <div className="flex flex-wrap gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg"
          className="hidden"
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
        >
          <FileUp className="h-4 w-4" />
          {template ? 'Nahradit šablonu' : 'Nahrát šablonu'}
        </button>
        {template && (
          <button
            type="button"
            onClick={() => void handleRemove()}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
            Odstranit
          </button>
        )}
      </div>
    </div>
  );
}
