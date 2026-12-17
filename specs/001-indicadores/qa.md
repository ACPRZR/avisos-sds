# QA — Indicadores

Resultados de los criterios de éxito (spec §10). Solo números agregados: ningún nombre ni ID. Guía para el equipo: [`docs/guia-usuario.md`](../../docs/guia-usuario.md).

## Criterios de éxito (T076) — 15-dic-2026

| SC | Criterio | Resultado | Cómo se midió |
|---|---|---|---|
| SC-001 | Publicar un reporte real en < 10 s | ✅ **1,5 s** (Excel real, 32.822 filas) · **0,6 s** desde la base | `tests/real/*` con `--reporter=verbose` (lectura + cálculo; la escritura del snapshot suma décimas) |
| SC-002 | ≤ 3 clics hasta WhatsApp con el aviso | ✅ **3 clics** (bienvenida → Avisar → Abrir WhatsApp) | Checkpoint 5, en la app |
| SC-003 | Aviso visible en las demás PCs < 10 s después de que OneDrive sincroniza | 🟡 Parcial: **~2 s** entre dos instancias en la misma PC (17-dic, con y sin modo carpeta de red) | Falta con 2 PCs reales (T055, lista de abajo) |
| SC-004 | 0 pérdidas y 0 copias en conflicto en 2 semanas con 3+ usuarios | ⏳ Pendiente · ✅ prueba de estrés: 2 × 500 eventos simultáneos sin pérdidas ni duplicados | Uso real; `tests/services/concurrency.test.ts` |
| SC-005 | Conteos = Excel de referencia | ✅ **14.563** fuera de zona, **0** diferencias con la columna `Indicador` | `tests/real/real-report.test.ts` |
| SC-006 | Usuario nuevo envía su primer aviso sin capacitación en < 5 min | ⏳ Pendiente | Prueba con una persona del equipo (con la guía) |
| SC-007 | Tras el 2.º reporte, el avance está visible sin pasos extra | ✅ Pantalla **Avance** y ficha *Avance* del Foco | 2.º reporte sintético: "Reporte 14 DIC → 21 DIC", lista "sin mejora" |
| SC-008 | La FCP más urgente a la vista en < 2 s (con la burbuja) | ✅ **~1,1 s** desde el clic hasta la pila | Medición cuadro a cuadro en la app (60 fps estables) |
| SC-009 | Desde la base, mismos conteos que el Excel del 14-dic | ✅ **14.563**, igual por indicador | `tests/real/database-parity.test.ts` |

## Accesibilidad (T071)
- 0 controles sin nombre accesible en 8 pantallas (bienvenida, casos urgentes, Foco, FCP, Avisos, Avance, Configuración, Cargar reporte).
- Contraste: `--text-3` pasó de #6f7471 (4,4:1) a **#7c817e (5,3:1 sobre negro)**; los demás textos ya cumplían AA.
- Teclado: pila (← →), Foco (Esc, ← →, Tab atrapado), Ctrl+K, diálogos nativos con Esc. Corregido: Esc en un diálogo dentro del Foco ya no cierra también el Foco.

## Fase 6 — Varias personas a la vez (US6)

### Verificado en la misma PC (17-dic-2026)
Dos instancias de la app (Ana y Luis) sobre la misma carpeta, con datos de demostración inventados.

| Escenario | Resultado |
|---|---|
| US6-1 · Dos avisos a la misma FCP al mismo tiempo | ✅ Se guardan los 2; las dos PCs ven los 2; cada persona escribe solo en su carpeta; 0 copias en conflicto |
| US5-2 · El mismo contacto editado a la vez en las dos PCs | ✅ Gana el más reciente (81 ms después) en ambas; el historial muestra los 2 |
| US6-2 · Un cambio de la otra persona aparece sin reiniciar | ✅ ~2 s (también con "Modo carpeta de red") |
| US6-4 · Copias en conflicto simuladas (`config/settings-PC.json` y `events/<persona>/2026-12-PC.jsonl`) | ✅ La barra muestra "2 copias en conflicto" y lleva a Configuración → Diagnóstico, que dice qué es cada una y qué hacer; la nota que solo estaba en la copia **sí se ve** (no se pierde); al borrar las copias, el aviso desaparece solo |
| T052 · Activar y desactivar "Modo carpeta de red" | ✅ El vigilante se reinicia sin cerrar la app |

### T055 · Lista para 2 PCs reales con OneDrive (la completa una persona)
Preparación: las dos PCs con la misma versión, la carpeta del equipo marcada como *"Mantener siempre en este dispositivo"* y OneDrive con el ícono verde (sincronizado). Anotar en cada paso la fecha, el resultado y cuánto tardó.

| # | Paso | Qué debe pasar | Resultado |
|---|---|---|---|
| 1 | En la PC A, un admin publica un reporte | En la PC B aparece solo, sin reiniciar, cuando OneDrive termina de sincronizar | ⬜ |
| 2 | A y B envían un aviso a la **misma FCP** a la vez | En las dos PCs se ven **los 2 avisos**; ninguno se pierde | ⬜ |
| 3 | A y B editan el **mismo contacto** con números distintos | Queda el último en ambas; el historial muestra los 2 | ⬜ |
| 4 | B se desconecta de internet, envía un aviso y agrega una nota; luego se reconecta | Al sincronizar, A ve el aviso y la nota de B; nada se duplica | ⬜ |
| 5 | Mientras B está sin conexión, A edita el contacto de una FCP | Al volver, B ve el cambio de A | ⬜ |
| 6 | Revisar Configuración → Diagnóstico en las dos PCs al final | "No hay copias en conflicto" en ambas | ⬜ |
| 7 | (Si hay carpeta de red en vez de OneDrive) activar "Modo carpeta de red" en las dos y repetir el paso 2 | Igual que el paso 2 | ⬜ |

**✅ Checkpoint 6:** todos los pasos en verde, sin copias en conflicto.

## Pendiente
- Completar la lista T055 con 2 PCs reales y OneDrive (arriba).
- Probar el instalador en un Windows limpio (T075).
