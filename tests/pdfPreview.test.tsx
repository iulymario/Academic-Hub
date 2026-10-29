import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PdfPreview from '../src/components/documents/PdfPreview'
import { getDocument } from 'pdfjs-dist'
import i18n, { i18nReady } from '../src/i18n'

const mock = vi.hoisted(() => ({ getPage: vi.fn(), destroy: vi.fn().mockResolvedValue(undefined), cancel: vi.fn(), cleanup: vi.fn(), count: 2 }))
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn(() => ({ promise: Promise.resolve({ numPages: mock.count, getPage: mock.getPage }), destroy: mock.destroy })),
}))
beforeEach(async () => {
  vi.clearAllMocks(); mock.count = 2
  await i18nReady; await i18n.changeLanguage('en')
  mock.getPage.mockImplementation(async () => ({
    getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
    render: () => ({ promise: Promise.resolve(), cancel: mock.cancel }), cleanup: mock.cleanup,
  }))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D)
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
const show = () => render(<PdfPreview blob={new Blob(['%PDF-1.7 mock bytes'])} name="Notes.pdf" />)
const region = () => screen.getByRole('region')
const firstPage = () => document.querySelector('[data-page="1"]') as HTMLElement
const pageHeight = () => parseFloat(firstPage().style.height)
const scroll = (top: number) => { region().scrollTop = top; fireEvent.scroll(region()) }

it('renders an ordered continuous stack from local bytes and supports optional navigation', async () => {
  const user = userEvent.setup(), view = show()
  await screen.findByRole('img', { name: 'Notes.pdf · page 1 of 2' })
  await screen.findByRole('img', { name: 'Notes.pdf · page 2 of 2' })
  expect([...document.querySelectorAll('[data-page]')].map(item => item.getAttribute('data-page'))).toEqual(['1', '2'])
  const options = vi.mocked(getDocument).mock.calls[0][0]!
  expect(options.data).toBeInstanceOf(Uint8Array); expect(options.url).toBeUndefined()
  expect(options.useWorkerFetch).toBe(false); expect(options.enableXfa).toBe(false)
  expect(document.querySelector('iframe, object, embed, script')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Next page' }))
  expect(region().scrollTop).toBeCloseTo(pageHeight() + 16)
  expect(screen.getByText('Page 2 of 2')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Previous page' }))
  expect(region().scrollTop).toBe(0)
  view.unmount(); expect(mock.destroy).toHaveBeenCalled()
})

it('updates the visible-page indicator from scrolling without clicking Next', async () => {
  show(); await screen.findByRole('img', { name: 'Notes.pdf · page 1 of 2' })
  scroll(pageHeight() + 16)
  expect(screen.getByText('Page 2 of 2')).toBeTruthy()
  expect((screen.getByRole('spinbutton') as HTMLInputElement).value).toBe('2')
  scroll(0); expect(screen.getByText('Page 1 of 2')).toBeTruthy()
  expect(region().getAttribute('tabindex')).toBe('0')
})

it('jumps to a valid page and ignores invalid page numbers', async () => {
  const user = userEvent.setup(); show()
  await screen.findByRole('img', { name: 'Notes.pdf · page 1 of 2' })
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '2' } })
  await user.click(screen.getByRole('button', { name: 'Go' }))
  expect(screen.getByText('Page 2 of 2')).toBeTruthy()
  const top = region().scrollTop
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '99' } })
  fireEvent.submit(screen.getByRole('spinbutton').closest('form')!)
  expect(region().scrollTop).toBe(top)
})

it('supports zoom and preserves the same page and fractional scroll anchor', async () => {
  const user = userEvent.setup(); show()
  const canvas = await screen.findByRole('img', { name: 'Notes.pdf · page 1 of 2' }) as HTMLCanvasElement
  const width = canvas.width
  scroll(pageHeight() + 16 + pageHeight() * .2)
  await user.click(screen.getByRole('button', { name: 'Zoom in' }))
  await screen.findByText('125%')
  await waitFor(() => expect(canvas.width).toBeGreaterThan(width))
  expect(region().scrollTop).toBeCloseTo(pageHeight() + 16 + pageHeight() * .2)
  expect(screen.getByText('Page 2 of 2')).toBeTruthy()
  expect(canvas.width * canvas.height).toBeLessThan(6_010_000)
  await user.click(screen.getByRole('button', { name: 'Fit width' }))
  await screen.findByText('200%')
})

it('fits the whole page inside the viewport and restores fit width', async () => {
  const user = userEvent.setup(); show()
  await screen.findByRole('img', { name: 'Notes.pdf · page 1 of 2' })
  await user.click(screen.getByRole('button', { name: 'Fit width' }))
  const widthHeight = pageHeight()
  await screen.findByText('200%')
  await user.click(screen.getByRole('button', { name: 'Fit page' }))
  expect(pageHeight()).toBeLessThan(widthHeight)
  expect(pageHeight()).toBeLessThanOrEqual(700 - 24)
  expect(screen.getByText('104%')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Fit page' }).getAttribute('aria-pressed')).toBe('true')
  await user.click(screen.getByRole('button', { name: 'Fit width' }))
  expect(pageHeight()).toBeCloseTo(widthHeight)
})

it('lazy renders only nearby pages in a long PDF and releases evicted canvases', async () => {
  mock.count = 100
  show()
  const oldCanvas = await screen.findByRole('img', { name: 'Notes.pdf · page 1 of 100' }) as HTMLCanvasElement
  expect(document.querySelectorAll('[data-page]').length).toBeLessThanOrEqual(4)
  expect(parseFloat((document.querySelectorAll('.pdf-spacer')[1] as HTMLElement).style.height)).toBeGreaterThan(60_000)
  expect(document.querySelectorAll('canvas').length).toBeLessThanOrEqual(4)
  expect(mock.getPage.mock.calls.every(([page]) => page <= 3)).toBe(true)
  scroll(19 * (pageHeight() + 16))
  await screen.findByRole('img', { name: 'Notes.pdf · page 20 of 100' })
  expect(screen.getByText('Page 20 of 100')).toBeTruthy()
  expect(document.querySelectorAll('canvas').length).toBeLessThanOrEqual(4)
  await waitFor(() => expect(oldCanvas.width).toBe(0))
  expect(mock.cleanup).toHaveBeenCalled()
  expect(mock.getPage).not.toHaveBeenCalledWith(80)
})

it('preserves page-specific aspect ratios for mixed page sizes', async () => {
  mock.getPage.mockImplementation(async (page: number) => ({
    getViewport: ({ scale }: { scale: number }) => ({ width: (page === 1 ? 600 : 800) * scale, height: (page === 1 ? 800 : 400) * scale }),
    render: () => ({ promise: Promise.resolve(), cancel: mock.cancel }), cleanup: mock.cleanup,
  }))
  show(); await screen.findByRole('img', { name: 'Notes.pdf · page 2 of 2' })
  const second = document.querySelector('[data-page="2"]') as HTMLElement
  expect(parseFloat(second.style.width) / parseFloat(second.style.height)).toBe(2)
})

it('reports PDF decoding failures and destroys the failed loading task', async () => {
  vi.mocked(getDocument).mockImplementationOnce(() => ({ promise: Promise.reject(new Error('Malformed PDF')), destroy: mock.destroy }) as any)
  const view = show()
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('Preview is unavailable'))
  expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull()
  view.unmount(); expect(mock.destroy).toHaveBeenCalled()
})

it('cancels active rendering and releases pixel memory on unmount', async () => {
  mock.count = 1
  let rejectRender: (error: Error) => void = () => {}
  const cancel = vi.fn(() => rejectRender(new Error('Cancelled')))
  const renderPage = vi.fn(() => ({ promise: new Promise<void>((_, reject) => { rejectRender = reject }), cancel }))
  mock.getPage.mockImplementation(async () => ({ getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }), render: renderPage, cleanup: mock.cleanup }))
  const view = show()
  await waitFor(() => expect(renderPage).toHaveBeenCalled())
  const canvas = document.querySelector('canvas')!
  view.unmount()
  expect(cancel).toHaveBeenCalledExactlyOnceWith()
  expect(mock.destroy).toHaveBeenCalled()
  await waitFor(() => expect(canvas.width).toBe(0))
})

it('disconnects its resize observer on close', async () => {
  const disconnect = vi.fn(), observe = vi.fn()
  vi.stubGlobal('ResizeObserver', class { observe = observe; disconnect = disconnect })
  const view = show(); await screen.findByRole('img', { name: 'Notes.pdf · page 1 of 2' })
  expect(observe).toHaveBeenCalled(); const before = disconnect.mock.calls.length
  view.unmount(); expect(disconnect.mock.calls.length).toBeGreaterThan(before)
})

it('keeps PDF controls bilingual without changing the document name', async () => {
  await i18n.changeLanguage('ro'); show()
  expect(screen.getByRole('button', { name: 'Mărește' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Micșorează' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Potrivește la lățime' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Potrivește pagina' })).toBeTruthy()
  await screen.findByRole('img', { name: 'Notes.pdf · pagina 1 din 2' })
})

it('reflows on viewport resize while preserving the page anchor', async () => {
  let resize: () => void = () => {}
  vi.stubGlobal('ResizeObserver', class { constructor(callback: () => void) { resize = callback } observe() {} disconnect() {} })
  show(); await screen.findByRole('img', { name: 'Notes.pdf · page 1 of 2' })
  scroll(pageHeight() + 16 + pageHeight() * .2)
  Object.defineProperties(region(), { clientWidth: { configurable: true, value: 500 }, clientHeight: { configurable: true, value: 600 } })
  const previousWidth = parseFloat(firstPage().style.width)
  const { act } = await import('@testing-library/react')
  await act(async () => resize())
  expect(parseFloat(firstPage().style.width)).toBeLessThan(previousWidth)
  expect(region().scrollTop).toBeCloseTo(pageHeight() + 16 + pageHeight() * .2)
  expect(screen.getByText('Page 2 of 2')).toBeTruthy()
})

it('keeps navigation and other pages available when one page render fails', async () => {
  mock.getPage.mockImplementation(async (page: number) => ({
    getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
    render: () => ({ promise: page === 2 ? Promise.reject(new Error('Broken page')) : Promise.resolve(), cancel: mock.cancel }), cleanup: mock.cleanup,
  }))
  show(); await screen.findByRole('img', { name: 'Notes.pdf · page 1 of 2' })
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('Preview is unavailable'))
  expect((screen.getByRole('button', { name: 'Next page' }) as HTMLButtonElement).disabled).toBe(false)
})

it('keeps loading stable in a measurable viewport while the PDF worker is pending', async () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
  const observe = vi.fn()
  vi.stubGlobal('ResizeObserver', class { observe = observe; disconnect() {} })
  vi.mocked(getDocument).mockImplementationOnce(() => ({ promise: new Promise(() => {}), destroy: mock.destroy }) as any)
  const view = show()
  await waitFor(() => expect(getDocument).toHaveBeenCalled())
  expect(observe.mock.calls.length).toBeLessThanOrEqual(2)
  expect(screen.getByRole('status')).toBeTruthy()
  view.unmount(); expect(mock.destroy).toHaveBeenCalled()
})

it.each([1024, 1440, 1920])('defaults to normalized 100%% at half the previous fit-width size in a %ipx viewport', async width => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800)
  show()
  await screen.findByRole('img', { name: 'Notes.pdf · page 1 of 2' })
  expect(screen.getByText('100%')).toBeTruthy()
  const page = firstPage(), cssWidth = parseFloat(page.style.width)
  expect(cssWidth).toBeCloseTo((width - 24) * .5)
  expect(cssWidth).toBeLessThan(width - 24)
  expect(cssWidth / pageHeight()).toBeCloseTo(600 / 800)
  expect(screen.getByRole('button', { name: 'Fit width' }).getAttribute('aria-pressed')).toBe('false')
  expect(screen.getByRole('button', { name: 'Fit page' }).getAttribute('aria-pressed')).toBe('false')
})

it('uses 25-point zoom steps relative to the new baseline, including 50–200%', async () => {
  const user = userEvent.setup(); show()
  await screen.findByRole('img', { name: 'Notes.pdf · page 1 of 2' })
  const baseWidth = parseFloat(firstPage().style.width)
  for (const percent of [75, 50]) {
    await user.click(screen.getByRole('button', { name: 'Zoom out' }))
    expect(screen.getByText(`${percent}%`)).toBeTruthy()
    expect(parseFloat(firstPage().style.width)).toBeCloseTo(baseWidth * percent / 100)
  }
  expect((screen.getByRole('button', { name: 'Zoom out' }) as HTMLButtonElement).disabled).toBe(true)
  for (const percent of [75, 100, 125, 150, 175, 200]) {
    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(screen.getByText(`${percent}%`)).toBeTruthy()
    expect(parseFloat(firstPage().style.width)).toBeCloseTo(baseWidth * percent / 100)
  }
})

it('reports fit scaling against the normalized baseline and snaps back to standard zoom levels', async () => {
  const user = userEvent.setup(); show()
  await screen.findByRole('img', { name: 'Notes.pdf · page 1 of 2' })
  const baseWidth = parseFloat(firstPage().style.width)
  await user.click(screen.getByRole('button', { name: 'Fit width' }))
  expect(screen.getByText('200%')).toBeTruthy()
  expect(parseFloat(firstPage().style.width)).toBeCloseTo(baseWidth * 2)
  await user.click(screen.getByRole('button', { name: 'Fit page' }))
  expect(screen.getByText('104%')).toBeTruthy()
  expect(pageHeight()).toBeCloseTo(676)
  await user.click(screen.getByRole('button', { name: 'Zoom in' }))
  expect(screen.getByText('125%')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Fit page' }))
  await user.click(screen.getByRole('button', { name: 'Zoom out' }))
  expect(screen.getByText('100%')).toBeTruthy()
  expect(parseFloat(firstPage().style.width)).toBeCloseTo(baseWidth)
})

it('resets a newly opened PDF to normalized 100% after using a fit mode', async () => {
  const user = userEvent.setup(), view = show()
  await screen.findByRole('img', { name: 'Notes.pdf · page 1 of 2' })
  await user.click(screen.getByRole('button', { name: 'Fit width' }))
  expect(screen.getByText('200%')).toBeTruthy()
  view.rerender(<PdfPreview blob={new Blob(['%PDF-1.7 another local PDF'])} name="New.pdf" />)
  await screen.findByRole('img', { name: 'New.pdf · page 1 of 2' })
  expect(screen.getByText('100%')).toBeTruthy()
  expect(parseFloat(firstPage().style.width)).toBeCloseTo(488)
})

it('retains sharp high-DPI rendering independently of the normalized displayed zoom', async () => {
  vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(2)
  show()
  const canvas = await screen.findByRole('img', { name: 'Notes.pdf · page 1 of 2' }) as HTMLCanvasElement
  expect(screen.getByText('100%')).toBeTruthy()
  expect(parseFloat(canvas.style.width)).toBeCloseTo(488)
  expect(canvas.width).toBe(Math.ceil(parseFloat(canvas.style.width) * 2))
  expect(canvas.height).toBe(Math.ceil(parseFloat(canvas.style.height) * 2))
})
