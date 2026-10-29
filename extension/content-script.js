/* Injected ONLY following Detect. Nine scans over 3.2s; no persistent listeners or network access. */
(async () => {
  const allowedPaths = ['/', '/my', '/my/', '/my/index.php', '/my/courses.php']
  const pageError = () => location.origin !== 'https://elearning.unitbv.ro' ? 'notUnitbv' :
    !allowedPaths.includes(location.pathname) ? 'dashboardOnly' : null
  if (pageError()) return { error: pageError() }
  const layouts = [
    ['coursebox', '.coursebox'], ['courseIdCard', '.card[data-course-id]'],
    ['dashboardCard', '.dashboard-card'], ['courseContent', '[data-region="course-content"]'],
    ['courseInfo', '.course-info-container'], ['courseName', '.coursename'],
  ]
  const selector = layouts.map(([, value]) => value).join(', ')
  const visible = element => {
    if (!(element instanceof HTMLElement)) return false
    for (let parent = element; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent)
      // aria-hidden describes accessibility, not visual visibility. Moodle puts its
      // displayed course title in aria-hidden=true next to an sr-only full title.
      if (parent.hidden || parent.matches('.sr-only, .visually-hidden') || style.display === 'none' ||
          style.visibility === 'hidden' || style.visibility === 'collapse' || style.opacity === '0' ||
          style.contentVisibility === 'hidden') return false
    }
    return element.getClientRects().length > 0 || getComputedStyle(element).display === 'contents'
  }
  const visibleText = element => [...element.childNodes].map(node => node.nodeType === Node.TEXT_NODE ? node.textContent :
    node instanceof HTMLElement && visible(node) && !node.matches('.sr-only, .visually-hidden, script, style, input, textarea, select, button') ? visibleText(node) : '').join(' ')
  const text = element => visibleText(element).replace(/\s+/g, ' ').trim()
  function courseLink(link) {
    if (!visible(link)) return null
    try {
      const url = new URL(link.getAttribute('href'), location.origin + location.pathname)
      const ids = url.searchParams.getAll('id')
      if (url.origin !== location.origin || url.username || url.password || url.pathname !== '/course/view.php' ||
          ids.length !== 1 || !/^[1-9]\d{0,11}$/.test(ids[0])) return null
      // Only retain the real course link's ID; discard unrelated query parameters and fragments.
      return `${location.origin}/course/view.php?id=${ids[0]}`
    } catch { return null }
  }
  function scan(attempts) {
    const candidates = [...document.querySelectorAll(selector)]
    const shown = candidates.filter(visible)
    const linksFor = element => {
      const links = [...(element.matches('a[href]') ? [element] : []), ...element.querySelectorAll('a[href]')]
      return links.map(link => ({ link, url: courseLink(link) })).filter(item => item.url)
    }
    const entries = shown.map(element => ({ element, links: linksFor(element) }))
    // Containers holding several courses are not single cards. Nested title/info elements
    // are handled by their single-course parent, preventing duplicate cards and teacher leakage.
    const single = entries.filter(entry =>
      !entry.element.querySelector('.coursebox, .card[data-course-id], .dashboard-card, [data-region="course-content"]') &&
      new Set(entry.links.map(item => item.url)).size <= 1)
    const cards = single.filter(entry => !single.some(parent => parent !== entry && parent.element.contains(entry.element)))
    const diagnostics = { attempts, candidates: candidates.length, visibleCandidates: shown.length,
      cards: cards.length, validCourseLinks: new Set(entries.flatMap(entry => entry.links.map(item => item.url))).size,
      missingLinks: 0, unsupportedCards: 0, layouts: layouts.filter(([, value]) => shown.some(element => element.matches(value))).map(([name]) => name) }
    const courses = new Map()
    for (const { element, links } of cards) {
      if (!links.length) { diagnostics.missingLinks++; continue }
      const url = links[0].url
      const names = [...(element.matches('.coursename, [data-region="course-name"], .course-name') ? [element] : []),
        ...element.querySelectorAll('.coursename, [data-region="course-name"], .course-name')]
      const name = names.find(node => visible(node) && text(node))
      // Image-only links are common; prefer an explicit visible course-name element.
      const titledLink = links.find(item => text(item.link))?.link
      const title = name ? text(name) : titledLink ? text(titledLink) : ''
      const teachers = [...element.querySelectorAll('.teachers a, [data-region="course-teacher"], .course-teacher, .teacher-name'),
        ...element.querySelectorAll('.teachers')]
      const teacher = teachers.find(node => visible(node) && text(node))
      let professor = teacher ? text(teacher) : ''
      if (!professor) {
        const lines = [...element.querySelectorAll('.course-info-container [data-field=teacher], .course-teachers, .teacher')]
        const marked = lines.filter(visible).map(text).map(line => line.match(/^(?:Profesor|Prof\.?|Titular|Teacher|Lecturer)\s*:\s*(.{1,300})$/i)?.[1]).find(Boolean)
        professor = marked || ''
      }
      professor = professor.replace(/^(?:Profesor|Prof\.?|Titular|Teacher|Lecturer)\s*:\s*/i, '')
      if (!title || title.length > 500 || professor.length > 300) { diagnostics.unsupportedCards++; continue }
      const previous = courses.get(url)
      courses.set(url, { title, ...(professor || previous?.professor ? { professor: professor || previous.professor } : {}), url, source: 'unitbv-visible-dom' })
      if (courses.size > 200) return { error: 'tooMany', diagnostics }
    }
    // Some Moodle list/summary themes expose only named links inside myoverview.
    // Never use this fallback for recent-course blocks or a general site-wide link list.
    for (const link of document.querySelectorAll('.block_myoverview a[href], [data-region="myoverview"] a[href], [data-region="course-overview"] a[href]')) {
      const url = courseLink(link)
      if (!url || courses.has(url)) continue
      const title = text(link)
      if (!title || title.length > 500 || /^(?:Open|View|Access|Deschide|Vezi)$/i.test(title)) continue
      courses.set(url, { title, url, source: 'unitbv-visible-dom' })
      if (courses.size > 200) return { error: 'tooMany', diagnostics }
    }
    if (courses.size) return { courses: [...courses.values()], skipped: diagnostics.missingLinks + diagnostics.unsupportedCards, diagnostics }
    if (diagnostics.missingLinks) return { error: 'missingLinks', diagnostics }
    if (shown.length) return { error: 'unsupported', diagnostics }
    const overview = document.querySelector('[data-region="course-overview"], .block_myoverview, [data-region="courses-view"], [data-region="myoverview"], .courses')
    return { error: overview ? 'noCards' : 'unsupported', diagnostics }
  }
  let result
  for (let attempt = 1; attempt <= 9; attempt++) {
    if (pageError()) return { error: pageError() }
    result = scan(attempt)
    if (result.error === 'tooMany') return result
    if (attempt < 9) await new Promise(resolve => setTimeout(resolve, 400))
  }
  return result
})()
