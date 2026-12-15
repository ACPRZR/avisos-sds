# QA — Indicadores

Resultados de los criterios de éxito (spec §10). Solo números agregados: ningún nombre ni ID. Guía para el equipo: [`docs/guia-usuario.md`](../../docs/guia-usuario.md).

## Criterios de éxito (T076) — 15-dic-2026

| SC | Criterio | Resultado | Cómo se midió |
|---|---|---|---|
| SC-001 | Publicar un reporte real en < 10 s | ✅ **1,5 s** (Excel real, 32.822 filas) · **0,6 s** desde la base | `tests/real/*` con `--reporter=verbose` (lectura + cálculo; la escritura del snapshot suma décimas) |
| SC-002 | ≤ 3 clics hasta WhatsApp con el aviso | ✅ **3 clics** (bienvenida → Avisar → Abrir WhatsApp) | Checkpoint 5, en la app |
| SC-003 | Aviso visible en las demás PCs < 10 s después de que OneDrive sincroniza | 🟡 Parcial: **segundos** entre dos instancias en la misma PC | Falta con 2 PCs reales (Fase 6, T055) |
| SC-004 | 0 pérdidas y 0 copias en conflicto en 2 semanas con 3+ usuarios | ⏳ Pendiente | Uso real + Fase 6 |
| SC-005 | Conteos = Excel de referencia | ✅ **14.563** fuera de zona, **0** diferencias con la columna `Indicador` | `tests/real/real-report.test.ts` |
| SC-006 | Usuario nuevo envía su primer aviso sin capacitación en < 5 min | ⏳ Pendiente | Prueba con una persona del equipo (con la guía) |
| SC-007 | Tras el 2.º reporte, el avance está visible sin pasos extra | ✅ Pantalla **Avance** y ficha *Avance* del Foco | 2.º reporte sintético: "Reporte 14 DIC → 21 DIC", lista "sin mejora" |
| SC-008 | La FCP más urgente a la vista en < 2 s (con la burbuja) | ✅ **~1,1 s** desde el clic hasta la pila | Medición cuadro a cuadro en la app (60 fps estables) |
| SC-009 | Desde la base, mismos conteos que el Excel del 14-dic | ✅ **14.563**, igual por indicador | `tests/real/database-parity.test.ts` |

## Accesibilidad (T071)
- 0 controles sin nombre accesible en 8 pantallas (bienvenida, casos urgentes, Foco, FCP, Avisos, Avance, Configuración, Cargar reporte).
- Contraste: `--text-3` pasó de #6f7471 (4,4:1) a **#7c817e (5,3:1 sobre negro)**; los demás textos ya cumplían AA.
- Teclado: pila (← →), Foco (Esc, ← →, Tab atrapado), Ctrl+K, diálogos nativos con Esc. Corregido: Esc en un diálogo dentro del Foco ya no cierra también el Foco.

## Pendiente
- Lista de verificación con 2 PCs reales y OneDrive (Fase 6, T055).
- Probar el instalador en un Windows limpio (T075).
