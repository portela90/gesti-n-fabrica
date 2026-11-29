// Función de servidor «almacen-contador»: lee la foto de un contador (aceite, glicol, agua…) con la IA gratuita de Cloudflare
// Workers AI y devuelve el número para que la persona lo compruebe antes de guardar (decidido por Cristian el 29/11; como
// «leer-contador» de la app vieja, pero con los permisos de la app nueva).
//  · Solo para quien puede apuntar en el Almacén (lo comprueba almacen.contador_para_foto con la sesión de quien llama).
//  · La pista de cada contador («mecánico, lee solo la fila TOTALE»…) es una fila (almacen.contadores.pista), no está aquí.
//  · Si lo leído no cuadra con la última lectura (igual o algo mayor), prueba con otro modelo gratuito.
// Secretos (ya puestos en Supabase por la app vieja): CF_ACCOUNT_ID y CF_AI_TOKEN. Modelo cambiable con CF_MODELO_CONTADOR.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const responde = (cuerpo: unknown, estado = 200) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...CORS, 'Content-Type': 'application/json' } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MODELO2 = '@cf/meta/llama-4-scout-17b-16e-instruct';
const fmtN = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

const instrucciones = (pista: string, unidad: string, prev: number | null) => `${pista || 'Es un contador. Lee el número total que marca.'}
${prev != null ? `La última lectura de este mismo contador fue ${fmtN(prev)} ${unidad}. El número de ahora tiene que ser igual o algo mayor que ese, con las mismas cifras delante: úsalo para saber cuántas cifras tiene, dónde va la coma y para decidir las cifras que no se vean claras, pero escribe lo que marca el contador, no te lo inventes.\n` : ''}Responde SOLO con un JSON, sin texto alrededor: {"lectura": "<las cifras tal como las ves, con punto decimal si lo hay; sin espacios ni separadores de miles>", "dudosas": <número de cifras que no se ven claras>, "seguro": <true si estás seguro de todas las cifras>}.
Si no ves el contador o no se puede leer, responde {"lectura": null, "dudosas": 0, "seguro": false}.`;

/** ¿Tiene sentido frente a la última lectura? (igual o mayor, sin un salto enorme) */
const cuadra = (v: number | null, prev: number | null) => v != null && Number.isFinite(v) && (prev == null || (v >= prev - 1 && v <= prev + Math.max(prev * 0.05, 3000)));
/** A los contadores digitales a veces se les escapa la coma: sale 10 veces más. */
function ajusta(r: { lectura: string | null; valor: number | null }, prev: number | null) {
  if (r.valor != null && prev != null && !cuadra(r.valor, prev) && !/[.]/.test(r.lectura || '') && cuadra(r.valor / 10, prev)) r.valor = Math.round(r.valor) / 10;
  return r;
}

async function leer(img: string, texto: string, modeloForzado = '') {
  const cuenta = (Deno.env.get('CF_ACCOUNT_ID') || '').trim(), token = (Deno.env.get('CF_AI_TOKEN') || '').trim();
  if (!cuenta || !token) return { error: 'Faltan los secretos CF_ACCOUNT_ID o CF_AI_TOKEN en Supabase (Edge Functions → Secrets).' };
  if (!/^[A-Za-z0-9_\-]{20,200}$/.test(token) || !/^[a-f0-9]{32}$/.test(cuenta)) return { error: 'Los secretos de Cloudflare no tienen el formato correcto.' };
  const modelo = modeloForzado || Deno.env.get('CF_MODELO_CONTADOR') || '@cf/mistralai/mistral-small-3.1-24b-instruct';
  const url = img.startsWith('data:') ? img : 'data:image/jpeg;base64,' + img;
  let r: Response;
  try {
    r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cuenta}/ai/v1/chat/completions`, {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: modelo, max_tokens: 120, temperature: 0, messages: [{ role: 'user', content: [{ type: 'text', text: texto }, { type: 'image_url', image_url: { url } }] }] }),
    });
  } catch { return { error: 'No se pudo llamar a la IA de Cloudflare' }; }
  const txt = await r.text();
  if (!r.ok) return { error: r.status === 429 ? 'Se ha gastado el cupo gratis de hoy de la IA: escribe el número a mano' : `La IA de Cloudflare ha dado un error (${r.status})` };
  let out = ''; try { out = JSON.parse(txt).choices?.[0]?.message?.content || ''; } catch { out = txt; }
  const m = String(out).match(/\{[\s\S]*\}/);
  let d: { lectura?: string | null; dudosas?: number; seguro?: boolean } = {};
  try { d = m ? JSON.parse(m[0]) : {}; } catch { d = {}; }
  const lec = d.lectura == null ? null : String(d.lectura).replace(/[^\d.,]/g, '').replace(',', '.');
  return { lectura: lec || null, valor: lec ? parseFloat(lec) : null, dudosas: Number(d.dudosas || 0), seguro: !!d.seguro, modelo };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return responde({ error: 'METODO' }, 405);
  try {
    const p = await req.json();
    const contador = String(p.contador ?? ''), img = String(p.image ?? '');
    if (!UUID.test(contador) || !img || img.length > 4_000_000) return responde({ error: 'Falta el contador o la foto' }, 400);
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false }, db: { schema: 'almacen' } });
    const k = await sb.rpc('contador_para_foto', { p_contador: contador });
    if (k.error || !k.data) return responde({ error: 'Sin acceso' }, 403);
    const { pista, unidad, prev: p0 } = k.data as { pista: string | null; unidad: string; prev: number | null };
    const prev = p0 == null ? null : Number(p0), texto = instrucciones(pista ?? '', unidad, prev);
    let res: Record<string, unknown> = await leer(img, texto);
    if (!res.error) ajusta(res as { lectura: string | null; valor: number | null }, prev);
    if (res.error && /cupo|secretos|formato/i.test(String(res.error))) return responde(res);
    if (prev != null && !cuadra((res.valor as number) ?? null, prev)) {
      const r2: Record<string, unknown> = await leer(img, texto, MODELO2);
      if (!r2.error) ajusta(r2 as { lectura: string | null; valor: number | null }, prev);
      if ((!r2.error && cuadra(r2.valor as number, prev)) || (res.error && !r2.error)) res = r2;
    }
    const fuera = !res.error && prev != null && !cuadra((res.valor as number) ?? null, prev);
    return responde(res.error ? res : { ...res, fuera, prev });
  } catch {
    return responde({ error: 'No se pudo leer la foto' }, 500);
  }
});
