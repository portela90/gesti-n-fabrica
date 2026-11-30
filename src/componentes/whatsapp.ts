// WhatsApp, común a los módulos: se abre el chat con el mensaje ya escrito (gratis, sin ningún servicio).
/** El teléfono para wa.me: solo números, con el 34 si es de 9 cifras. */
export function telWA(t?: string | null) {
  let d = String(t ?? '').replace(/[^0-9+]/g, ''); if (!d) return '';
  if (d.startsWith('+')) d = d.slice(1); else if (d.startsWith('00')) d = d.slice(2); else if (d.length === 9) d = `34${d}`;
  return d;
}
export const waLink = (tel: string | null | undefined, txt: string) => `https://wa.me/${telWA(tel)}?text=${encodeURIComponent(txt)}`;
