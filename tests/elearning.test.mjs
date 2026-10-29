import test from 'node:test'
import assert from 'node:assert/strict'
import { MockELearningProvider, PLATFORM_URL } from '../src/providers/MockELearningProvider.ts'
import { emptySnapshot, mergeCourses, parseSnapshot, readELearningStorage, saveELearningStorage, ELEARNING_STORAGE_KEY } from '../src/data/elearningStorage.ts'
import { courses as existingCourses } from '../src/data/mock.ts'

const provider = new MockELearningProvider()

test('import local: patru cursuri, structură Moodle și fără URL-uri inventate', async () => {
  const courses = await provider.getCourses({ faculty: 'FSEAA' })
  assert.deepEqual(courses.map(course => [course.title, course.professor]), [
    ['ASD – IE 2', 'Vlad Monescu'], ['Econometrie – Seminar', 'Eliza Nichifor'],
    ['Etica în afaceri', 'Alexandra Zamfir'], ['Finanțe', 'Gheorghița Dinca'],
  ])
  assert.equal(new Set(courses.map(course => course.id)).size, 4)
  assert.deepEqual(courses[0].sections[0].activities.map(activity => [activity.title, activity.type, activity.modname]), [
    ['Anunțuri', 'announcement', 'forum'], ['Teme proiect', 'assignment', 'assign'],
  ])
  assert.equal(courses[0].sections[0].title, 'General')
  for (const course of courses) {
    assert.equal(course.originalCourseUrl, undefined)
    assert.equal(course.moodleId, undefined)
    assert.equal(course.sourcePlatform.mode, 'demo')
    assert.equal(course.sourcePlatform.baseUrl, PLATFORM_URL)
  }
})

test('reimportul actualizează facultatea fără duplicate și păstrează materiile existente', async () => {
  const first = await provider.getCourses({ faculty: 'FSEAA' })
  const next = await provider.getCourses({ faculty: 'IESC' })
  const merged = mergeCourses(mergeCourses(existingCourses, first), next)
  assert.equal(merged.length, 8)
  assert.deepEqual(merged.slice(0, 4), existingCourses)
  assert.equal(merged.filter(course => course.id === first[0].id).length, 1)
  assert.match(merged[4].faculty, /IESC/)
  assert.notEqual(first[0].faculty, next[0].faculty)
})

test('localStorage: cursuri, preferință și timestamp restaurate după reîncărcare', async () => {
  const values = new Map()
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  const snapshot = { ...emptySnapshot(), preferences: { faculty: 'MATINFO' },
    courses: await provider.getCourses({ faculty: 'MATINFO' }), lastImportAt: '2026-10-13T18:00:00.000Z' }
  saveELearningStorage(storage, snapshot)
  assert.ok(values.has(ELEARNING_STORAGE_KEY))
  const restored = readELearningStorage(storage)
  assert.equal(restored.warning, '')
  assert.deepEqual(restored.snapshot, snapshot)
  const duplicates = { ...snapshot, courses: [...snapshot.courses, ...snapshot.courses] }
  assert.equal(parseSnapshot(JSON.stringify(duplicates)).courses.length, 4)
})

test('stocare absentă sau coruptă: stare sigură și mesaj explicativ', async () => {
  assert.deepEqual(parseSnapshot(null), emptySnapshot())
  for (const raw of ['{invalid', JSON.stringify({ version: 99 }), JSON.stringify({ ...emptySnapshot(), preferences: { faculty: 'INVALID' } })]) {
    const result = readELearningStorage({ getItem: () => raw })
    assert.deepEqual(result.snapshot, emptySnapshot())
    assert.ok(result.warning)
  }
  const courses = await provider.getCourses({ faculty: 'OTHER' })
  courses[0].sections[0].activities[0].type = 'invalid'
  assert.throws(() => parseSnapshot(JSON.stringify({ ...emptySnapshot(), courses, lastImportAt: new Date().toISOString() })))
  assert.ok(readELearningStorage({ getItem: () => { throw new Error('Storage blocked') } }).warning)
  assert.throws(() => saveELearningStorage({ setItem: () => { throw new Error('Quota exceeded') } }, emptySnapshot()))
})
