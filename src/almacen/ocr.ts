// Leer el texto de una foto en el propio móvil (Tesseract.js, gratis, sin IA y sin que la foto salga del móvil), como la app vieja.
// Antes se pasa la foto a blanco y negro con un umbral por zonas: con sombras y papel gris lee mucho mejor.
const OCR_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
type Tesseract = { recognize: (img: HTMLCanvasElement, idioma: string, o?: { logger?: (m: { status?: string; progress?: number }) => void }) => Promise<{ data?: { text?: string } }> };
let cargando: Promise<Tesseract> | null = null;
function cargarOCR(): Promise<Tesseract> {
  const w = window as unknown as { Tesseract?: Tesseract };
  if (w.Tesseract) return Promise.resolve(w.Tesseract);
  if (!cargando) cargando = new Promise((ok, mal) => {
    const s = document.createElement('script'); s.src = OCR_URL;
    s.onload = () => ok(w.Tesseract!);
    s.onerror = () => { cargando = null; mal(new Error('No se ha podido cargar el lector (¿sin conexión?)')); };
    document.head.appendChild(s);
  });
  return cargando;
}
function prepararFoto(f: File): Promise<HTMLCanvasElement> {
  return new Promise((ok, mal) => {
    const img = new Image(), u = URL.createObjectURL(f);
    img.onload = () => {
      const w0 = img.naturalWidth, h0 = img.naturalHeight, k = Math.min(2.2, 2200 / Math.max(w0, h0));
      const c = document.createElement('canvas'), W = (c.width = Math.round(w0 * k)), H = (c.height = Math.round(h0 * k));
      const x = c.getContext('2d')!; x.drawImage(img, 0, 0, W, H);
      try {
        const d = x.getImageData(0, 0, W, H), p = d.data, g = new Float32Array(W * H), I = new Float64Array((W + 1) * (H + 1));
        for (let i = 0, j = 0; i < p.length; i += 4, j++) g[j] = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
        for (let yy = 0; yy < H; yy++) { let fila = 0; for (let xx = 0; xx < W; xx++) { fila += g[yy * W + xx]; I[(yy + 1) * (W + 1) + xx + 1] = I[yy * (W + 1) + xx + 1] + fila; } }
        const r = Math.max(8, Math.round(Math.max(W, H) / 80));
        for (let yy = 0; yy < H; yy++) {
          const y0 = Math.max(0, yy - r), y1 = Math.min(H, yy + r + 1);
          for (let xx = 0; xx < W; xx++) {
            const x0 = Math.max(0, xx - r), x1 = Math.min(W, xx + r + 1);
            const s = I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0], m = s / ((y1 - y0) * (x1 - x0));
            const v = g[yy * W + xx] > m - 12 ? 255 : 0, o = (yy * W + xx) * 4; p[o] = p[o + 1] = p[o + 2] = v; p[o + 3] = 255;
          }
        }
        x.putImageData(d, 0, 0);
      } catch { /* si no se puede, se lee la foto tal cual */ }
      URL.revokeObjectURL(u); ok(c);
    };
    img.onerror = () => { URL.revokeObjectURL(u); mal(new Error('No se ha podido abrir la foto')); };
    img.src = u;
  });
}
/** El texto de la foto. En las pruebas, window.__OCR_MOCK hace de lector. */
export async function leerFoto(f: File, progreso?: (t: string) => void): Promise<string> {
  const mock = (window as unknown as { __OCR_MOCK?: string }).__OCR_MOCK;
  if (mock != null) return mock;
  progreso?.('Preparando el lector…');
  const [T, c] = await Promise.all([cargarOCR(), prepararFoto(f)]);
  const r = await T.recognize(c, 'spa', { logger: (m) => progreso?.(m.status === 'recognizing text' ? `Leyendo… ${Math.round((m.progress ?? 0) * 100)} %` : 'Preparando el lector…') });
  return r?.data?.text ?? '';
}
