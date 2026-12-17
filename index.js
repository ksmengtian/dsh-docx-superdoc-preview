/**
 * Host half of dsh-docx-superdoc-preview.
 *
 * Self-contained: serves the SuperDoc browser build and the DOCX engine from
 * the installed npm packages, reads workspace files for the editor, and
 * writes the exported DOCX back atomically. No other plugin's routes are
 * required.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { readFile, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'

/** ZIP reader/writer used to normalise "center tab stop" paragraphs before rendering. */
let unzipSync
let zipSync
try {
  const fflate = await import('fflate')
  unzipSync = fflate.unzipSync
  zipSync = fflate.zipSync
} catch (error) {
  // fflate unavailable: the preview still works, only the tab-stop normalisation is skipped.
}

export const inject = ['webServer', 'sessions']

const ASSET_CACHE = 'public, max-age=604800'
const SUPERDOC_FILES = new Set(['superdoc.min.js', 'superdoc.min.css', 'style.layered.css'])
const ENGINE_SUBPATH = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/
const CONTENT_TYPES = {
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  svg: 'image/svg+xml',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

/** Locate one installed package's root directory by walking up from its resolved entry. */
function packageRootOf(id) {
  const nodeRequire = createRequire(import.meta.url)
  const entry = nodeRequire.resolve(id)
  let dir = dirname(entry)
  for (let hops = 0; hops < 16; hops += 1) {
    try {
      const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
      if (manifest.name === id) return { root: dir, version: typeof manifest.version === 'string' ? manifest.version : '0.0.0' }
    } catch (error) {
      // Keep walking up.
    }
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  throw new Error(`cannot locate the installed package root for "${id}"`)
}

let rootsCache
function assetRoots() {
  if (rootsCache !== undefined) return rootsCache
  const superdoc = packageRootOf('superdoc')
  const engine = packageRootOf('@superdoc/docx-engine')
  const roots = {
    superdocDistCdn: join(superdoc.root, 'dist-cdn'),
    engineDistCdn: join(engine.root, 'dist-cdn'),
    superdocVersion: superdoc.version,
    engineVersion: engine.version,
  }
  for (const dir of [roots.superdocDistCdn, roots.engineDistCdn]) {
    if (!existsSync(dir)) throw new Error(`SuperDoc assets missing: ${dir}`)
  }
  rootsCache = roots
  return roots
}

function contentTypeFor(file) {
  const ext = file.split('.').pop() ?? ''
  return CONTENT_TYPES[ext] ?? 'application/octet-stream'
}

/** First-segment path split (posix + win tolerant). */
function segments(path) {
  return path.split(/[\\/]+/).filter((segment) => segment !== '')
}

/** Whether `child` is inside `parent` (or equal), segment-aware. */
function isWithin(parent, child) {
  const parentSegments = segments(parent)
  const childSegments = segments(child)
  if (parentSegments.length > childSegments.length) return false
  return parentSegments.every((segment, index) => segment === childSegments[index])
}

function sessionCwdOf(ctx, sessionId) {
  try {
    const header = ctx.sessions.get(sessionId)?.header
    const cwd = header === undefined ? undefined : header.cwd
    if (typeof cwd === 'string' && cwd !== '') return resolve(cwd)
  } catch (error) {
    // Unknown session: fall back below.
  }
  return process.cwd()
}

function urlOf(req) {
  return new URL(req.url ?? '/', 'http://dsh.internal')
}

function subpathAfter(pathname, prefix) {
  return decodeURIComponent(pathname.slice(prefix.length).replace(/^\/+/, ''))
}

function sendJson(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(text) })
  res.end(text)
}

function trustedHost(req) {
  const host = req.headers.host
  if (typeof host !== 'string') return false
  const name = host.startsWith('[') ? host.slice(1, host.indexOf(']')) : host.split(':')[0]
  return name === '127.0.0.1' || name === 'localhost' || name === '::1'
}

function readBody(req, limit) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        rejectBody(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => { resolveBody(Buffer.concat(chunks)) })
    req.on('error', (error) => { rejectBody(error) })
  })
}

async function resolveEngineAsset(roots, subpath) {
  if (subpath === '' || !ENGINE_SUBPATH.test(subpath)) return undefined
  if (subpath.split('/').some((segment) => segment === '.' || segment === '..')) return undefined
  const candidate = resolve(roots.engineDistCdn, subpath)
  const rootReal = await realpath(roots.engineDistCdn).catch(() => roots.engineDistCdn)
  let candidateReal
  try {
    candidateReal = await realpath(candidate)
  } catch (error) {
    return undefined
  }
  if (candidateReal !== rootReal && !candidateReal.startsWith(`${rootReal}${sep}`)) return undefined
  const info = await stat(candidateReal).catch(() => undefined)
  if (info === undefined || !info.isFile()) return undefined
  return { file: candidateReal, contentType: contentTypeFor(candidateReal), mtimeMs: info.mtimeMs }
}

async function sendAsset(res, req, file, contentType, etag, cacheControl = ASSET_CACHE) {
  const body = await readFile(file)
  res.writeHead(200, {
    'content-type': contentType,
    'content-length': String(body.byteLength),
    'cache-control': cacheControl,
    etag: `"${etag}"`,
  })
  res.end(req.method === 'HEAD' ? undefined : body)
}

/** Plain text of one serialized paragraph (tags stripped). */
function plainTextOf(segment) {
  return segment.replace(/<[^>]+>/g, '')
}

/**
 * Word centres display equations with a CENTRE TAB STOP in many generated
 * documents. The layout engine treats every tab stop as left aligned, so the
 * equation starts at the stop position and overflows the page. Normalise such
 * paragraphs to true paragraph centring for rendering ONLY; the original
 * paragraph XML is returned so a save can put untouched paragraphs back.
 * @param xml - the package's word/document.xml as text.
 * @returns the rewritten XML, the change count, and the original segments.
 */
function normaliseCenteredTabParagraphs(xml) {
  const parts = xml.split('</w:p>')
  const segments = []
  let changed = 0
  for (let i = 0; i < parts.length; i += 1) {
    const segment = parts[i]
    if (!segment.includes('<w:tabs') || !segment.includes('<m:oMath')) continue
    let out = segment.replace(/<w:tabs>[\s\S]*?<\/w:tabs>/g, '')
    out = out.replace(/<w:tab\/>/g, '')
    // Word's CT_PPr requires a fixed child order: `w:jc` must follow the
    // spacing/indentation properties and precede `w:rPr`. Inserting it right
    // after `<w:pPr>` (as an earlier build did) makes both Word and the
    // layout engine ignore the alignment.
    out = out.replace(/(<w:pPr(?:\s[^>]*)?>)([\s\S]*?)<\/w:pPr>/, (match, open, inner) => {
      const cleaned = inner.replace(/<w:jc\b[^>]*\/>/g, '')
      const jc = '<w:jc w:val="center"/>'
      if (/<w:rPr>/.test(cleaned)) {
        return open + cleaned.replace(/(<w:rPr>)/, jc + '$1') + '</w:pPr>'
      }
      return open + cleaned + jc + '</w:pPr>'
    })
    if (out !== segment) {
      parts[i] = out
      changed += 1
      segments.push({ text: plainTextOf(segment), original: segment })
    }
  }
  return { xml: parts.join('</w:p>'), changed, segments }
}

/**
 * Normalise one DOCX package for rendering.
 * @param bytes - the original file bytes.
 * @returns the bytes to render and the original paragraphs that were rewritten.
 */
function prepareDocx(bytes) {
  if (unzipSync === undefined || zipSync === undefined) return { bytes, segments: [] }
  let files
  try {
    files = unzipSync(bytes)
  } catch (error) {
    return { bytes, segments: [] }
  }
  const key = Object.keys(files).find((name) => name === 'word/document.xml')
  if (key === undefined) return { bytes, segments: [] }
  const xml = new TextDecoder().decode(files[key])
  const result = normaliseCenteredTabParagraphs(xml)
  if (result.changed === 0) return { bytes, segments: [] }
  files[key] = new TextEncoder().encode(result.xml)
  try {
    return { bytes: Buffer.from(zipSync(files)), segments: result.segments }
  } catch (error) {
    return { bytes, segments: [] }
  }
}

/**
 * Put the untouched centre-tab paragraphs back into an exported package so a
 * save does not rewrite structure the user never edited. Paragraphs whose text
 * changed (an actual edit) keep the exported content.
 * @param bytes - the DOCX bytes exported by the editor.
 * @param segments - original paragraphs recorded when the file was prepared.
 * @returns the rewritten package bytes.
 */
function restoreOriginalSegments(bytes, segments) {
  if (segments.length === 0 || unzipSync === undefined || zipSync === undefined) return bytes
  let files
  try {
    files = unzipSync(bytes)
  } catch (error) {
    return bytes
  }
  const key = Object.keys(files).find((name) => name === 'word/document.xml')
  if (key === undefined) return bytes
  const xml = new TextDecoder().decode(files[key])
  const parts = xml.split('</w:p>')
  const used = new Set()
  let restored = 0
  for (const segment of segments) {
    for (let i = 0; i < parts.length; i += 1) {
      if (used.has(i)) continue
      if (plainTextOf(parts[i]) !== segment.text) continue
      parts[i] = segment.original
      used.add(i)
      restored += 1
      break
    }
  }
  if (restored === 0) return bytes
  files[key] = new TextEncoder().encode(parts.join('</w:p>'))
  try {
    return Buffer.from(zipSync(files))
  } catch (error) {
    return bytes
  }
}

/** Remember what was rewritten for each rendered file, so a save can undo it. */
const PREPARED_CACHE_LIMIT = 32
const preparedCache = new Map()
/** Last file prepared for rendering (diagnostics). */
let lastPrepare = null

/**
 * Desktop pages run on `dsh-app://`, so plugin routes are fetched cross-origin
 * from the Host's HTTP origin. Answer the CORS preflight and every response.
 * @returns true when the request was fully handled (preflight).
 */
function cors(req, res) {
  res.setHeader('access-control-allow-origin', '*')
  res.setHeader('access-control-allow-methods', 'GET,PUT,OPTIONS')
  res.setHeader('access-control-allow-headers', 'content-type')
  res.setHeader('access-control-expose-headers', 'content-type,content-length')
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return true
  }
  return false
}

export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/docx-superdoc/ping',
    handler: (req, res) => {
      if (cors(req, res)) return
        sendJson(res, 200, { ok: true, version: '0.2.2' })
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/docx-superdoc/last-prepare',
    handler: (req, res) => {
      if (cors(req, res)) return
      if (!trustedHost(req)) return sendJson(res, 403, { ok: false, error: { code: 'forbidden' } })
      sendJson(res, 200, { ok: true, last: lastPrepare })
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/docx-superdoc/info',
    handler: (req, res) => {
      if (cors(req, res)) return
      if (!trustedHost(req)) return sendJson(res, 403, { ok: false, error: { code: 'forbidden' } })
      if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: { code: 'method-error' } })
      try {
        const roots = assetRoots()
        sendJson(res, 200, {
          ok: true,
          superdocVersion: roots.superdocVersion,
          engineVersion: roots.engineVersion,
          v: `superdoc@${roots.superdocVersion}+engine@${roots.engineVersion}`,
        })
      } catch (error) {
        sendJson(res, 503, { ok: false, error: { code: 'unavailable', message: String(error && error.message) } })
      }
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/docx-superdoc/assets',
    handler: async (req, res) => {
      if (cors(req, res)) return
      if (!trustedHost(req)) return sendJson(res, 403, { ok: false, error: { code: 'forbidden' } })
      if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { ok: false, error: { code: 'method-error' } })
      try {
        const roots = assetRoots()
        const name = subpathAfter(urlOf(req).pathname, '/docx-superdoc/assets')
        if (!SUPERDOC_FILES.has(name)) return sendJson(res, 404, { ok: false, error: { code: 'not-found' } })
        await sendAsset(res, req, join(roots.superdocDistCdn, name), contentTypeFor(name), `${roots.superdocVersion}`)
      } catch (error) {
        sendJson(res, 404, { ok: false, error: { code: 'not-found', message: String(error && error.message) } })
      }
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/docx-superdoc/engine/dist-cdn',
    handler: async (req, res) => {
      if (cors(req, res)) return
      if (!trustedHost(req)) return sendJson(res, 403, { ok: false, error: { code: 'forbidden' } })
      if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { ok: false, error: { code: 'method-error' } })
      try {
        const roots = assetRoots()
        const subpath = subpathAfter(urlOf(req).pathname, '/docx-superdoc/engine/dist-cdn')
        const asset = await resolveEngineAsset(roots, subpath)
        if (asset === undefined) return sendJson(res, 404, { ok: false, error: { code: 'not-found' } })
        await sendAsset(res, req, asset.file, asset.contentType, `${roots.engineVersion}-${Math.round(asset.mtimeMs)}`, 'no-cache')
      } catch (error) {
        sendJson(res, 404, { ok: false, error: { code: 'not-found', message: String(error && error.message) } })
      }
    },
  }))

  // GET /docx-superdoc/file?sessionId=&path= — bytes for the editor.
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/docx-superdoc/file',
    handler: async (req, res) => {
      if (cors(req, res)) return
      if (!trustedHost(req)) return sendJson(res, 403, { ok: false, error: { code: 'forbidden' } })
      if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: { code: 'method-error' } })
      const url = urlOf(req)
      const sessionId = url.searchParams.get('sessionId')
      const rawPath = url.searchParams.get('path')
      if (sessionId === null || sessionId === '' || rawPath === null || rawPath === '') {
        return sendJson(res, 400, { ok: false, error: { code: 'bad-request', message: 'sessionId and path are required' } })
      }
      const cwd = sessionCwdOf(ctx, sessionId)
      const target = isAbsolute(rawPath) ? resolve(rawPath) : resolve(cwd, rawPath)
      // Allow the whole workspace root, not only the session's own folder:
      // documents often live in a sibling project directory.
      const workspaceRoot = resolve(cwd, '..')
      if (!isWithin(workspaceRoot, target)) return sendJson(res, 403, { ok: false, error: { code: 'forbidden', message: 'outside the workspace' } })
      try {
        const body = await readFile(target)
        const prepared = prepareDocx(body)
        lastPrepare = { path: target, changed: prepared.segments.length, at: Date.now() }
        if (prepared.segments.length > 0) {
          preparedCache.set(target, { time: Date.now(), segments: prepared.segments })
          if (preparedCache.size > PREPARED_CACHE_LIMIT) {
            const oldest = preparedCache.keys().next().value
            preparedCache.delete(oldest)
          }
        }
        res.writeHead(200, { 'content-type': contentTypeFor(target), 'content-length': String(prepared.bytes.byteLength), 'cache-control': 'no-cache' })
        res.end(prepared.bytes)
      } catch (error) {
        sendJson(res, 404, { ok: false, error: { code: 'not-found', message: String(error && error.message) } })
      }
    },
  }))

  // PUT /docx-superdoc/save?sessionId=&path= — atomic write-back.
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/docx-superdoc/save',
    handler: async (req, res) => {
      if (cors(req, res)) return
      if (req.method !== 'PUT') return sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use PUT' } })
      if (!trustedHost(req)) return sendJson(res, 403, { ok: false, error: { code: 'forbidden', message: 'untrusted host' } })
      const url = urlOf(req)
      const sessionId = url.searchParams.get('sessionId')
      const rawPath = url.searchParams.get('path')
      if (sessionId === null || sessionId === '' || rawPath === null || rawPath === '') {
        return sendJson(res, 400, { ok: false, error: { code: 'bad-request', message: 'sessionId and path are required' } })
      }
      if (!/\.docx$/i.test(rawPath)) return sendJson(res, 400, { ok: false, error: { code: 'bad-request', message: 'only .docx files are writable' } })
      const cwd = sessionCwdOf(ctx, sessionId)
      const target = isAbsolute(rawPath) ? resolve(rawPath) : resolve(cwd, rawPath)
      const workspaceRoot = resolve(cwd, '..')
      if (!isWithin(workspaceRoot, target)) return sendJson(res, 403, { ok: false, error: { code: 'forbidden', message: 'path is outside the workspace' } })
      let bytes
      try {
        bytes = await readBody(req, 200 * 1024 * 1024)
      } catch (error) {
        return sendJson(res, 413, { ok: false, error: { code: 'too-large', message: String(error && error.message) } })
      }
      // Put back the centre-tab paragraphs that were only rewritten for
      // rendering: an untouched paragraph keeps its original bytes.
      const cached = preparedCache.get(target)
      if (cached !== undefined) {
        bytes = restoreOriginalSegments(bytes, cached.segments)
      }
      const tmp = join(dirname(target), '.dsh-docx-superdoc-' + randomUUID() + '.tmp')
      try {
        await writeFile(tmp, bytes)
        await rename(tmp, target)
      } catch (error) {
        try { await unlink(tmp) } catch (cleanupError) { /* ignore */ }
        return sendJson(res, 500, { ok: false, error: { code: 'fs-error', message: String(error && error.message) } })
      }
      sendJson(res, 200, { ok: true, bytes: bytes.length })
    },
  }))
}
