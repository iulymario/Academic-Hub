import { fileResource } from '../../extension/document-contract.js'
import { storedResource } from './storedResource'
import type { CourseDocument } from '../types/documents'
import type { ActivityItem } from '../components/ui/activityPresentation'
export function resourceAvailability(activity: ActivityItem, courseKey: string, documents: CourseDocument[], availableIds: string[]) {
  if (storedResource(documents, availableIds, courseKey, activity.url)) return 'downloaded'
  try { fileResource(activity); return 'available' } catch { return 'unsupported' }
}
