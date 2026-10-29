/** Explicit current-page inspection only. No fetch, hidden state or form inspection. */
export async function inspectFolderPage(expectedUrl) {
  const visible = element => {
    if (!(element instanceof HTMLElement)) return false
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (node.hidden || node.matches('.sr-only,.visually-hidden,.accesshide') || style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse' || style.opacity === '0') return false
    }
    return element.getClientRects().length > 0 || getComputedStyle(element).display === 'contents'
  }
  const text = element => [...element.childNodes].map(node => node.nodeType === Node.TEXT_NODE ? node.textContent :
    node instanceof HTMLElement && visible(node) && !node.matches('script,style,input,textarea,select,button') ? text(node) : '').join(' ').replace(/\s+/g, ' ').trim()
  const identity = value => {
    const url = new URL(value)
    if (url.origin !== 'https://elearning.unitbv.ro' || url.username || url.password || url.pathname !== '/mod/folder/view.php' || url.searchParams.getAll('id').length !== 1 || !/^[1-9]\d{0,11}$/.test(url.searchParams.get('id') || '')) throw new Error()
    return `${url.origin}${url.pathname}?id=${url.searchParams.get('id')}`
  }
  try {
    if (identity(location.href) !== identity(expectedUrl)) return { error: 'folderUnsupported' }
    let result
    for (let scan = 0; scan < 9; scan++) {
      if (identity(location.href) !== identity(expectedUrl)) return { error: 'folderUnsupported' }
      // Upstream mod_folder/folder renders the file tree inside folder_tree*.
      const candidates = [...document.querySelectorAll('[id^="folder_tree"], .foldertree, [data-region="folder-tree"]')].filter(visible)
      const roots = candidates.filter(root => !candidates.some(parent => parent !== root && parent.contains(root)))
      const files = new Map(); let skipped = 0, hiddenLinks = false
      for (const root of roots) for (const link of root.querySelectorAll('a[href]')) {
        if (!visible(link)) { if (!link.closest('.sr-only,.visually-hidden,.accesshide')) hiddenLinks = true; continue }
        try {
          const url = new URL(link.getAttribute('href'), location.href)
          if (url.origin !== 'https://elearning.unitbv.ro' || url.username || url.password ) { skipped++; continue }
          const queryFile = url.pathname === '/pluginfile.php' && url.searchParams.getAll('file').length === 1 ? url.searchParams.get('file') : null
          const path = queryFile || url.pathname.replace(/^\/pluginfile\.php/, '')
          if ((!queryFile && !url.pathname.startsWith('/pluginfile.php/')) || !/^\/\d+\/mod_folder\/content\/\d+\/.+/.test(path)) { skipped++; continue }
          const decoded = decodeURIComponent(path)
          if (decoded.split('/').some(part => part === '.' || part === '..') || /[\\\u0000-\u001f\u007f]/.test(decoded)) { skipped++; continue }
          const filename = [...link.querySelectorAll('.fp-filename, .filename, [data-region="file-name"]')].find(visible)
          // A filename in the actual observed URL is usable metadata, not a fabricated URL/name.
          // The real download response still determines the stored attachment filename.
          const title = (filename ? text(filename) : text(link)) || decoded.split('/').pop()
          if (!title || title.length > 500) { skipped++; continue }
          const extension = title.match(/\.([a-z0-9]{1,10})$/i)?.[1]?.toLowerCase()
          const canonical = queryFile ? `${url.origin}${url.pathname}?${new URLSearchParams({ file: queryFile })}` : `${url.origin}${url.pathname}`
          files.set(canonical, { title, type: 'file', url: canonical, parentFolderUrl: identity(expectedUrl), ...(extension ? { extension } : {}) })
          if (files.size > 1000) return { error: 'folderLimit' }
        } catch { skipped++ }
      }
      result = { files: [...files.values()], skipped, trees: roots.length, requiresInteraction: hiddenLinks || roots.some(root => root.querySelector('[aria-expanded="false"], .ygtvtp, .ygtvlp') || [...root.querySelectorAll('ul')].some(list => !visible(list))) }
      if (scan < 8) await new Promise(resolve => setTimeout(resolve, 400))
    }
    if (!result.trees) return { error: 'folderUnsupported' }
    if (!result.files.length) return { error: 'folderEmpty' }
    return result
  } catch { return { error: 'folderUnsupported' } }
}
