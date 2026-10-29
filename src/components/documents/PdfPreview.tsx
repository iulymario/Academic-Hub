import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist'
import { useLocale } from '../../i18n/useLocale'
import { blobBytes } from '../../documents/files'

type Size = { width: number; height: number }
type Mode = 'width' | 'page' | 'custom'
type PageLayout = { page: number; top: number; width: number; height: number }
// Binary search keeps scroll work independent of the document's total page count.
function pageAtOffset(pages: PageLayout[], offset: number) {
  let low = 0, high = pages.length - 1
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (pages[middle].top + pages[middle].height + GAP <= offset) low = middle + 1
    else high = middle
  }
  return low
}
const GAP = 16
// Displayed 100% is the old width-relative 50%; fit modes retain their real viewport sizing.
const BASE_SCALE_FACTOR = .5
const ZOOM_STEP = .25
const MIN_ZOOM = .5
const MAX_ZOOM = 3
const DEFAULT_SIZE: Size = { width: 600, height: 800 }
const validSize = (size: Size) => size.width > 0 && size.height > 0 && Number.isFinite(size.width) && Number.isFinite(size.height)

/** Only mounted near the viewport. Pixels only: no PDF scripts, forms, HTML or remote URLs. */
function PdfPage({ pdf, page, width, height, label, onSize }: {
  pdf: PDFDocumentProxy; page: number; width: number; height: number; label: string; onSize: (page: number, size: Size) => void
}) {
  const { t } = useTranslation()
  const canvas = useRef<HTMLCanvasElement>(null)
  const reportSize = useRef(onSize)
  useLayoutEffect(() => { reportSize.current = onSize }, [onSize])
  const previousRender = useRef<Promise<void>>(Promise.resolve())
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  useEffect(() => {
    let active = true, task: RenderTask | undefined, documentPage: PDFPageProxy | undefined
    const element = canvas.current!
    setState('loading')
    void (async () => {
      // A zoom change must finish cancelling the previous render before reusing its canvas.
      await previousRender.current
      if (!active) return
      documentPage = await pdf.getPage(page)
      if (!active) { documentPage.cleanup(); return }
      const original = documentPage.getViewport({ scale: 1 })
      if (!validSize(original)) throw new Error('Invalid page size')
      reportSize.current(page, { width: original.width, height: original.height })
      const cssScale = width / original.width
      const scale = Math.min(cssScale * Math.min(window.devicePixelRatio || 1, 2), Math.sqrt(6_000_000 / (original.width * original.height)))
      const viewport = documentPage.getViewport({ scale })
      element.width = Math.ceil(viewport.width); element.height = Math.ceil(viewport.height)
      const context = element.getContext('2d')
      if (!context) throw new Error('Canvas unavailable')
      task = documentPage.render({ canvas: element, canvasContext: context, viewport })
      previousRender.current = task.promise.then(() => {}, () => {})
      await task.promise
      if (active) setState('ready')
    })().catch(() => { if (active) setState('error') })
    return () => {
      active = false; task?.cancel()
      // Release pixel memory, including when a page leaves the virtual window.
      void previousRender.current.then(() => { if (!element.isConnected) { element.width = 0; element.height = 0; documentPage?.cleanup() } }).catch(() => {})
    }
  }, [pdf, page, width, height])
  return <>
    <canvas ref={canvas} role="img" aria-label={label} style={{ width, height, visibility: state === 'ready' ? 'visible' : 'hidden' }} />
    {state !== 'ready' && <p className="pdf-page-message" role={state === 'error' ? 'alert' : 'status'}>{t(state === 'error' ? 'documents.previewError' : 'documents.loading')}</p>}
  </>
}

/** Local continuous reader. Only visible pages and one neighbour on each side have canvases. */
export default function PdfPreview({ blob, name }: { blob: Blob; name: string }) {
  const { t } = useTranslation()
  const { number } = useLocale()
  const scroller = useRef<HTMLDivElement>(null)
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [sizes, setSizes] = useState<Record<number, Size>>({})
  const [viewport, setViewport] = useState({ width: 1000, height: 700 })
  const [fitReference, setFitReference] = useState<Size | null>(null)
  const [mode, setMode] = useState<Mode>('custom'), [zoom, setZoom] = useState(1)
  const [page, setPage] = useState(1), [jump, setJump] = useState('1')
  const [position, setPosition] = useState(0), [error, setError] = useState(false)
  const anchor = useRef<{ page: number; fraction: number; left: number; scale: number } | null>(null)
  useEffect(() => {
    let active = true, task: PDFDocumentLoadingTask | undefined
    anchor.current = null
    if (scroller.current) scroller.current.scrollTop = 0
    setPdf(null); setSizes({}); setPage(1); setJump('1'); setMode('custom'); setFitReference(null); setZoom(1); setError(false); setPosition(0)
    void (async () => {
      const [library, worker, bytes] = await Promise.all([
        import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url'), blobBytes(blob),
      ])
      if (!active) return
      library.GlobalWorkerOptions.workerSrc = worker.default
      task = library.getDocument({ data: new Uint8Array(bytes),
        useWorkerFetch: false, disableAutoFetch: true, disableStream: true, enableXfa: false })
      const document = await task.promise
      const first = await document.getPage(1)
      const size = first.getViewport({ scale: 1 })
      if (!validSize(size)) throw new Error('Invalid page size')
      if (active) { setSizes({ 1: { width: size.width, height: size.height } }); setPdf(document) }
    })().catch(() => { if (active) setError(true) })
    return () => { active = false; void task?.destroy().catch(() => {}) }
  }, [blob])
  const fallback = sizes[1] || DEFAULT_SIZE
  const reference = fitReference || fallback
  const widthScale = Math.max(100, viewport.width - 24) / reference.width
  const baseScale = BASE_SCALE_FACTOR * Math.max(100, viewport.width - 24) / fallback.width
  // Fit modes use a stable reference chosen by the fit action, avoiding resizing the document on every scroll.
  const scale = mode === 'width' ? widthScale : mode === 'page'
    ? Math.min(widthScale, Math.max(100, viewport.height - 24) / reference.height) : zoom * baseScale
  const pages = useMemo(() => {
    let top = 0
    return Array.from({ length: pdf?.numPages || 0 }, (_, index) => {
      const size = sizes[index + 1] || fallback
      const item = { page: index + 1, top, width: size.width * scale, height: size.height * scale }
      top += item.height + GAP
      return item
    })
  }, [pdf, sizes, fallback, scale])
  const rememberAnchor = useCallback(() => {
    const element = scroller.current
    if (!element || !pages.length) return
    const current = pages[pageAtOffset(pages, element.scrollTop)]
    anchor.current = { page: current.page, fraction: (element.scrollTop - current.top) / current.height, left: element.scrollLeft, scale }
  }, [pages, scale])
  const updatePosition = useCallback(() => {
    const element = scroller.current
    if (!element || !pages.length) return
    const top = element.scrollTop
    // The page occupying the largest part of the viewport determines the indicator.
    const first = pageAtOffset(pages, top)
    let best = pages[first], visible = -1
    for (let index = first; index < pages.length; index++) {
      const item = pages[index]
      const overlap = Math.max(0, Math.min(item.top + item.height, top + (element.clientHeight || viewport.height)) - Math.max(item.top, top))
      if (overlap > visible) { visible = overlap; best = item }
      if (item.top > top + (element.clientHeight || viewport.height)) break
    }
    setPosition(top); setPage(best.page); setJump(String(best.page))
  }, [pages, viewport.height])
  useLayoutEffect(() => {
    const element = scroller.current, saved = anchor.current
    if (element && saved && pages[saved.page - 1]) {
      const item = pages[saved.page - 1]
      element.scrollTop = item.top + saved.fraction * item.height
      element.scrollLeft = saved.left * scale / saved.scale
      anchor.current = null
    }
    updatePosition()
  }, [pages, scale, updatePosition])
  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const measure = () => {
      if (!element.clientWidth || !element.clientHeight) return
      if (element.clientWidth === viewport.width && element.clientHeight === viewport.height) return
      rememberAnchor(); setViewport({ width: element.clientWidth, height: element.clientHeight })
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(element); window.addEventListener('resize', measure)
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure) }
  }, [pdf, error, rememberAnchor, viewport.width, viewport.height])
  const onSize = useCallback((index: number, size: Size) => {
    if (sizes[index]?.width === size.width && sizes[index]?.height === size.height) return
    rememberAnchor(); setSizes(previous => ({ ...previous, [index]: size }))
  }, [sizes, rememberAnchor])
  function navigate(target: number) {
    if (!Number.isInteger(target) || !pages[target - 1] || !scroller.current) return
    scroller.current.scrollTop = pages[target - 1].top
    updatePosition()
  }
  function changeZoom(next: number) { rememberAnchor(); setMode('custom'); setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next))) }
  const relativeZoom = scale / baseScale
  const stackWidth = useMemo(() => pages.reduce((max, item) => Math.max(max, item.width), viewport.width - 24), [pages, viewport.width])
  const totalHeight = pages.length ? pages[pages.length - 1].top + pages[pages.length - 1].height + GAP : 0
  const firstVisible = pageAtOffset(pages, position)
  let lastVisible = firstVisible
  while (lastVisible + 1 < pages.length && pages[lastVisible + 1].top < position + viewport.height) lastVisible++
  const start = Math.max(0, firstVisible - 1), end = Math.min(pages.length - 1, lastVisible + 1)
  return <div className="pdf-viewer">
    {error ? <p role="alert">{t('documents.previewError')}</p> : <>
      <div className="pdf-toolbar">
        <div className="pdf-controls">
          <button type="button" className="button secondary" disabled={!pdf || page <= 1} onClick={() => navigate(page - 1)}>{t('documents.previousPage')}</button>
          <span aria-live="polite">{t('viewer.pageIndicator', { page: number(page), total: number(pdf?.numPages || 0) })}</span>
          <button type="button" className="button secondary" disabled={!pdf || page >= pdf.numPages} onClick={() => navigate(page + 1)}>{t('documents.nextPage')}</button>
          <form className="pdf-jump" onSubmit={event => { event.preventDefault(); navigate(Number(jump)) }}>
            <label>{t('viewer.jump')}<input type="number" min="1" max={pdf?.numPages || 1} value={jump} disabled={!pdf} onChange={event => setJump(event.target.value)} /></label>
            <button type="submit" className="button secondary" disabled={!pdf}>{t('viewer.go')}</button>
          </form>
        </div>
        <div className="pdf-zoom-controls" role="group" aria-label={t('viewer.zoomLabel')}>
          <button type="button" className="button secondary" disabled={!pdf || relativeZoom <= MIN_ZOOM} onClick={() => changeZoom((Math.ceil(relativeZoom / ZOOM_STEP - 1e-8) - 1) * ZOOM_STEP)}>{t('viewer.zoomOut')}</button>
          <span>{number(relativeZoom, { style: 'percent', maximumFractionDigits: 0 })}</span>
          <button type="button" className="button secondary" disabled={!pdf || relativeZoom >= MAX_ZOOM} onClick={() => changeZoom((Math.floor(relativeZoom / ZOOM_STEP + 1e-8) + 1) * ZOOM_STEP)}>{t('viewer.zoomIn')}</button>
          <button type="button" className="button secondary" disabled={!pdf} aria-pressed={mode === 'width'} onClick={() => { rememberAnchor(); setFitReference(sizes[page] || fallback); setMode('width') }}>{t('viewer.fit')}</button>
          <button type="button" className="button secondary" disabled={!pdf} aria-pressed={mode === 'page'} onClick={() => { rememberAnchor(); setFitReference(sizes[page] || fallback); setMode('page') }}>{t('viewer.fitPage')}</button>
        </div>
      </div>
      {!pdf && <p role="status">{t('documents.loading')}</p>}
      <div ref={scroller} className="pdf-canvas-container" tabIndex={0} role="region" aria-label={t('viewer.canvasLabel')} onScroll={updatePosition}>
        <div className="pdf-page-stack" style={{ minWidth: stackWidth }}>
          <div aria-hidden="true" className="pdf-spacer" style={{ height: pages[start]?.top || 0 }} />
          {pages.slice(start, end + 1).map(item => <div key={item.page} className="pdf-page" data-page={item.page} style={{ width: item.width, height: item.height, marginBottom: GAP }}>
            {pdf && <PdfPage pdf={pdf} page={item.page} width={item.width} height={item.height} onSize={onSize} label={t('documents.pdfPage', { name, page: number(item.page), total: number(pdf.numPages) })} />}
          </div>)}
          <div aria-hidden="true" className="pdf-spacer" style={{ height: pages[end] ? totalHeight - pages[end].top - pages[end].height - GAP : 0 }} />
        </div>
      </div>
      <span className="sr-only">{t('documents.pdfNote')}</span>
    </>}
  </div>
}
