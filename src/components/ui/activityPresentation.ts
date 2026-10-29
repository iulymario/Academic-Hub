import { BookOpen, Bell, ClipboardList, File, FileText, Folder, Link2, MessagesSquare, Presentation, CircleHelp, Table2, ListChecks } from 'lucide-react'
import { browserActivityLink } from '../../data/browserSections'

export type ActivityFilter = 'all' | 'documents' | 'assignments' | 'announcements' | 'links'
export interface ActivityItem { title: string; type: string; url?: string; extension?: string; parentFolderUrl?: string; deadlineText?: string }

/** Display grouping follows the imported type, never a filename or deadline guess. */
export function activityPresentation(activity: ActivityItem) {
  const file = activity.type === 'file' || activity.type === 'resource'
  const format = file && activity.extension && /^[a-z0-9]{1,10}$/i.test(activity.extension) ? activity.extension.toUpperCase() : null
  if (file) return { icon: format === 'PDF' || format === 'DOCX' || format === 'DOC' ? FileText : format === 'PPTX' || format === 'PPT' ? Presentation : format === 'XLSX' || format === 'XLS' ? Table2 : File,
    tone: 'blue', label: 'file', filter: 'documents', format }
  const other = {
    assignment: { icon: ClipboardList, tone: 'amber', label: 'assignment', filter: 'assignments' },
    announcement: { icon: Bell, tone: 'violet', label: 'announcement', filter: 'announcements' },
    forum: { icon: MessagesSquare, tone: 'violet', label: 'forum', filter: 'announcements' },
    link: { icon: Link2, tone: 'teal', label: 'link', filter: 'links' },
    page: { icon: BookOpen, tone: 'teal', label: 'page', filter: 'links' },
    quiz: { icon: ListChecks, tone: 'pink', label: 'quiz', filter: null },
    folder: { icon: Folder, tone: 'yellow', label: 'folder', filter: null },
  }[activity.type]
  return { ...(other || { icon: CircleHelp, tone: 'neutral', label: 'unknown', filter: null }), format: null }
}

export function originalActivityLink(url: string | undefined) {
  if (!url) return null
  try { return browserActivityLink(url).url } catch { return null }
}

export const activitySearchText = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim()
