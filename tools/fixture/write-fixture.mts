// Escribe el Excel SINTÉTICO de pruebas en un archivo, para probar "Cargar reporte" a mano.
// Uso: npm run fixture -- <ruta.xlsx>   (los .xlsx están en .gitignore)
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { FIXTURE_EXPECTED, buildFixtureWorkbook } from '../../tests/fixtures/generate-fixture.ts'

const out = resolve(process.argv[2] ?? 'fixture-reporte-indicadores.xlsx')
writeFileSync(out, buildFixtureWorkbook())
console.log(
  `Fixture sintético escrito en ${out}\n` +
    `Fecha de corte esperada ${FIXTURE_EXPECTED.cutoffDate}: ${FIXTURE_EXPECTED.totalOutOfZone} fuera de zona ` +
    `en ${FIXTURE_EXPECTED.fcpsWithOutOfZone} FCP.`
)
