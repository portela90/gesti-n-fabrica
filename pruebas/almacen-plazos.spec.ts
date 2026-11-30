// Almacén: plazo de entrega aprendido de los pedidos (del cotejo, 30/11; como la vieja, 13l-plazos.js). Datos inventados.
import { test, expect } from '@playwright/test';
import type { Catalogo } from '../src/almacen/datos';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';

test('plazo aprendido: sin plazo puesto, la mediana de lo que tardaron los pedidos (del artículo o, si no, del proveedor)', async () => {
  const { plazoAprendido, plazoDe } = await import('../src/almacen/datos');
  const ent = (art: string, ped: string, f: string) => ({ tipo: 'entrada', articulo_id: art, pedido_en: ped, fecha: f, proveedor_id: null });
  const c = { fichas: new Map([['A', { proveedor_id: 'P' }], ['B', { proveedor_id: 'P' }], ['C', { proveedor_id: 'Q' }]]), proveedores: [{ id: 'P', contacto: {} }, { id: 'Q', contacto: {} }],
    movs: [ent('A', '2026-11-01', '2026-11-05'), ent('A', '2026-11-10', '2026-11-20'), ent('A', '2026-11-12', '2026-11-18'), ent('B', '2026-10-01', '2026-10-03')] } as unknown as Catalogo;
  expect(plazoAprendido(c, 'A')).toEqual({ dias: 6, n: 3, de: 'artículo' });
  expect(plazoAprendido(c, 'B')).toEqual({ dias: 6, n: 4, de: 'proveedor' });   // B solo tiene uno: los del proveedor
  expect(plazoAprendido(c, 'C')).toBeNull();
  expect(plazoDe(c, 'C')).toBe(0);
});
