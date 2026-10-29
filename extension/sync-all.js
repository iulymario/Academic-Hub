import { syncAllStrings } from './sync-all-strings.js'
const $ = id => document.getElementById(id)
let autoRun = false
let job = null, language = 'ro', running = false, transferring = false, stopped = false, poll = null, feedback = '', error = '', renderedCourses = ''
const t = (key, values = {}) => Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, typeof value === 'number' ? new Intl.NumberFormat(language).format(value) : String(value)), syncAllStrings[language][key] || syncAllStrings[language].syncAllUnsupported)
async function request(type, extra = {}) {
  let timer
  try {
    const response = await Promise.race([chrome.runtime.sendMessage({ type, ...(job ? { id: job.id } : {}), ...extra }), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('syncAllTimeout')), 28_000) })])
    if (!response?.ok) throw new Error(response?.error || 'syncAllUnsupported')
    return response
  } finally { clearTimeout(timer) }
}
function render() {
  document.documentElement.lang = language
  for (const [id, key] of Object.entries({ title: 'title', notice: 'notice', scope: 'scope', start: 'start', cancel: 'cancel', review: 'review', hubLabel: 'hub', currentLabel: 'current', failureHeading: 'failures', guided: 'guided' })) $(id).textContent = t(key)
  $('state').textContent = job ? t(job.state) : ''
  $('progress').value = job?.discovered ? job.processed / job.discovered : 0
  $('counts').textContent = job ? t('progress', job) : ''
  $('skipped').textContent = job ? t('skipped', { ...job, pending: job.discovered - job.processed }) : ''
  $('folderCounts').textContent = job?.folders?.discovered ? t('folderProgress', job.folders) : ''
  const finished = ['completed', 'cancelled', 'interrupted'].includes(job?.state)
  $('folderFallback').textContent = finished && (job?.folders?.failed || job?.folders?.discovered > job?.folders?.processed) ? t('folderFallback') : ''
  if (job?.unified) $('guided').textContent = finished && job.failed ? t('guided') : ''
  $('start').hidden = Boolean(job?.unified && (running || finished || job.state === 'processing'))
  $('folderFailures').replaceChildren(...(job?.folders?.failures || []).map(folder => { const li = document.createElement('li'), link = document.createElement('a'); link.textContent = folder.title; link.href = folder.folderUrl; link.target = '_blank'; link.rel = 'noopener noreferrer'; li.append(link, document.createTextNode(': ' + t(folder.error))); return li }))
  $('current').textContent = job?.current || ''
  $('start').disabled = running || !job || !['prepared', 'running'].includes(job.state)
  $('cancel').disabled = !job || !['prepared', 'running', 'processing'].includes(job.state)
  $('review').disabled = running || transferring || !job?.successful || !['completed', 'cancelled', 'interrupted'].includes(job.state)
  $('error').textContent = error ? t(error) : ''; $('feedback').textContent = feedback ? t(feedback) : ''
  const courseSignature = JSON.stringify([job?.courses || [], job?.captures || [], job?.failures || []])
  if (courseSignature !== renderedCourses) { renderedCourses = courseSignature; $('courses').replaceChildren(...(job?.courses || []).map(course => { const li = document.createElement('li'), link = document.createElement('a'); link.textContent = course.title; link.href = course.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; li.append(link); const capture = job.captures?.find(value => value.courseId === new URL(course.url).searchParams.get('id')); if (capture) { const note = document.createElement('small'); note.textContent = t(capture.activityCount ? 'capture' : 'captureEmpty', capture); li.append(note) } return li })) }
  $('debugHeading').textContent = t('debugHeading')
  $('debug').textContent = JSON.stringify({ discovery: job?.discovery || null, captures: job?.captures || [], courses: job?.courses?.map(course => ({ id: new URL(course.url).searchParams.get('id'), title: course.title })), failures: job?.failures || [] }, null, 2)
  $('failures').replaceChildren(...(job?.failures || []).map(course => { const li = document.createElement('li'); li.textContent = `${course.title}: ${t(course.error)}${course.stage ? ' · ' + t('stage_' + course.stage) : ''}${course.diagnostics?.reason ? ' · ' + course.diagnostics.reason + (course.diagnostics.field ? ' (' + course.diagnostics.field + ')' : '') : ''}`; return li }))
}
function applyJob(incoming) { if (!job || (incoming.sequence || 0) >= (job.sequence || 0)) job = incoming }
async function refresh() { const response = await request('syncAllState'); autoRun = autoRun || response.autoRun === true; applyJob(response.job); if (job?.origin) $('hub').value = job.origin; render() }
async function run() {
  if (running) return
  running = true; stopped = false; error = ''; feedback = ''; render()
  poll = setInterval(() => { void refresh().catch(failure => { error = failure.message; render() }) }, 750)
  try {
    while (!stopped && ['prepared', 'running'].includes(job.state)) {
      applyJob((await request('syncAllNext')).job); render()
      if (job.state === 'running') await new Promise(resolve => setTimeout(resolve, 600))
    }
    if (!stopped && job.unified && job.state === 'completed' && job.successful) { await request('syncAllImport', { origin: $('hub').value }); feedback = 'opened' }
  } catch (failure) { error = failure.message; await refresh().catch(() => {}) }
  finally { running = false; clearInterval(poll); render() }
}
$('start').addEventListener('click', () => void run())
$('cancel').addEventListener('click', async () => { stopped = true; try { applyJob((await request('syncAllCancel')).job) } catch (failure) { error = failure.message } render() })
$('review').addEventListener('click', async () => { if (transferring) return; transferring = true; render(); try { await request('syncAllImport', { origin: $('hub').value }); feedback = 'opened' } catch (failure) { error = failure.message } finally { transferring = false; render() } })
$('language').addEventListener('change', () => { language = $('language').value === 'en' ? 'en' : 'ro'; void chrome.storage.local.set({ language }); render() })
window.addEventListener('unload', () => { stopped = true; clearInterval(poll) })
try {
  const saved = await chrome.storage.local.get('language'); language = saved.language === 'en' ? 'en' : 'ro'; $('language').value = language
  // A refresh only reads progress. It never resumes navigation automatically.
  for (let attempt = 0; attempt < 5; attempt++) {
    try { await refresh(); break } catch (failure) { if (attempt === 4) throw failure; await new Promise(resolve => setTimeout(resolve, 200)) }
  }
} catch (failure) { error = failure.message; render() }

// Reload can observe an already authorized in-flight step, but never launches another step.
if (job?.state === 'processing' && !running) {
  poll = setInterval(async () => {
    try { await refresh() } catch (failure) { error = failure.message; render(); clearInterval(poll) }
    if (job?.state !== 'processing') clearInterval(poll)
  }, 750)
}

// Only the fresh primary popup click authorizes this first run, never a page refresh.
if (autoRun && job?.state === 'prepared') void run()
