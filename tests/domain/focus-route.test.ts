import { describe, expect, it } from 'vitest'
import {
  backLabel,
  focusBase,
  focusHref,
  isFocusPath
} from '../../src/renderer/src/lib/focus-route'

describe('focus-route (FR-030): el Foco se abre sobre la pantalla de origen', () => {
  it.each([
    ['/', '', '/foco/PE0001', 'Volver a casos urgentes'],
    ['/foco/PE0002', '', '/foco/PE0001', 'Volver a casos urgentes'],
    ['/fcps', '/fcps', '/fcps/foco/PE0001', 'Volver a FCP'],
    ['/fcps/foco/PE0002', '/fcps', '/fcps/foco/PE0001', 'Volver a FCP'],
    ['/avance', '/avance', '/avance/foco/PE0001', 'Volver a Avance'],
    ['/avisos/foco/PE0009', '/avisos', '/avisos/foco/PE0001', 'Volver a Avisos'],
    ['/config', '', '/foco/PE0001', 'Volver a casos urgentes']
  ])('%s → base %j, Foco %s', (pathname, base, href, label) => {
    expect(focusBase(pathname)).toBe(base)
    expect(focusHref(pathname, 'PE0001')).toBe(href)
    expect(backLabel(pathname)).toBe(label)
  })

  it('reconoce cuándo hay un Foco abierto', () => {
    expect(isFocusPath('/foco/PE0001')).toBe(true)
    expect(isFocusPath('/fcps/foco/PE0001')).toBe(true)
    expect(isFocusPath('/fcps')).toBe(false)
    expect(isFocusPath('/')).toBe(false)
  })
})
