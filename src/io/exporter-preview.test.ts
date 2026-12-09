import { afterEach, describe, expect, it, vi } from 'vitest';
import { isStandaloneDisplay, openBlankPreviewTab, openPdfPreviewInTab } from './exporter';

describe('PDF preview helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('detects standalone / PWA display mode', () => {
    vi.stubGlobal('window', {
      navigator: { standalone: true },
      matchMedia: () => ({ matches: false }),
    });
    expect(isStandaloneDisplay()).toBe(true);

    vi.stubGlobal('window', {
      navigator: {},
      matchMedia: (q: string) => ({ matches: q.includes('standalone') }),
    });
    expect(isStandaloneDisplay()).toBe(true);
  });

  it('does not open a blank tab in standalone mode', () => {
    const open = vi.fn();
    vi.stubGlobal('window', {
      navigator: { standalone: true },
      matchMedia: () => ({ matches: true }),
      open,
    });
    expect(openBlankPreviewTab()).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });

  it('openPdfPreviewInTab returns false when window.open is blocked', () => {
    const revoke = vi.fn();
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:mock-pdf',
      revokeObjectURL: revoke,
    });
    vi.stubGlobal('window', {
      navigator: {},
      matchMedia: () => ({ matches: false }),
      open: () => null,
    });
    expect(openPdfPreviewInTab(new Uint8Array([1, 2, 3]))).toBe(false);
    expect(revoke).toHaveBeenCalledWith('blob:mock-pdf');
  });
});
