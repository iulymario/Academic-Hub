import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { X, Maximize, Minimize } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Native modal dialog provides focus containment, Escape handling and focus restoration. */
export default function Modal({ title, children, onClose, className = '', expandable = false }: { title: string; children: ReactNode; onClose: () => void; className?: string; expandable?: boolean }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    const dialog = ref.current!
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialog.showModal()
    return () => { if (dialog.open) dialog.close(); if (previous?.isConnected) previous.focus() }
  }, [])
  return <dialog className={`document-modal ${className} ${expanded ? 'viewer-fullscreen' : ''}`} ref={ref} aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="document-modal-heading"><h2 id={id}>{title}</h2><div className="viewer-heading-actions">{expandable && <button type="button" className="icon-button" aria-label={t(expanded ? 'viewer.exitFullscreen' : 'viewer.fullscreen')} aria-pressed={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? <Minimize size={20} /> : <Maximize size={20} />}</button>}<button type="button" className="icon-button" aria-label={t('documents.close')} onClick={onClose}><X size={20} /></button></div></div>
    {children}
  </dialog>
}
