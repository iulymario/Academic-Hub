import type { TFunction } from 'i18next'
import type { Course, CourseActivity } from '../types'

/** Translate interface metadata, never original course, document or person names. */
export function courseCategory(value: string, t: TFunction): string {
  const key = { 'Informatică': 'informatics', 'Economie': 'economics', 'Administrarea afacerilor': 'business' }[value]
  return key ? t(`courses.${key}`) : value
}

export function courseDescription(course: Course, t: TFunction): string {
  return course.sourcePlatform.id === 'unitbv-browser' ? t('extensionImport.metadataDescription') : course.sourcePlatform.id === 'unitbv-demo' ? t('content.importedDescription') :
    t(`content.${course.id}`, { defaultValue: course.description })
}

export function activityDescription(activity: CourseActivity, t: TFunction): string {
  return t(`content.activity.${activity.type}`, { defaultValue: activity.description })
}

export function facultyLabel(value: string, t: TFunction): string {
  return value === 'Altă facultate' ? t('elearning.otherFaculty') : value
}

export function sourceName(course: Course, t: TFunction): string {
  return course.sourcePlatform.id === 'unitbv-browser' ? t('extensionImport.catalogSource') : course.sourcePlatform.id === 'unitbv-demo' ? t('content.unitbvSource') :
    course.sourcePlatform.id === 'local' ? t('content.localSource') : course.sourcePlatform.name
}
