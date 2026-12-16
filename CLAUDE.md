# CLAUDE.md — Indicadores

App de escritorio para Windows (Electron + React + TypeScript) para el seguimiento SDS.
Las fuentes de verdad son las specs de `specs/001-indicadores/`.

## Antes de cada fase

1. Lee `specs/001-indicadores/spec.md`, `plan.md` y `tasks.md`.
2. Ejecuta **solo** la fase pedida.
3. Marca cada tarea con `[x]` en `specs/001-indicadores/tasks.md` al terminarla. Si queda incompleta, déjala `[ ]` con una nota.
4. Detente en el checkpoint y di qué hay que revisar.
5. Si algo de la spec cambia: primero `spec.md`, después `plan.md` y `tasks.md`.

## Reglas

- Sigue los principios de `plan.md` §2:
  1. Un archivo, un escritor (en la carpeta compartida).
  2. Dominio puro y probado en `src/shared/domain` (sin Electron ni `fs`).
  3. Electron seguro: `contextIsolation`, `sandbox`, sin `nodeIntegration`, preload mínimo, IPC validado con zod, CSP estricta, sin ventanas nuevas, `openExternal` solo para `https://wa.me/`.
  4. Primero sin conexión.
  5. Datos personales mínimos; logs sin nombres, teléfonos ni ID.
  6. Todo el diseño sale de los tokens.
  7. Interfaz en español; código en inglés (glosario en `plan.md` §6.4).
  8. No es un BI: si no necesita atención, no se muestra.
- **No agregues dependencias** sin anotarlas antes en `plan.md` §1.
- **No uses colores ni tamaños** fuera de `src/renderer/src/styles/tokens.css`. Única excepción: las constantes de la ventana nativa en `src/main/index.ts` y `src/main/window-controls.ts` (botones de Windows), que replican los tokens.
- **No guardes Excel ni datos reales** en el repositorio. Las pruebas usan el fixture sintético. `.gitignore` bloquea `*.xlsx`, `*.xls` y `*.jsonl`.
- **Terminado** = `npm run typecheck`, `npm run lint` y `npm test` pasan, y la tarea queda `[x]`.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Abre la app en modo desarrollo |
| `npm run typecheck` | `tsc` sobre main/preload/shared y renderer |
| `npm run lint` | ESLint |
| `npm test` | Vitest (`tests/**/*.test.ts`) |
| `npm run build` | Typecheck + compilación a `out/` |
| `npm run dist` | Genera `dist/Indicadores-Setup-<versión>.exe` |
| `npm run icon` | Regenera el icono provisional `resources/icon.ico` |
| `npm run fixture -- <ruta.xlsx>` | Genera el Excel SINTÉTICO de pruebas (14 fuera de zona con corte 2026-12-14) |
| `$env:INDICADORES_REAL_XLSX='<ruta>'; npm test` | Corre además la prueba SC-005 con el Excel real (solo totales; el archivo nunca entra al repo) |
| `npm run db:csv -- <reporte.xlsx> <carpeta>` | Exporta el Excel real a CSV para cargarlo en la base (la carpeta debe estar FUERA del repo; sin nombres) |
| `powershell -ExecutionPolicy Bypass -File db\cargar_excel_del_dia.ps1 -Excel <reporte.xlsx> [-Fecha aaaa-mm-dd]` | Carga el Excel del día en `avisos_sds` en un paso (CSV temporales que se borran solos; contraseña desde `pgpass.conf`) |
| `$env:INDICADORES_DB='1'; npm test` | Corre además la prueba SC-009 contra la base real `avisos_sds` (necesita la contraseña en `pgpass.conf`) |

## Notas técnicas

- Alias: `@shared` → `src/shared`, `@renderer` → `src/renderer/src`.
- Dependencias: lo que usa el **main** va en `dependencies` (electron-builder lo copia al instalador); lo que usa solo el **renderer** va en `devDependencies` (Vite lo empaqueta).
- **SheetJS** se instala desde `vendor/xlsx-0.20.3.tgz` (descargado de `cdn.sheetjs.com`), no desde el registro de npm. Para actualizar: descarga el nuevo `.tgz` a `vendor/` y ejecuta `npm i ./vendor/xlsx-<versión>.tgz`.
- **Fuentes:** Geist y Geist Mono en `src/renderer/src/assets/fonts/` (copiadas del paquete `geist`). La display es Michroma (`@fontsource/michroma`), con el alias `Indicadores Display` definido en `styles/fonts.css`.
- Fuente display: **Michroma** (elegida en el Checkpoint 4). La página de prueba de fuentes se retiró.
- **Preload en sandbox:** solo puede importar `electron` y archivos locales sin paquetes. Por eso `src/shared/ipc-contract.ts` tiene solo constantes y tipos; los esquemas zod de los handlers viven en el main.
- Cada handler IPC se registra con `createHandler` (`src/main/ipc/handler.ts`): opciones `write` (se bloquea en solo lectura) y `admin`.

## Base de datos `avisos_sds` (US11)

- PostgreSQL 18 en la PC del admin. El esquema es **el del usuario** (`org` + `indicators`): se construye tal cual, sin cambios no pedidos.
- Scripts en `db/`, en este orden: `crear_base.sql` (una vez) → `reglas_indicadores.sql` → `cargar_corte.sql` (cada corte; idempotente por fecha). Ejemplo:
  `psql -U postgres -h localhost -W -d avisos_sds -v dir="C:/ruta/csv" -v fecha=2026-12-14 -v archivo="Reporte.xlsx" -f db\reglas_indicadores.sql -f db\cargar_corte.sql`
- **Carga diaria en un paso:** `db\cargar_excel_del_dia.ps1 -Excel <reporte.xlsx>` hace lo mismo que `db:csv` + los dos `.sql` (fecha por defecto: hoy).
- La app lee la base solo desde la PC del admin (Cargar reporte → Base de datos) con `pg`; **la contraseña nunca va en la app**: `%APPDATA%\postgresql\pgpass.conf`.
- Control de una carga: el corte del 14-dic debe dar **14.563** fuera de zona (igual que el Excel).

## Probar con varios usuarios en la misma PC (solo desarrollo)

Variables que solo funcionan con la app sin empaquetar:

| Variable | Para qué |
|---|---|
| `INDICADORES_USER`, `INDICADORES_MACHINE` | Simular otra identidad |
| `INDICADORES_USERDATA` | Separar los ajustes locales de cada instancia |
| `INDICADORES_PICK_FOLDER` | Reemplazar el diálogo "Elegir carpeta" (para automatizar) |
| `INDICADORES_PICK_FILE` | Reemplazar el diálogo de "Cargar reporte → Elegir archivo" |
| `INDICADORES_NO_WHATSAPP=1` | Registrar avisos sin abrir WhatsApp (para probar el flujo) |
| `INDICADORES_SAVE_FILE` | Reemplazar el diálogo "Guardar" de Exportar a Excel (para automatizar) |

En PowerShell, una terminal por usuario:

```powershell
$env:INDICADORES_USER='ana'; $env:INDICADORES_MACHINE='pc-a'; $env:INDICADORES_USERDATA="$env:TEMP\ind-ana"; npm run dev
```
