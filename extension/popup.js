import { SYNC_ALL_ERRORS } from './sync-all-contract.js'
import { syncAllStrings } from './sync-all-strings.js'
import { SUBMISSION_CAPABILITIES } from './submission-capabilities.js'
import { batchStrings } from './batch-strings.js'
import { fileResource } from './document-contract.js'
import { documentStrings } from './document-strings.js'
import { safeDiagnostics, normalizeCourses } from './protocol.js'
const strings = {
  ro: { onCourseListing: 'Ești pe lista materiilor (/my/courses.php), nu în materia deschisă. Aici folosește „Detectează cursurile”. Pentru sincronizare, închide popupul, deschide materia din listă și redeschide extensia pe /course/view.php?id=…', copyDiagnostics: 'Copiază diagnosticul', copiedDiagnostics: 'Diagnostic copiat. Lipește-l în conversație.', selectDiagnostics: 'Selectează textul de diagnostic și copiază-l cu Ctrl+C.', pageUrlUnavailable: 'Chrome nu a furnizat adresa filei active. Activează fila materiei UNITBV și verifică accesul extensiei pentru elearning.unitbv.ro, apoi încearcă din nou.', unsupportedPage: 'Pagină nesuportată. Deschide materia pe https://elearning.unitbv.ro/course/view.php?id=…', missingCourseId: 'Lipsește un ID numeric valid și unic în adresa materiei.', missingCourseTitle: 'Nu s-a găsit un titlu de materie în antetul vizibil al paginii.', extractionFailure: 'Preluarea paginii a eșuat. Reîncarcă extensia și pagina, apoi încearcă din nou.', invalidResponseSchema: 'Răspunsul extras nu respectă schema de import. Vezi diagnosticul de mai jos.', transferFailure: 'Transferul către Academic Hub a eșuat. Reia transferul și verifică aplicația locală.', emptyCourse: 'Materia este validă, dar nu s-au detectat activități vizibile. Poți verifica metadatele; extinde secțiunile în Moodle și reia sincronizarea pentru conținut.', syncDiagnostic: 'Diagnostic sincronizare · cale: {pathname} · ID: {courseId} · antet vizibil: {heading} · secțiuni: {sectionCount} · activități: {activityCount} · cod: {reason} · câmp: {field}', yes: 'da', no: 'nu', unknownDiagnostic: 'necunoscut', syncFound: 'Secțiuni: {sections}. Activități: {activities}. Intrări omise: {skipped}. Doar metadate.', syncCourse: 'Sincronizează materia deschisă', courseOnly: 'Deschide manual pagina materiei UNITBV (/course/view.php?id=…), apoi sincronizează.', noSections: 'Nu s-au găsit secțiuni vizibile. Extinde secțiunile în Moodle și încearcă din nou.', tooManyActivities: 'Prea multe secțiuni sau activități (maximum 100 / 1000).', metadataNotice: 'Doar metadate. Niciun fișier nu a fost descărcat. Importă mai întâi materia din lista de cursuri; apoi confirmă această actualizare în aplicație.', sectionLabel: 'Secțiune', deadlineLabel: 'Termen afișat', emptySection: 'Nu există activități vizibile în această secțiune.', types: { file: 'Fișier', folder: 'Dosar', announcement: 'Anunțuri', forum: 'Forum', assignment: 'Temă', link: 'Link', quiz: 'Test', page: 'Pagină' }, openCourses: 'Deschide cursurile UNITBV', coursesOpened: 'Lista UNITBV a fost deschisă. Așteaptă încărcarea, apoi redeschide popupul și detectează cursurile.', noCards: 'Nu s-au găsit carduri de curs vizibile după reîncercări. Verifică filtrele sau deschide /my/courses.php. Acest rezultat nu confirmă că nu ai cursuri.', missingLinks: 'S-au găsit elemente de curs, dar lipsesc linkuri valide către cursurile UNITBV. Nu s-au inventat adrese.', contentScriptFailure: 'Scriptul de detectare nu a răspuns sau nu a putut fi executat. Reîncarcă extensia și pagina UNITBV, apoi încearcă din nou.', communicationError: 'Popupul nu a putut comunica cu extensia. Reîncarcă extensia în chrome://extensions.', diagnosticSummary: 'Diagnostic: {attempts} verificări, {candidates} elemente candidate, {visibleCandidates} vizibile, {cards} carduri evaluate, {validCourseLinks} linkuri valide, {missingLinks} fără link, {unsupportedCards} incomplete.', language: 'Limbă', intro: 'Pagina recomandată: elearning.unitbv.ro/my/courses.php. Autentifică-te normal; detectarea funcționează și pe /my/ și citește doar cardurile afișate.', experimental: 'Experimental · doar metadate', detect: 'Detectează cursurile', import: 'Importă în Academic Hub', reviewLabel: 'Am verificat lista și doresc să o trimit către aplicația locală.', hubLabel: 'Adresa Academic Hub', privacy: 'Fără parole, cookie-uri, tokenuri, fișiere sau acces automat. Confirmarea finală are loc în Academic Hub. Transferul expiră în 10 minute.', busy: 'Se procesează… Detectarea poate dura aproximativ 4 secunde.', found: 'Cursuri detectate: {count}. Intrări ignorate: {skipped}.', unknown: 'Profesor indisponibil', source: 'Sursă: UNITBV e-Learning · DOM vizibil', notUnitbv: 'Deschide https://elearning.unitbv.ro/ în fila activă.', dashboardOnly: 'Deschide lista UNITBV (/my/courses.php) sau dashboardul (/my/), apoi detectează din nou.', noCourses: 'Nu există cursuri afișate. Verifică filtrele dashboardului.', unsupported: 'Structură de pagină nerecunoscută sau carduri incomplete. Nu s-au inventat cursuri.', tooMany: 'Prea multe cursuri. Restrânge lista afișată (maximum 200).', invalidData: 'Date de curs nevalide.', expired: 'Transfer expirat sau indisponibil. Detectează din nou.', unavailable: 'Academic Hub este indisponibil. Pornește aplicația pe adresa selectată.', failed: 'Operațiunea a eșuat. Verifică pagina și încearcă din nou.', opened: 'Pagina de confirmare a fost deschisă. Dacă nu se încarcă, pornește Academic Hub pe adresa selectată și reia importul.', check: 'Verifică transferul', waiting: 'Academic Hub este indisponibil sau lista nu a fost verificată încă. Pornește aplicația pe adresa selectată, apoi verifică fila de import.', ready: 'Academic Hub a primit lista. Confirmă importul în fila aplicației.', success: 'Import reușit în Academic Hub.', handedOff: 'Metadatele au fost predate. Rezultatul salvării este afișat în Academic Hub.', courses: 'Cursuri detectate' },
  en: { onCourseListing: 'You are on the course listing (/my/courses.php), not an open course. Use “Detect courses” here. To sync, close the popup, open a course from the listing, then reopen the extension at /course/view.php?id=…', copyDiagnostics: 'Copy diagnostics', copiedDiagnostics: 'Diagnostics copied. Paste them into the conversation.', selectDiagnostics: 'Select the diagnostic text and copy it with Ctrl+C.', pageUrlUnavailable: 'Chrome did not provide the active tab URL. Activate the UNITBV course tab and check extension access for elearning.unitbv.ro, then retry.', unsupportedPage: 'Unsupported page. Open the course at https://elearning.unitbv.ro/course/view.php?id=…', missingCourseId: 'The course URL has no valid unique numeric ID.', missingCourseTitle: 'No course title was found in the visible page heading.', extractionFailure: 'Page extraction failed. Reload the extension and page, then retry.', invalidResponseSchema: 'The extracted response does not match the import schema. See the diagnostics below.', transferFailure: 'Transfer to Academic Hub failed. Restart the transfer and check the local application.', emptyCourse: 'This course is valid, but no visible activities were detected. You can review its metadata; expand Moodle sections and sync again for content.', syncDiagnostic: 'Sync diagnostics · path: {pathname} · ID: {courseId} · visible heading: {heading} · sections: {sectionCount} · activities: {activityCount} · code: {reason} · field: {field}', yes: 'yes', no: 'no', unknownDiagnostic: 'unknown', syncFound: 'Sections: {sections}. Activities: {activities}. Skipped entries: {skipped}. Metadata only.', syncCourse: 'Sync current course', courseOnly: 'Manually open the UNITBV course page (/course/view.php?id=…), then sync.', noSections: 'No visible sections found. Expand sections in Moodle and retry.', tooManyActivities: 'Too many sections or activities (maximum 100 / 1000).', metadataNotice: 'Metadata only. No files were downloaded. Import the course from the listing first, then confirm this update in the app.', sectionLabel: 'Section', deadlineLabel: 'Displayed deadline', emptySection: 'No activities are visible in this section.', types: { file: 'File', folder: 'Folder', announcement: 'Announcements', forum: 'Forum', assignment: 'Assignment', link: 'Link', quiz: 'Quiz', page: 'Page' }, openCourses: 'Open UNITBV courses', coursesOpened: 'The UNITBV course list was opened. Wait for it to load, then reopen the popup and detect courses.', noCards: 'No visible course cards were found after retries. Check filters or open /my/courses.php. This does not confirm that you have no courses.', missingLinks: 'Course elements were found, but valid UNITBV course links are missing. No URLs were invented.', contentScriptFailure: 'The detection script did not respond or could not run. Reload the extension and UNITBV page, then retry.', communicationError: 'The popup could not communicate with the extension. Reload it at chrome://extensions.', diagnosticSummary: 'Diagnostics: {attempts} scans, {candidates} candidate elements, {visibleCandidates} visible, {cards} cards checked, {validCourseLinks} valid links, {missingLinks} without links, {unsupportedCards} incomplete.', language: 'Language', intro: 'Recommended page: elearning.unitbv.ro/my/courses.php. Sign in normally; detection also works on /my/ and reads only displayed cards.', experimental: 'Experimental · metadata only', detect: 'Detect courses', import: 'Import to Academic Hub', reviewLabel: 'I have reviewed this list and want to send it to the local application.', hubLabel: 'Academic Hub address', privacy: 'No passwords, cookies, tokens, files or automatic access. Final confirmation happens in Academic Hub. Transfers expire after 10 minutes.', busy: 'Working… Detection may take about 4 seconds.', found: 'Detected courses: {count}. Skipped entries: {skipped}.', unknown: 'Professor unavailable', source: 'Source: UNITBV e-Learning · visible DOM', notUnitbv: 'Open https://elearning.unitbv.ro/ in the active tab.', dashboardOnly: 'Open the UNITBV course list (/my/courses.php) or dashboard (/my/), then detect again.', noCourses: 'No courses are displayed. Check the dashboard filters.', unsupported: 'Unrecognized page structure or incomplete cards. No courses were invented.', tooMany: 'Too many courses. Narrow the displayed list (maximum 200).', invalidData: 'Invalid course data.', expired: 'Transfer expired or unavailable. Detect again.', unavailable: 'Academic Hub is unavailable. Start the application at the selected address.', failed: 'The operation failed. Check the page and try again.', opened: 'The confirmation page was opened. If it does not load, start Academic Hub at the selected address and retry the import.', check: 'Check transfer', waiting: 'Academic Hub is unavailable or the list has not been reviewed yet. Start the app at the selected address, then check the import tab.', ready: 'Academic Hub received the list. Confirm the import in the application tab.', success: 'Import successful in Academic Hub.', handedOff: 'Metadata handed over. The save result is shown in Academic Hub.', courses: 'Detected courses' }
}
Object.assign(strings.ro, documentStrings.ro, batchStrings.ro); Object.assign(strings.en, documentStrings.en, batchStrings.en)
strings.ro.experimental = 'Experimental · sincronizare manuală'; strings.en.experimental = 'Experimental · manual sync'
strings.ro.privacy = 'Fără parole, cookie-uri sau tokenuri. Nicio descărcare automată. Confirmarea salvării are loc în Academic Hub. Transferurile expiră în 10 minute.'
strings.en.privacy = 'No passwords, cookies or tokens. No automatic downloads. Saving requires confirmation in Academic Hub. Transfers expire after 10 minutes.'
for (const lang of ['ro', 'en']) Object.assign(strings[lang], { syncAll: syncAllStrings[lang].syncAll, syncAllView: syncAllStrings[lang].view, syncAllPrepared: syncAllStrings[lang].prepared, ...Object.fromEntries(SYNC_ALL_ERRORS.map(key => [key, syncAllStrings[lang][key]])) })
Object.assign(strings.ro, { folderInspect: 'Citește folderul deschis', folderView: 'Vezi conținutul folderului', folderNotice: 'Sincronizează mai întâi materia, deschide folderul, extinde subfolderele, apoi apasă „Citește folderul deschis”. Verifică și importă metadatele în Academic Hub înainte de a salva fișierele. Descărcările individuale și ZIP necesită confirmare explicită.', folderEmpty: 'Nu s-au găsit fișiere vizibile acceptate. Extinde subfolderele sau folosește pagina oficială UNITBV.', folderUnsupported: 'Deschide un folder Moodle cunoscut (/mod/folder/view.php?id=…). Structura poate fi neacceptată; folosește UNITBV.', folderContext: 'Sincronizează materia în extensie înainte de citirea folderului (contextul expiră în 10 minute). Nu se deduce materia din date ascunse.', folderLimit: 'Prea multe fișiere în folder (maximum 1000). Folosește pagina UNITBV.' })
Object.assign(strings.en, { folderInspect: 'Read current folder', folderView: 'View folder contents', folderNotice: 'Sync the course first, open the folder, expand subfolders, then click “Read current folder”. Review and import metadata in Academic Hub before saving files. Individual and ZIP downloads require explicit confirmation.', folderEmpty: 'No supported visible files were found. Expand subfolders or use the official UNITBV page.', folderUnsupported: 'Open a known Moodle folder (/mod/folder/view.php?id=…). Its layout may be unsupported; use UNITBV.', folderContext: 'Sync the course in the extension before inspecting its folder (context expires in 10 minutes). No course is inferred from hidden data.', folderLimit: 'Too many files in this folder (maximum 1000). Use the UNITBV page.' })
Object.assign(strings.ro, { intro: 'Deschide lista UNITBV /my/courses.php și autentifică-te normal. Sincronizează materiile afișate și metadatele folderelor acceptate; confirmă salvarea în Academic Hub.', syncAll: 'Sincronizează tot', openHub: 'Deschide Academic Hub', advanced: 'Opțiuni avansate', unifiedIdle: 'Autentificarea UNITBV nu este verificată. Deschide lista materiilor și autentifică-te normal înainte de sincronizare.', unifiedProgress: 'Materii: {processed}/{discovered} · Eșuate: {failed} · Foldere: {foldersProcessed}/{foldersDiscovered} · Foldere de verificat: {foldersFailed}', unifiedCancel: 'Anulează sincronizarea', unifiedReview: 'Progres și rezultate' })
Object.assign(strings.en, { intro: 'Open the UNITBV course list at /my/courses.php and sign in normally. Sync displayed courses and supported folder metadata; confirm saving in Academic Hub.', syncAll: 'Synchronize all', openHub: 'Open Academic Hub', advanced: 'Advanced options', unifiedIdle: 'UNITBV authentication is not verified. Open the course listing and sign in normally before synchronizing.', unifiedProgress: 'Courses: {processed}/{discovered} · Failed: {failed} · Folders: {foldersProcessed}/{foldersDiscovered} · Folders needing review: {foldersFailed}', unifiedCancel: 'Cancel synchronization', unifiedReview: 'Progress and results' })
let unifiedJob = null, unifiedPoll = null
let syncAllAvailable = false
let batch = null
let documentJob = null, documentPoll = null
const $ = id => document.getElementById(id)
let language = 'ro', courses = [], busy = false, statusKey = '', statusValues = {}, statusError = false, diagnostics = null, warning = null
function t(key) { return Object.entries(statusValues).reduce((text, [name, value]) => text.replace(`{${name}}`, new Intl.NumberFormat(language).format(value)), strings[language][key] || strings[language].failed) }
strings.ro.submissionNotice = 'Predarea și verificarea stării se fac pe pagina oficială UNITBV. Nu există o integrare API de predare autorizată; extensia nu încarcă fișierele ciornei și nu confirmă predarea.'
strings.en.submissionNotice = 'Submit and verify status on the official UNITBV page. No authorized submission API is connected; the extension does not upload draft files or confirm hand-in.'
function render() {
  document.documentElement.lang = language
  renderDocumentJob(); renderBatch(); renderUnified()
  for (const id of ['languageLabel', 'intro', 'experimental', 'openCourses', 'detect', 'syncAll', 'syncAllView', 'syncCourse', 'folderInspect', 'copyDiagnostics', 'import', 'reviewLabel', 'hubLabel', 'privacy', 'check']) $(id).textContent = t(id === 'languageLabel' ? 'language' : id)
  $('submissionNotice').textContent = SUBMISSION_CAPABILITIES.directSubmission ? '' : t('submissionNotice')
  $('courses').setAttribute('aria-label', t('courses'))
  $('status').textContent = busy ? t('busy') : statusKey ? t(statusKey) : ''
  $('status').dataset.error = String(statusError)
  $('status').setAttribute('role', statusError ? 'alert' : 'status')
  $('diagnostics').hidden = !diagnostics
  if (statusKey === 'unsupportedPage' && diagnostics?.reason === 'course_path' && diagnostics.pathname === '/my/courses.php') $('status').textContent = t('onCourseListing')
  if (diagnostics?.reason === 'page_url_unavailable') $('status').textContent = t('pageUrlUnavailable')
  $('diagnostics').textContent = diagnostics ? Object.entries(diagnostics).reduce((message, [key, value]) => typeof value === 'number' ? message.replace(`{${key}}`, new Intl.NumberFormat(language).format(value)) : message, strings[language].diagnosticSummary) : ''
  if (diagnostics && 'pathname' in diagnostics) {
    const values = { ...diagnostics, heading: diagnostics.headingExists === true ? t('yes') : diagnostics.headingExists === false ? t('no') : t('unknownDiagnostic'), courseId: diagnostics.courseId || t('unknownDiagnostic'), reason: diagnostics.reason || 'ok', field: diagnostics.field || '—' }
    $('diagnostics').textContent = Object.entries(values).reduce((message, [key, value]) => message.replace(`{${key}}`, typeof value === 'number' ? new Intl.NumberFormat(language).format(value) : String(value)), strings[language].syncDiagnostic)
  }
  $('copyDiagnostics').hidden = !diagnostics
  $('warning').hidden = !warning
  $('warning').textContent = warning ? t(warning) : ''
  $('folderInspect').disabled = busy || ['downloading', 'ready'].includes(documentJob?.state)
  $('openCourses').disabled = busy
  $('syncAllView').hidden = !syncAllAvailable; $('syncAllView').disabled = busy
  $('syncAll').disabled = busy || ['prepared', 'running', 'processing'].includes(unifiedJob?.state) || ['downloading', 'ready'].includes(documentJob?.state)
  $('syncCourse').disabled = busy || documentJob?.state === 'downloading'
  $('detect').disabled = busy || documentJob?.state === 'downloading'
  $('import').disabled = busy || !courses.length || !$('reviewed').checked
  $('reviewed').disabled = busy || !courses.length
  $('courses').replaceChildren(...courses.map(course => {
    const item = document.createElement('li'), title = document.createElement('strong'), professor = document.createElement('small'), source = document.createElement('small'), link = document.createElement('a')
    title.textContent = course.title; professor.textContent = course.professor || t('unknown'); source.textContent = t('source')
    link.textContent = course.url; link.href = course.url; link.target = '_blank'; link.rel = 'noopener noreferrer'
    item.append(title, professor, source, link)
    if (course.sections !== undefined) {
      const note = document.createElement('p'); note.textContent = t('metadataNotice'); item.append(note)
      for (const section of course.sections) {
        const heading = document.createElement('h2'); heading.textContent = `${t('sectionLabel')}: ${section.title}`; item.append(heading)
        if (!section.activities.length) { const empty = document.createElement('small'); empty.textContent = t('emptySection'); item.append(empty) }
        for (const activity of section.activities) {
          const row = document.createElement('p'), name = document.createElement('strong'), address = document.createElement('a')
          name.textContent = `${activity.title} · ${strings[language].types[activity.type]}${activity.extension ? ` · .${activity.extension}` : ''}`
          address.textContent = activity.url; address.href = activity.url; address.target = '_blank'; address.rel = 'noopener noreferrer'
          row.append(name, address)
          if (activity.deadlineText) { const deadline = document.createElement('small'); deadline.textContent = `${t('deadlineLabel')}: ${activity.deadlineText}`; row.append(deadline) }
          if (activity.type === 'folder') {
            const view = document.createElement('button'), note = document.createElement('small')
            view.type = 'button'; view.className = 'secondary'; view.textContent = t('folderView'); view.disabled = busy
            view.addEventListener('click', () => run(async () => { await request('folderOpen', { courseUrl: course.url, folderUrl: activity.url }) }))
            note.textContent = t('folderNotice'); row.append(view, note)
          }
          try {
            fileResource(activity)
            const download = document.createElement('button')
            download.type = 'button'; download.className = 'document-download'
            download.textContent = t('documentDownload')
            download.setAttribute('aria-label', t('documentDownload') + ': ' + activity.title)
            download.disabled = busy || batch?.state === 'approved' || ['downloading', 'ready'].includes(documentJob?.state)
            download.addEventListener('click', () => run(async () => {
              const result = await request('documentStart', { courseUrl: course.url, resourceUrl: activity.url })
              documentJob = result.job; scheduleDocumentPoll()
            }))
            row.append(download)
          } catch { /* Unsupported activity types have no download action. */ }
          item.append(row)
        }
      }
    }
    return item
  }))
}
async function request(type, extra = {}) {
  let result, timer
  try {
    result = await Promise.race([
      chrome.runtime.sendMessage({ type, ...extra }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('communicationError')), 12000) }),
    ])
  } catch { throw new Error('communicationError') }
  finally { clearTimeout(timer) }
  if (!result || typeof result.ok !== 'boolean') throw new Error('communicationError')
  if (!result.ok) throw Object.assign(new Error(type === 'import' ? 'transferFailure' : result.error || 'failed'), { diagnostics: safeDiagnostics(result.diagnostics) })
  return result
}
async function run(work) {
  busy = true; statusError = false; render()
  try { await work() } catch (error) { statusKey = error?.message in strings[language] ? error.message : 'failed'; diagnostics = safeDiagnostics(error?.diagnostics) || null; statusError = true }
  finally { busy = false; render() }
}
$('copyDiagnostics').addEventListener('click', async () => {
  if (!diagnostics) return
  const values = { pathname: diagnostics.pathname || '/unknown', courseId: diagnostics.courseId || null, headingExists: diagnostics.headingExists ?? null,
    sectionCount: diagnostics.sectionCount || 0, activityCount: diagnostics.activityCount || 0, reason: diagnostics.reason || 'ok', field: diagnostics.field || '' }
  const text = JSON.stringify(values)
  try { await navigator.clipboard.writeText(text); $('copyFeedback').textContent = t('copiedDiagnostics') }
  catch { $('diagnosticCopy').hidden = false; $('diagnosticCopy').value = text; $('diagnosticCopy').focus(); $('diagnosticCopy').select(); $('copyFeedback').textContent = t('selectDiagnostics') }
  $('copyFeedback').hidden = false
})
$('language').addEventListener('change', async () => { language = $('language').value; render(); try { await chrome.storage.local.set({ language }) } catch { statusKey = 'failed'; statusError = true; render() } })
$('reviewed').addEventListener('change', render)
$('openCourses').addEventListener('click', () => run(async () => { await request('openCourses'); statusKey = 'coursesOpened' }))
async function extract(type) {
  return run(async () => {
  courses = []; diagnostics = null; warning = null; $('copyFeedback').hidden = true; $('diagnosticCopy').hidden = true; $('reviewed').checked = false; $('check').hidden = true
  const result = await request(type);
  try { courses = normalizeCourses(result.courses) } catch (error) { throw Object.assign(new Error('invalidResponseSchema'), { diagnostics: safeDiagnostics({ ...result.diagnostics, reason: error.reason, field: error.field }) }) }
  warning = result.warning === 'emptyCourse' ? 'emptyCourse' : null; diagnostics = safeDiagnostics(result.diagnostics) || null; statusKey = type === 'syncCourse' ? 'syncFound' : 'found'; statusValues = { count: courses.length, skipped: result.skipped, sections: courses.reduce((n, c) => n + (c.sections?.length || 0), 0), activities: courses.flatMap(c => c.sections || []).reduce((n, section) => n + section.activities.length, 0) }
  })
}
$('detect').addEventListener('click', () => extract('detect'))
$('syncAllView').addEventListener('click', () => run(async () => { await request('syncAllOpen') }))
$('syncAll').addEventListener('click', () => run(async () => { const result = await request('syncAllUnifiedStart', { origin: $('hub').value }); unifiedJob = result.job || null; syncAllAvailable = true; statusKey = 'syncAllPrepared'; scheduleUnifiedPoll() }))
$('openHub').addEventListener('click', () => run(async () => { await request('openHub', { origin: $('hub').value }) }))
$('unifiedCancel').addEventListener('click', () => run(async () => { const response = await request('syncAllPopupCancel', { id: unifiedJob.id }); unifiedJob = response.job; scheduleUnifiedPoll() }))
$('unifiedReview').addEventListener('click', () => run(async () => { await request('syncAllOpen') }))
$('syncCourse').addEventListener('click', () => extract('syncCourse'))
$('folderInspect').addEventListener('click', () => extract('folderInspect'))
$('import').addEventListener('click', () => run(async () => {
  if (!$('reviewed').checked || !courses.length) return
  await request('import', { origin: $('hub').value }); statusKey = 'opened'; $('reviewed').checked = false; $('check').hidden = false
}))
$('check').addEventListener('click', () => run(async () => { const result = await request('receipt'); statusKey = ['ready', 'handedOff', 'success', 'failed'].includes(result.state) ? result.state : 'waiting'; statusError = result.state === 'failed' }))
try {
  const saved = await chrome.storage.local.get('language'); language = saved.language === 'en' ? 'en' : 'ro'; $('language').value = language
  const state = await request('state'); syncAllAvailable = state.syncAllAvailable === true; batch = state.batch || null; documentJob = state.documentJob || null; scheduleDocumentPoll(); courses = state.courses?.length ? normalizeCourses(state.courses) : []; warning = state.warning === 'emptyCourse' ? 'emptyCourse' : null; diagnostics = safeDiagnostics(state.diagnostics) || null; $('check').hidden = !state.pending; if (courses.length) { statusKey = 'found'; statusValues = { count: courses.length, skipped: state.skipped } }
} catch { statusKey = 'communicationError'; statusError = true }
if (syncAllAvailable) { try { unifiedJob = (await request('syncAllPopupStatus')).job; scheduleUnifiedPoll() } catch { statusKey = 'communicationError'; statusError = true } }
render()

function renderDocumentJob() {
  $('documentNotice').textContent = t('documentNotice')
  $('documentSave').textContent = t('documentImport'); $('documentCancel').textContent = t('documentCancel')
  $('documentJob').hidden = !documentJob
  if (!documentJob) return
  const stateLabels = { downloading: 'documentDownloading', ready: 'documentReady', downloaded: 'documentDownloaded', failed: 'documentFailed', restricted: 'documentRestricted', cancelled: 'documentCancelled' }
  $('documentStatus').textContent = t(stateLabels[documentJob.state] || 'documentFailed') + (documentJob.error ? ' · ' + t(documentJob.error) : '')
  $('documentStatus').setAttribute('role', ['failed', 'restricted'].includes(documentJob.state) ? 'alert' : 'status')
  $('documentProgress').hidden = documentJob.state !== 'downloading'
  if (documentJob.total) $('documentProgress').value = Math.min(1, documentJob.received / documentJob.total)
  else $('documentProgress').removeAttribute('value')
  $('documentBytes').textContent = new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format((documentJob.received || 0) / 1024) + ' KB' + (documentJob.total ? ' / ' + new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(documentJob.total / 1024) + ' KB' : '')
  $('documentSave').hidden = Boolean(documentJob.batchId) || documentJob.state !== 'ready'
  $('documentSave').disabled = busy
  $('documentCancel').hidden = Boolean(documentJob.batchId) || !['downloading', 'ready'].includes(documentJob.state)
  $('documentCancel').disabled = busy
}
function scheduleDocumentPoll() {
  clearTimeout(documentPoll)
  if (!['downloading', 'ready'].includes(documentJob?.state)) return
  documentPoll = setTimeout(async () => {
    try { const result = await request('documentState'); documentJob = result.job; render(); scheduleDocumentPoll() }
    catch { statusKey = 'communicationError'; statusError = true; render() }
  }, 750)
}
$('documentSave').addEventListener('click', () => run(async () => { await request('documentImport', { jobId: documentJob.id, origin: $('hub').value }); statusKey = 'opened' }))
$('documentCancel').addEventListener('click', () => run(async () => { const result = await request('documentCancel', { jobId: documentJob.id }); documentJob = result.job; scheduleDocumentPoll() }))
window.addEventListener('unload', () => { clearTimeout(documentPoll); clearTimeout(unifiedPoll) })

function renderBatch() {
  $('batchPanel').hidden = !batch
  if (!batch) return
  for (const id of ['batchHeading', 'batchNotice', 'batchApprove', 'batchDecline']) $(id).textContent = t(id)
  $('batchCourse').textContent = batch.title + ' · UNITBV ' + batch.courseId + ' · ' + new Intl.NumberFormat(language).format(batch.count) + ' · ' + batch.origin
  $('batchApprove').hidden = batch.state !== 'pending'; $('batchApprove').disabled = busy
  $('batchDecline').disabled = busy
  $('batchDecline').hidden = !['pending', 'approved'].includes(batch.state)
  $('batchFeedback').textContent = batch.state === 'approved' ? t('batchApproved') : batch.state === 'cancelled' ? t('batchCancelled') : ''
}
$('batchApprove').addEventListener('click', () => run(async () => { await request('batchApprove', { id: batch.id }); batch = { ...batch, state: 'approved' } }))
$('batchDecline').addEventListener('click', () => run(async () => { await request('batchDecline', { id: batch.id }); batch = { ...batch, state: 'cancelled' } }))

function renderUnified() {
  for (const id of ['openHub', 'unifiedCancel', 'unifiedReview']) $(id).textContent = t(id)
  $('advancedLabel').textContent = t('advanced')
  const active = ['prepared', 'running', 'processing'].includes(unifiedJob?.state)
  $('unifiedCancel').hidden = !active; $('unifiedCancel').disabled = busy
  $('unifiedReview').hidden = !unifiedJob; $('unifiedReview').disabled = busy
  $('unifiedProgress').hidden = !unifiedJob
  if (unifiedJob) {
    const total = unifiedJob.discovered + (unifiedJob.folders?.discovered || 0)
    $('unifiedProgress').value = total ? (unifiedJob.processed + (unifiedJob.folders?.processed || 0)) / total : 0
    const values = { ...unifiedJob, foldersProcessed: unifiedJob.folders?.processed || 0, foldersDiscovered: unifiedJob.folders?.discovered || 0, foldersFailed: unifiedJob.folders?.failed || 0 }
    $('unifiedStatus').textContent = syncAllStrings[language][unifiedJob.state] + ' · ' + Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, typeof value === 'number' ? new Intl.NumberFormat(language).format(value) : String(value)), strings[language].unifiedProgress)
  } else $('unifiedStatus').textContent = t('unifiedIdle')
}
function scheduleUnifiedPoll() {
  clearTimeout(unifiedPoll)
  if (!['prepared', 'running', 'processing'].includes(unifiedJob?.state)) return
  unifiedPoll = setTimeout(async () => {
    try { unifiedJob = (await request('syncAllPopupStatus')).job; render(); scheduleUnifiedPoll() }
    catch { statusKey = 'communicationError'; statusError = true; render() }
  }, 1000)
}
