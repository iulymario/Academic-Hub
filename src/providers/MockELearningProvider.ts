import type { Course, ELearningPreferences, ELearningProvider, ELearningResource, Faculty } from '../types/index.ts'
import { ResourceDownloadError } from './resources.ts'

export const UNITBV = 'Universitatea Transilvania din Brașov'
export const PLATFORM_URL = 'https://elearning.unitbv.ro/my/'
export const faculties: { value: Faculty; label: string }[] = [
  { value: 'FSEAA', label: 'FSEAA — Științe economice și administrarea afacerilor' },
  { value: 'IESC', label: 'IESC — Inginerie electrică și știința calculatoarelor' },
  { value: 'MATINFO', label: 'Matematică și informatică' },
  { value: 'OTHER', label: 'Altă facultate' },
]

/** Pure local fixtures. No network, credentials, cookies, or real Moodle identifiers. */
export class MockELearningProvider implements ELearningProvider {
  readonly id = 'unitbv-demo'
  readonly mode = 'demo' as const

  async listCourses({ faculty }: ELearningPreferences = { faculty: 'FSEAA' }): Promise<Course[]> {
    const samples = [
      { id: 'asd-ie-2', title: 'ASD – IE 2', professor: 'Vlad Monescu', category: 'Informatică', icon: 'code', color: 'emerald' },
      { id: 'econometrie-seminar', title: 'Econometrie – Seminar', professor: 'Eliza Nichifor', category: 'Economie', icon: 'math', color: 'blue' },
      { id: 'etica-in-afaceri', title: 'Etica în afaceri', professor: 'Alexandra Zamfir', category: 'Administrarea afacerilor', icon: 'brain', color: 'purple' },
      { id: 'finante', title: 'Finanțe', professor: 'Gheorghița Dinca', category: 'Economie', icon: 'math', color: 'amber' },
    ] as const
    return samples.map((sample, index) => {
      const id = `unitbv-demo-${sample.id}`
      return {
        ...sample, id, code: `DEMO ${index + 1}`, university: UNITBV,
        faculty: faculties.find(item => item.value === faculty)?.label,
        progress: 0,
        description: 'Curs demonstrativ UNITBV. Conținutul nu a fost preluat de pe platforma universității.',
        sourcePlatform: { id: 'unitbv-demo', name: 'UNITBV e-Learning · date demo', baseUrl: PLATFORM_URL, mode: 'demo' },
        modules: ['General'],
        sections: [{ id: `${id}-general`, title: 'General', position: 0, activities: index === 0 ? [
          { id: `${id}-announcements`, title: 'Anunțuri', type: 'announcement', modname: 'forum', description: 'Exemplu de activitate de tip anunț. Nu sunt afișate anunțuri reale.' },
          { id: `${id}-project`, title: 'Teme proiect', type: 'assignment', modname: 'assign', description: 'Exemplu de temă de proiect. Nu există enunț, termen sau predare conectate la platformă.' },
        ] : [] }],
        // No originalCourseUrl: no course-specific URL has been verified.
      }
    })
  }

  /** Compatibility for previous explicit demo-import callers. */
  getCourses(preferences: ELearningPreferences) { return this.listCourses(preferences) }

  private demoResourceData() {
    return ['asd-ie-2', 'econometrie-seminar', 'etica-in-afaceri', 'finante'].flatMap(slug => {
      const courseId = `unitbv-demo-${slug}`
      const content = `Academic Hub — DEMO ONLY / DOAR DEMO\n${courseId}\nLocal sample resource. Not official UNITBV material.\n`
      const data = [{ courseId, id: `${courseId}-guide`, name: 'Ghid demonstrativ sincronizare.txt', section: 'general' as const, mime: 'text/plain', content }]
      return slug === 'asd-ie-2' ? [...data, { courseId, id: `${courseId}-data`, name: 'Exemplu date.csv', section: 'general' as const, mime: 'text/csv', content: 'exemplu,valoare\ndemo,1\n' }] : data
    })
  }

  async listCourseResources(courseId: string): Promise<ELearningResource[]> {
    return this.demoResourceData().filter(item => item.courseId === courseId).map(({ content, ...item }) => ({
      ...item, providerId: this.id, courseKey: `unitbv-demo:${courseId}`, size: new TextEncoder().encode(content).length,
      updatedAt: '2026-10-14T08:00:00.000Z', downloadable: true,
    }))
  }

  async downloadResource(resourceId: string): Promise<Blob> {
    const resource = this.demoResourceData().find(item => item.id === resourceId)
    if (!resource) throw new ResourceDownloadError('inaccessible')
    return new Blob([resource.content], { type: resource.mime })
  }
}

export const demoELearningProvider = new MockELearningProvider()
