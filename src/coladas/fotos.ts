// Coladas: las fotos de los albaranes. Las nuevas van al almacén de archivos «coladas» (<unidad de trabajo>/albaranes/<archivo>);
// las de la vieja están en «albaranes» (de la vieja; solo se ven las que tiene algún apunte de Coladas).
import { supabase } from '../nucleo/supabase';

/** Foto del móvil → JPEG de hasta 1800 px (para que suba rápido y se lea bien). */
export function fotoAJpeg(f: File): Promise<Blob> {
  return new Promise((ok, mal) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1800 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
      c.toBlob((b) => (b ? ok(b) : mal(new Error('No se ha podido leer la foto'))), 'image/jpeg', 0.8);
    };
    img.onerror = () => { URL.revokeObjectURL(img.src); ok(f); };
    img.src = URL.createObjectURL(f);
  });
}
/** Sube la foto de un albarán y devuelve su ruta (lo que se guarda en el apunte). */
export async function subirFoto(emp: string, f: File) {
  const b = await fotoAJpeg(f);
  const ruta = `${emp}/albaranes/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from('coladas').upload(ruta, b, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  return ruta;
}
const urls = new Map<string, string>();
/** Enlace (firmado, para un rato) de la foto de un apunte: las nuevas llevan «/» en la ruta; las de la vieja, no. */
export async function urlFoto(ft: string) {
  const ya = urls.get(ft); if (ya) return ya;
  const { data } = await supabase.storage.from(ft.includes('/') ? 'coladas' : 'albaranes').createSignedUrl(ft, 3600);
  if (data?.signedUrl) urls.set(ft, data.signedUrl);
  return data?.signedUrl ?? null;
}
