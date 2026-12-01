/**
 * @fileoverview Standalone Bidirectional Silex V3 Connector for Likha Web (v0.1.0).
 *
 * Translates Silex V3 website.json projects into sanitized Likha Web ProjectData
 * and exports Likha Web projects back to upstream Silex V3 format with clear
 * compatibility warnings for Likha-only extensions.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.

export interface SilexCompatResult {
  filename?: string
  name?: string
  payload: Record<string, unknown>
  warnings: string[]
}

const LIKHA_ONLY_KEYS = new Set(['vibeCms', 'vibeTokens', 'vibeCustomCss', 'vibeCssPlugins', 'vibeBreakpoints', 'vibeMeta'])
const FORBIDDEN_TAGS = new Set(['script', 'object', 'embed', 'base', 'meta', 'link', 'style', 'svg', 'math'])

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v))
}

/** Detects whether a parsed JSON payload is an upstream Silex V3 website.json file. */
export function isSilexV3Project(raw: unknown): raw is Record<string, unknown> {
  if (!isObj(raw)) return false
  if (raw.format === 'likha-web' || raw.format === 'silex-vibe') return false
  if (!Array.isArray(raw.pages) || raw.pages.length === 0) return false
  return 'styles' in raw || 'assets' in raw || 'settings' in raw || 'symbols' in raw
    || raw.pages.some(p => isObj(p) && ('frames' in p || 'component' in p))
}

/** Imports and sanitizes a Silex V3 website.json into Likha Web ProjectData. */
export function importFromSilexV3(raw: Record<string, unknown>, fallbackName = 'Imported Silex Site'): SilexCompatResult {
  if (!Array.isArray(raw.pages) || !raw.pages.length) throw new Error('Silex V3 project contains no pages.')
  const warnings: string[] = []
  let stripped = 0
  const sanitize = (node: unknown, depth = 0): unknown => {
    if (depth > 70) throw new Error('Silex V3 project exceeds safe nesting depth.')
    if (Array.isArray(node)) return node.map(n => sanitize(n, depth + 1)).filter(n => n !== null)
    if (!isObj(node)) return node
    const tag = typeof node.tagName === 'string' ? node.tagName.toLowerCase() : ''
    if (FORBIDDEN_TAGS.has(tag)) { stripped++; return null }
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(node)) {
      if (['__proto__', 'constructor', 'prototype', 'script', 'scripts'].includes(k.toLowerCase())) continue
      out[k] = typeof v === 'object' && v !== null ? sanitize(v, depth + 1) : v
    }
    return out
  }
  const pages = raw.pages.map((p, i) => {
    const clean = sanitize(p, 1)
    const obj = isObj(clean) ? clean : {}
    return { ...obj, id: typeof obj.id === 'string' && obj.id ? obj.id : `page-${i + 1}` }
  })
  if (stripped) warnings.push(`Stripped ${stripped} executable or unsupported tag(s) during Silex V3 import.`)
  return {
    name: fallbackName,
    payload: { pages, styles: Array.isArray(raw.styles) ? raw.styles : [], assets: Array.isArray(raw.assets) ? raw.assets : [] },
    warnings,
  }
}

/** Exports a Likha Web project back to Silex V3 website.json with token translation and warnings. */
export function exportToSilexV3(projectName: string, data: Record<string, unknown>): SilexCompatResult {
  const pages = Array.isArray(data.pages) ? structuredClone(data.pages) : []
  if (!pages.length) throw new Error('Cannot export an empty project to Silex V3.')
  const styles: unknown[] = Array.isArray(data.styles) ? structuredClone(data.styles) : []
  const warnings: string[] = []
  const tokens = Array.isArray(data.vibeTokens) ? data.vibeTokens.filter(isObj) : []
  if (tokens.length) {
    const rootStyle: Record<string, string> = {}
    for (const t of tokens) {
      if (typeof t.name === 'string' && typeof t.value === 'string') {
        rootStyle[t.name.startsWith('--') ? t.name : `--${t.name}`] = t.value
      }
    }
    styles.unshift({ selectors: [':root'], style: rootStyle })
    warnings.push(`Translated ${tokens.length} Likha design token(s) into a :root CSS rule.`)
  }
  if (isObj(data.vibeCms) && Array.isArray(data.vibeCms.collections) && data.vibeCms.collections.length) {
    warnings.push(`Omitted ${data.vibeCms.collections.length} Likha local CMS collection(s).`)
  }
  const clean = structuredClone(data)
  for (const key of LIKHA_ONLY_KEYS) delete clean[key]
  return {
    filename: `${(projectName.toLowerCase().replace(/[^a-z0-9-]+/g, '-') || 'likha-site')}.silex-v3.website.json`,
    payload: { pages, styles, assets: Array.isArray(data.assets) ? data.assets : [], symbols: Array.isArray(data.symbols) ? data.symbols : [], settings: { title: projectName, exportedFrom: 'likha-plugin-silex@0.1.0' } },
    warnings,
  }
}
