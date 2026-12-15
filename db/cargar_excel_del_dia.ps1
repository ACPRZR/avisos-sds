<#
.SYNOPSIS
  Carga el Reporte_Indicadores del día en la base avisos_sds (un corte por fecha).

.DESCRIPTION
  Hace en un solo paso lo que antes eran tres:
    1. Exporta las 6 hojas del Excel a CSV (tools/db/excel-a-csv.mts) en una carpeta
       TEMPORAL fuera del repositorio.
    2. Actualiza las reglas (db/reglas_indicadores.sql) y carga el corte
       (db/cargar_corte.sql). Todo en una transacción; si la fecha ya existía, se reemplaza.
    3. Borra los CSV, salga bien o mal.

  · La contraseña NUNCA se escribe aquí: psql la toma de %APPDATA%\postgresql\pgpass.conf
    (por eso usa -w: si no la encuentra, falla en vez de preguntar).
  · Solo imprime totales (filas por hoja, fuera de zona por indicador). Ningún nombre ni ID.
  · Control: el corte del 14-dic-2026 da 14.563 fuera de zona, igual que la app.

.EXAMPLE
  # Desde la carpeta indicadores, con el Excel de hoy:
  powershell -ExecutionPolicy Bypass -File db\cargar_excel_del_dia.ps1 -Excel "C:\Reportes\Reporte Indicadores.xlsx"

.EXAMPLE
  # Con otra fecha de corte (por ejemplo, el reporte de ayer):
  powershell -ExecutionPolicy Bypass -File db\cargar_excel_del_dia.ps1 -Excel "C:\Reportes\Reporte.xlsx" -Fecha 2026-12-15
#>
param(
  [Parameter(Mandatory = $true)][string]$Excel,
  [string]$Fecha = (Get-Date -Format 'yyyy-MM-dd'),
  [string]$Servidor = 'localhost',
  [int]$Puerto = 5432,
  [string]$Usuario = 'postgres',
  [string]$Base = 'avisos_sds',
  [string]$Psql = ''
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot

function Stop-Carga([string]$mensaje) {
  Write-Host ''
  Write-Host "No se cargó nada: $mensaje" -ForegroundColor Red
  exit 1
}

# ── 1. Revisar lo que llega ─────────────────────────────────────────────────
if (-not (Test-Path -LiteralPath $Excel -PathType Leaf)) { Stop-Carga "no encuentro el Excel '$Excel'." }
$Excel = (Resolve-Path -LiteralPath $Excel).Path
if ($Excel -notmatch '\.xlsx?$') { Stop-Carga 'el archivo no es un Excel (.xlsx).' }

$dia = [datetime]::MinValue
if ($Fecha -notmatch '^\d{4}-\d{2}-\d{2}$' -or
    -not [datetime]::TryParseExact($Fecha, 'yyyy-MM-dd', $null, 'None', [ref]$dia)) {
  Stop-Carga "la fecha '$Fecha' no es válida (usa aaaa-mm-dd, por ejemplo 2026-12-16)."
}
if ($dia -gt (Get-Date).Date) { Stop-Carga "la fecha $Fecha está en el futuro." }

if (-not $Psql) {
  $cmd = Get-Command psql.exe -ErrorAction SilentlyContinue
  if ($cmd) { $Psql = $cmd.Source }
  else {
    $found = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue |
      Sort-Object FullName -Descending | Select-Object -First 1
    if ($found) { $Psql = $found.FullName }
  }
}
if (-not $Psql -or -not (Test-Path -LiteralPath $Psql)) {
  Stop-Carga 'no encuentro psql.exe (instala PostgreSQL o pasa -Psql "C:\ruta\psql.exe").'
}
if (-not (Get-Command node.exe -ErrorAction SilentlyContinue)) { Stop-Carga 'no encuentro Node.js (node.exe).' }

$pgpass = if ($env:PGPASSFILE) { $env:PGPASSFILE } else { Join-Path $env:APPDATA 'postgresql\pgpass.conf' }
if (-not (Test-Path -LiteralPath $pgpass)) {
  Write-Warning "No veo $pgpass. Si psql no entra, crea ese archivo con la línea: localhost:5432:*:postgres:TU_CONTRASEÑA"
}

Write-Host "Excel : $(Split-Path -Leaf $Excel)"
Write-Host "Corte : $Fecha"
Write-Host "Base  : $Base en ${Servidor}:$Puerto"

# ── 2. Exportar a CSV (carpeta temporal fuera del repositorio) ──────────────
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('indicadores-csv-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $tmp | Out-Null
$code = 1
# Desde aquí cuentan los códigos de salida de node y psql (sus avisos en stderr no son errores).
$ErrorActionPreference = 'Continue'
try {
  Write-Host ''
  Write-Host '== 1/2 Exportando el Excel a CSV =='
  Push-Location $repo
  try {
    # Lo mismo que "npm run db:csv", pero sin pasar por npm (rutas con espacios más seguras).
    & node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON tools/db/excel-a-csv.mts $Excel $tmp
    $exportOk = $LASTEXITCODE -eq 0
  } finally { Pop-Location }
  if (-not $exportOk) { throw 'la exportación a CSV falló (mira el mensaje de arriba).' }

  # ── 3. Reglas + corte, en la base ────────────────────────────────────────
  Write-Host ''
  Write-Host '== 2/2 Cargando el corte en la base =='
  & $Psql -q -w -U $Usuario -h $Servidor -p $Puerto -d $Base `
    -v ON_ERROR_STOP=1 -v "dir=$($tmp -replace '\\', '/')" -v "fecha=$Fecha" -v "archivo=$(Split-Path -Leaf $Excel)" `
    -f (Join-Path $repo 'db\reglas_indicadores.sql') -f (Join-Path $repo 'db\cargar_corte.sql')
  if ($LASTEXITCODE -ne 0) { throw 'psql devolvió un error (la transacción se deshizo: la base quedó como estaba).' }

  Write-Host ''
  Write-Host "Listo: corte $Fecha cargado en $Base." -ForegroundColor Green
  $code = 0
} catch {
  Write-Host ''
  Write-Host "No se cargó nada: $($_.Exception.Message)" -ForegroundColor Red
} finally {
  # Los CSV llevan datos reales: se borran siempre.
  Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  if (Test-Path -LiteralPath $tmp) { Write-Warning "No pude borrar $tmp. Bórrala a mano: tiene datos reales." }
}
exit $code
