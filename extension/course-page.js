/* Explicit user action only. No requests, completion/grade or participant inspection. */
(async () => {
  const diagnostics = { pathname: '/unsupported', courseId: null, headingExists: false, sectionCount: 0, activityCount: 0 }
  const finish = result => {
    const safe = { ...diagnostics, ...(result.reason ? { reason: result.reason } : {}), ...(result.field ? { field: result.field } : {}) }
    console.info('[Academic Hub sync extraction]', safe)
    return { ...result, diagnostics: safe }
  }
  try {
  const page = new URL(location.href), ids = page.searchParams.getAll('id')
  diagnostics.pathname = page.pathname === '/course/view.php' ? page.pathname : '/unsupported'
  if (page.hostname !== 'elearning.unitbv.ro' || page.origin !== 'https://elearning.unitbv.ro' || page.username || page.password || page.pathname !== '/course/view.php') return finish({ error: 'unsupportedPage', reason: 'unsupported_page' })
  if (ids.length !== 1 || !/^[1-9]\d{0,11}$/.test(ids[0])) return finish({ error: 'missingCourseId', reason: 'missing_course_id' })
  diagnostics.courseId = ids[0]
  const url = `${location.origin}/course/view.php?id=${ids[0]}`
  const visible = element => {
    if (!(element instanceof HTMLElement)) return false
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (node.hidden || node.matches('.sr-only, .visually-hidden, .accesshide') || style.display === 'none' ||
          style.visibility === 'hidden' || style.visibility === 'collapse' || style.opacity === '0') return false
    }
    return element.getClientRects().length > 0 || getComputedStyle(element).display === 'contents'
  }
  const text = (element, sectionTitle = false) => [...element.childNodes].map(node => node.nodeType === Node.TEXT_NODE ? node.textContent :
    node instanceof HTMLElement && visible(node) && !node.matches('script, style, input, textarea, select, button, .activity-completion, [data-region="completion-info"]') &&
    !(sectionTitle && (node.matches('.section-actions, .section-collapsemenu, .collapsible-actions, [data-action="collapseall"], [data-action="expandall"]') ||
      (node.matches('a, [role=button]') && /^(?:Collapse all|Expand all|Restrânge tot|Extinde tot|Restrânge toate|Extinde toate)$/i.test(node.textContent.trim())))) ? text(node, sectionTitle) : '').join(' ').replace(/\s+/g, ' ').trim()
  function target(link) {
    try {
      const value = new URL(link.getAttribute('href'), page.origin + page.pathname)
      if (value.origin !== page.origin || value.username || value.password) return null
      const module = value.pathname.match(/^\/mod\/(resource|folder|forum|assign|url|quiz|page)\/view\.php$/)?.[1], id = value.searchParams.getAll('id')
      if (module && id.length === 1 && /^[1-9]\d{0,11}$/.test(id[0])) return { url: `${page.origin}${value.pathname}?id=${id[0]}`, module }
      if (/^\/pluginfile\.php\/\d+\/(?:mod_resource|mod_folder)\//.test(value.pathname)) return { url: `${page.origin}${value.pathname}`, module: 'resource' }
    } catch { /* Ignore unsafe/unavailable links. */ }
    return null
  }
  function scan() {
    const current = new URL(location.href)
    if (current.origin !== page.origin || current.pathname !== '/course/view.php' || current.searchParams.getAll('id').length !== 1 || current.searchParams.get('id') !== ids[0]) {
      diagnostics.pathname = current.pathname === '/course/view.php' ? current.pathname : '/unsupported'
      diagnostics.courseId = /^[1-9]\d{0,11}$/.test(current.searchParams.get('id') || '') ? current.searchParams.get('id') : null
      return { error: 'unsupportedPage', reason: 'page_changed' }
    }
    const heading = [...document.querySelectorAll('#page-header h1, .page-header-headings h1, main h1, #region-main h1')].find(node => visible(node) && text(node)) || [...document.querySelectorAll('#page-header .page-header-headings h2, #page-header .context-header h2')].find(node => visible(node) && text(node))
    diagnostics.headingExists = Boolean(heading)
    const title = heading ? text(heading) : ''
    if (!title) return { error: 'missingCourseTitle', reason: 'missing_course_title' }
    if (title.length > 500) return { error: 'invalidResponseSchema', reason: 'course_title', field: 'courses[0].title' }
    const selector = '[data-for="section"], li.section, .course-section, [data-sectionid][id^="section-"]'
    const nodes = [...document.querySelectorAll(selector)].filter(node => visible(node) && !node.parentElement?.closest(selector))

    const sections = [], seenSections = new Set(), seenActivities = new Set()
    let skipped = 0
    for (const node of nodes) {
      const name = [...node.querySelectorAll('.sectionname, [data-for="section_title"], .section-title, h2, h3')].find(item => visible(item) && text(item, true) && item.closest(selector) === node)
      if (!name) { skipped++; continue }
      const sectionTitle = text(name, true), genuineId = node.getAttribute('data-id')
      const number = node.getAttribute('data-number') || node.getAttribute('data-sectionid') || node.id.match(/^section-(\d+)$/)?.[1]
      // Local identity keys derived from observed DOM, not fabricated Moodle IDs.
      const id = genuineId && /^\d+$/.test(genuineId) ? `id:${genuineId}` : number && /^\d+$/.test(number) ? `number:${number}` : `name:${sectionTitle}`
      if (seenSections.has(id) || !sectionTitle || sectionTitle.length > 500) { skipped++; continue }
      seenSections.add(id)
      const activities = [], activitySelector = 'li.activity, [data-for="cmitem"], [data-region="activity-card"]'
      const items = [...node.querySelectorAll(activitySelector)].filter(item => visible(item) && item.closest(selector) === node && !item.parentElement?.closest(activitySelector))
      for (const item of items) {
        const linked = [...item.querySelectorAll('.activityname a, .activityinstance a, a.aalink, a[href]')].filter(visible)
          .map(link => ({ link, target: target(link) })).find(entry => entry.target && text(entry.link))
        if (!linked || seenActivities.has(linked.target.url)) { if (!linked) skipped++; continue }
        const activityUrl = linked.target.url
        if (activityUrl.length > 2048) { skipped++; continue }
        const nameNode = [...linked.link.querySelectorAll('.instancename, .activityname')].find(visible) || linked.link
        const activityTitle = text(nameNode)
        if (!activityTitle || activityTitle.length > 500) { skipped++; continue }
        const type = { resource: 'file', folder: 'folder', forum: /^(?:Anunțuri|Anunturi|Announcements|News forum)$/i.test(activityTitle) ? 'announcement' : 'forum', assign: 'assignment', url: 'link', quiz: 'quiz', page: 'page' }[linked.target.module]
        const badge = [...item.querySelectorAll('.activitybadge, .activity-badge, [data-region="activity-badge"]')].find(element => visible(element) && /^\.?[a-z0-9]{1,10}$/i.test(text(element)))
        const extension = type === 'file' ? activityTitle.match(/\.([a-z0-9]{1,10})$/i)?.[1]?.toLowerCase() || (badge ? text(badge).replace(/^\./, '').toLowerCase() : undefined) : undefined
        const due = [...item.querySelectorAll('[data-region="activity-dates"] > *, .activity-dates > *, .due-date, [data-region="due-date"]')]
          .find(element => visible(element) && text(element) && (element.matches('.due-date, [data-region="due-date"]') || /(?:\bdue\b|deadline|termen|scaden|predare|predat|dat[ăa] limit[ăa]|până la|pana la|\bcloses\b|închide|inchide)/i.test(text(element))))
        const deadlineText = type !== 'page' && due ? text(due).slice(0, 300) : undefined
        seenActivities.add(activityUrl)
        activities.push({ title: activityTitle, type, url: activityUrl, ...(type === 'page' ? { moodleId: Number(new URL(activityUrl).searchParams.get('id')) } : {}), ...(extension ? { extension } : {}), ...(deadlineText ? { deadlineText } : {}) })
        if (seenActivities.size > 1000) return { error: 'tooManyActivities' }
      }
      const position = number && /^\d+$/.test(number) && Number(number) <= 1000 ? Number(number) : sections.length
      sections.push({ id, title: sectionTitle, position, activities })
      if (sections.length > 100) return { error: 'tooManyActivities' }
    }
    diagnostics.sectionCount = sections.length
    diagnostics.activityCount = seenActivities.size
    const teacher = [...document.querySelectorAll('#page-header .teachers a, #page-header .teacher-name, #region-main > .course-teachers .teacher-name')].find(element => visible(element) && text(element))
    const professor = teacher ? text(teacher) : ''
    return { courses: [{ title, ...(professor && professor.length <= 300 ? { professor } : {}), url, source: 'unitbv-visible-dom', sections }], skipped, ...(seenActivities.size === 0 ? { warning: 'emptyCourse' } : {}) }
  }
  let result
  for (let attempt = 1; attempt <= 9; attempt++) {
    result = scan()
    if (result.error === 'tooManyActivities') return finish(result)
    if (attempt < 9) await new Promise(resolve => setTimeout(resolve, 400))
  }
  return finish(result)
  } catch { return finish({ error: 'extractionFailure', reason: 'extraction_exception' }) }
})()
