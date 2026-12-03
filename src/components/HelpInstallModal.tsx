import { CheckCircle2, Share, Smartphone, WifiOff, X } from 'lucide-react';
import type { PwaState } from '../hooks/usePwa';

interface HelpInstallModalProps {
  open: boolean;
  onClose: () => void;
  pwa: PwaState;
}

export function HelpInstallModal({ open, onClose, pwa }: HelpInstallModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 text-[#0f294a]" />
            <h2 className="text-lg font-bold text-slate-900">
              Instalace na iPad a 100% offline provoz
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6 text-sm text-slate-700">
          <div className="flex flex-wrap gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                pwa.offlineReady
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {pwa.offlineReady
                ? 'Offline cache připravena (včetně fontů PDF)'
                : 'Offline cache se inicializuje…'}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                pwa.isStandalone
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {pwa.isStandalone
                ? 'Spuštěno z ikony na ploše (standalone)'
                : 'Otevřeno v běžné záložce prohlížeče'}
            </span>
          </div>

          <section className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
            <h3 className="mb-2 font-bold text-[#0f294a]">
              Postup instalace na plochu iPadu (Safari)
            </h3>
            <ol className="list-decimal space-y-1.5 pl-5">
              <li>
                Otevřete tuto aplikaci v prohlížeči <strong>Safari</strong> při připojení k Wi-Fi a počkejte na zelený štítek <strong>„Offline připraveno“</strong>.
              </li>
              <li>
                Klepněte v horní liště Safari na ikonu <strong>Sdílet</strong>{' '}
                <Share className="inline h-4 w-4 text-blue-700" /> (čtvereček se šipkou nahoru).
              </li>
              <li>
                Zvolte <strong>„Přidat na plochu“</strong> a potvrďte <strong>Přidat</strong>.
              </li>
              <li>
                Dále aplikaci vždy spouštějte z nové ikony <strong>Fyzotesty</strong> na ploše (chrání uložená data před 7denním promazáním Safari ITP a využívá celou obrazovku).
              </li>
            </ol>
          </section>

          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="mb-2 flex items-center gap-2 font-bold text-slate-900">
              <WifiOff className="h-4 w-4 text-slate-700" />
              Doporučený test před odchodem do terénu
            </h3>
            <ol className="list-decimal space-y-1.5 pl-5">
              <li>Zavřete aplikaci i Safari (gestem nahoru v přepínači aplikací).</li>
              <li>Zapněte na iPadu <strong>Režim letadlo</strong> (vypnuté Wi-Fi i data).</li>
              <li>Spusťte aplikaci z ikony na ploše – musí okamžitě naběhnout.</li>
              <li>Po skončení měření vždy uložte <strong>Kompletní balíček (ZIP)</strong> nebo <strong>JSON zálohu</strong> do aplikace <em>Soubory</em>.</li>
            </ol>
          </section>

          <section className="space-y-1 text-xs text-slate-500">
            <p>
              <strong>Soukromí a nulový server:</strong> Všechny údaje uchazečů, výkony i vygenerovaná PDF osvědčení se zpracovávají a ukládají výhradně lokálně v paměti tohoto zařízení (IndexedDB). Žádná data neopouštějí iPad.
            </p>
          </section>
        </div>

        <div className="flex justify-end border-t border-slate-200 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl bg-[#0f294a] px-5 text-sm font-semibold text-white hover:bg-[#173a66]"
          >
            Rozumím
          </button>
        </div>
      </div>
    </div>
  );
}
