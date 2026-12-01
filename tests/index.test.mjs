import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
test('likha-plugin-silex v0.1.0 source exports bidirectional Silex V3 API', () => {
  const src = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8')
  assert.ok(src.includes('export function isSilexV3Project'))
  assert.ok(src.includes('export function importFromSilexV3'))
  assert.ok(src.includes('export function exportToSilexV3'))
})
