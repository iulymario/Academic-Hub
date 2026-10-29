import type { Course, StudyTask } from '../types'

const sampleCourses: Omit<Course, 'university' | 'sections' | 'sourcePlatform'>[] = [
  { id: 'databases', title: 'Baze de date', code: 'BD 201', category: 'Informatică', professor: 'Conf. dr. Elena Popescu', progress: 68, color: 'emerald', icon: 'database', description: 'Învață să organizezi, să modelezi și să interoghezi date folosind baze de date relaționale și limbajul SQL.', modules: ['Modelul relațional', 'Fundamentele SQL', 'Interogări și subinterogări', 'Normalizarea bazelor de date', 'Tranzacții și integritate', 'Proiect de semestru'] },
  { id: 'accounting', title: 'Contabilitate', code: 'CTB 204', category: 'Economie', professor: 'Conf. dr. Andrei Ionescu', progress: 45, color: 'blue', icon: 'math', description: 'Descoperă principiile contabilității și interpretează operațiunile economice, bilanțul și situațiile financiare.', modules: ['Principii contabile', 'Active și pasive', 'Conturi și înregistrări contabile', 'Venituri și cheltuieli', 'Bilanțul contabil', 'Studiu de caz'] },
  { id: 'management', title: 'Management', code: 'MGT 102', category: 'Administrarea afacerilor', professor: 'Lect. dr. Sofia Marin', progress: 82, color: 'purple', icon: 'brain', description: 'Explorează planificarea, organizarea și coordonarea unei echipe, de la obiective strategice la decizii operaționale.', modules: ['Funcțiile managementului', 'Planificare strategică', 'Structuri organizaționale', 'Coordonarea echipelor', 'Procesul decizional', 'Analiza unei organizații'] },
  { id: 'economic-informatics', title: 'Informatică economică', code: 'IE 210', category: 'Informatică', professor: 'Conf. dr. Mihai Dobre', progress: 32, color: 'amber', icon: 'code', description: 'Aplică instrumente informatice în analiza și rezolvarea problemelor economice, de la algoritmi la sisteme informaționale.', modules: ['Sisteme informaționale economice', 'Algoritmi și structuri de date', 'Prelucrarea datelor economice', 'Modelarea proceselor de afaceri', 'Analiza datelor', 'Aplicație practică'] },
]
export const courses: Course[] = sampleCourses.map(course => ({
  ...course,
  university: 'Academia de Studii Economice din București',
  sourcePlatform: { id: 'local', name: 'Academic Hub · exemple locale', mode: 'demo' },
  sections: course.modules.map((title, position) => ({ id: `${course.id}-section-${position}`, title, position, activities: [] })),
}))
export const initialTasks: StudyTask[] = [
  { source: 'demo', courseKey: 'local:databases', id: '1', title: 'Tema 3: interogări SQL', course: 'Baze de date', date: '2026-10-14', time: '14:00', done: false },
  { source: 'demo', courseKey: 'local:accounting', id: '2', title: 'Recapitulare: bilanțul contabil', course: 'Contabilitate', date: '2026-10-15', time: '10:00', done: false },
  { source: 'demo', courseKey: 'local:management', id: '3', title: 'Studiu de caz: planificare strategică', course: 'Management', date: '2026-10-16', time: '16:00', done: false },
  { source: 'demo', courseKey: 'local:economic-informatics', id: '4', title: 'Exerciții: prelucrarea datelor economice', course: 'Informatică economică', date: '2026-10-19', time: '12:00', done: false },
]
export const weeklyHours = [2.5, 4, 3, 5.5, 4.5, 1.5, 3]
export const formatDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })
