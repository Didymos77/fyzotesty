export interface PdfFontBundle {
  serifRegular: Uint8Array;
  serifBold: Uint8Array;
  sansRegular: Uint8Array;
  sansBold: Uint8Array;
}

let cachedBundle: PdfFontBundle | null = null;
let customFontLoader: (() => Promise<PdfFontBundle>) | null = null;

/**
 * Allows Node-based tests to inject font buffers from disk without fetch().
 */
export function setCustomFontLoader(loader: (() => Promise<PdfFontBundle>) | null): void {
  customFontLoader = loader;
  cachedBundle = null;
}

async function fetchFontBytes(relativePath: string): Promise<Uint8Array> {
  const res = await fetch(relativePath, { cache: 'force-cache' });
  if (!res.ok) {
    throw new Error(`Nepodařilo se načíst lokální PDF font: ${relativePath} (${res.status})`);
  }
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

export async function loadPdfFonts(): Promise<PdfFontBundle> {
  if (cachedBundle) return cachedBundle;
  if (customFontLoader) {
    cachedBundle = await customFontLoader();
    return cachedBundle;
  }

  const [serifRegular, serifBold, sansRegular, sansBold] = await Promise.all([
    fetchFontBytes('./fonts/LiberationSerif-Regular.ttf'),
    fetchFontBytes('./fonts/LiberationSerif-Bold.ttf'),
    fetchFontBytes('./fonts/LiberationSans-Regular.ttf'),
    fetchFontBytes('./fonts/LiberationSans-Bold.ttf'),
  ]);

  cachedBundle = { serifRegular, serifBold, sansRegular, sansBold };
  return cachedBundle;
}
