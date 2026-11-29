// Función de servidor «almacen-albaran»: lee la foto de un albarán de entrada (consumibles, recambios o recuperación de pistones)
// con la IA gratuita de Cloudflare Workers AI y devuelve proveedor, nº, fecha y las líneas con su artículo, para revisarlo antes de
// guardar (decidido por Cristian el 29/11; como «leer-albaran-cf» de la app vieja, con los permisos de la app nueva).
//  · Solo para quien puede apuntar en el Almacén de esa unidad de trabajo (almacen.puede_leer_albaran, con la sesión de quien llama).
//  · El catálogo, los proveedores y la pista de cada proveedor los manda la app (son filas de la base de datos, no están aquí).
//  · Si falla o se gasta el cupo del día, la app lo lee en el propio móvil (Tesseract).
// Secretos (ya puestos en Supabase): CF_ACCOUNT_ID y CF_AI_TOKEN. Modelo cambiable con CF_MODELO_ALBARAN.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const responde = (cuerpo: unknown, estado = 200) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...CORS, 'Content-Type': 'application/json' } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Art = { id: string; t: string };
const corta = (x: unknown, n: number) => String(x ?? '').slice(0, n);

const instrucciones = (provs: string[], arts: Art[], hoy: string, pistas: string[]) => `Lees albaranes de entrada del almacén de consumibles de una fundición: pistones, barras expulsoras, tornillos, recambios de horno, tolvas, aceites, taladrinas, jabones, desmoldeantes y consumibles.
Lee la foto y devuelve SOLO un JSON (sin texto alrededor) con este formato:
{
 "proveedor": string|null,      // el que emite el albarán; si coincide con uno de estos, escríbelo igual: ${provs.join(', ')}
 "albaran": string|null,        // número de albarán del proveedor
 "fecha": "AAAA-MM-DD"|null,    // fecha del albarán (o la de recepción escrita a mano si la hay)
 "tipo": "compra"|"recuperacion", // "recuperacion" si las líneas son recuperaciones de pistones (p. ej. 'RECUP. PISTONES DE Ø80 A Ø70')
 "lineas": [{
   "texto": string,             // la denominación tal cual
   "cantidad": number|null,
   "unidad": string|null,       // ud, kg, l, m…
   "art": string|null,          // id del artículo del catálogo que corresponde (de la lista de abajo) o null si no estás seguro
   "desde": string|null,        // solo recuperaciones: diámetro de origen, solo el número ("80")
   "hasta": string|null,        // solo recuperaciones: diámetro al que vuelve ("70")
   "especial": boolean          // solo recuperaciones: true si pone ESPECIAL/ESPECIALES
 }],
 "notas": string|null,
 "confianza": "alta"|"media"|"baja"
}
Catálogo (id = descripción):
${arts.map((a) => `${a.id} = ${a.t}`).join('\n')}
${pistas.length ? `Lo que ya sabemos de los albaranes de cada proveedor (úsalo para encontrar el nº de albarán, la fecha y la cantidad, y para elegir el artículo):\n${pistas.map((p) => `- ${p}`).join('\n')}\n` : ''}Devuelve la cantidad en la unidad del artículo del catálogo (la que pone «en …»): si el albarán viene en otra (p. ej. litros y el artículo en bidones), conviértela y dilo en notas.
Los números en España usan punto para miles y coma para decimales: '1.250,00' = 1250; '7,00' = 7. Hoy es ${hoy}. Si algo no se lee, pon null; no inventes.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return responde({ error: 'METODO' }, 405);
  try {
    const p = await req.json();
    const empresa = String(p.empresa ?? ''), img = String(p.image ?? '');
    if (!UUID.test(empresa) || !img || img.length > 6_000_000) return responde({ error: 'Falta la foto' }, 400);
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false }, db: { schema: 'almacen' } });
    const ok = await sb.rpc('puede_leer_albaran', { p_empresa: empresa });
    if (ok.error || ok.data !== true) return responde({ error: 'Sin acceso' }, 403);
    const cuenta = (Deno.env.get('CF_ACCOUNT_ID') || '').trim(), token = (Deno.env.get('CF_AI_TOKEN') || '').trim();
    if (!cuenta || !token) return responde({ error: 'Faltan los secretos CF_ACCOUNT_ID o CF_AI_TOKEN en Supabase (Edge Functions → Secrets).' });
    if (!/^[A-Za-z0-9_\-]{20,200}$/.test(token) || !/^[a-f0-9]{32}$/.test(cuenta)) return responde({ error: 'Los secretos de Cloudflare no tienen el formato correcto.' });
    const provs = (Array.isArray(p.proveedores) ? p.proveedores : []).slice(0, 100).map((x: unknown) => corta(x, 120));
    const arts: Art[] = (Array.isArray(p.articulos) ? p.articulos : []).slice(0, 600).map((a: Art) => ({ id: corta(a?.id, 60), t: corta(a?.t, 200) }));
    const pistas: string[] = (Array.isArray(p.pistas) ? p.pistas : []).slice(0, 60).map((x: unknown) => corta(x, 700));
    const hoy = /^\d{4}-\d\d-\d\d$/.test(String(p.hoy)) ? String(p.hoy) : new Date().toISOString().slice(0, 10);
    const url = img.startsWith('data:') ? img : 'data:image/jpeg;base64,' + img;
    const modelo = Deno.env.get('CF_MODELO_ALBARAN') || '@cf/mistralai/mistral-small-3.1-24b-instruct';
    let r: Response;
    try {
      r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cuenta}/ai/v1/chat/completions`, {
        method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: modelo, max_tokens: 2500, temperature: 0,
          messages: [{ role: 'user', content: [{ type: 'text', text: instrucciones(provs, arts, hoy, pistas) }, { type: 'image_url', image_url: { url } }] }] }),
      });
    } catch { return responde({ error: 'No se pudo llamar a la IA de Cloudflare' }); }
    const txt0 = await r.text();
    if (!r.ok) return responde({ error: r.status === 429 ? 'Se ha gastado el cupo gratis de hoy de la IA' : `La IA de Cloudflare ha dado un error (${r.status})` });
    let txt = ''; try { txt = JSON.parse(txt0).choices?.[0]?.message?.content || ''; } catch { txt = txt0; }
    const m = String(txt).match(/\{[\s\S]*\}/);
    if (!m) return responde({ error: 'No se pudo leer el albarán' });
    let datos: unknown;
    try { datos = JSON.parse(m[0]); } catch {
      try { datos = JSON.parse(m[0].replace(/\/\/[^\n"]*$/gm, '').replace(/,\s*([}\]])/g, '$1')); } catch { return responde({ error: 'No se pudo leer el albarán' }); }
    }
    return responde({ datos, modelo });
  } catch {
    return responde({ error: 'No se pudo leer el albarán' }, 500);
  }
});
