import { useWorkspaceLifetime } from '../../hooks/useWorkspaceLifetime'
import { getWorkspace } from '../../data/workspace'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Download, ShieldCheck } from 'lucide-react'
import { Card, PageTitle } from '../ui'
import { requestExtensionDocument, rememberExtension } from '../../providers/extensionBridge'
import type { ExtensionTransfer } from '../../providers/extensionBridge'
import { documentManifest, assertKnownResource } from '../../documents/unitbvDocuments'
import type { DownloadManifest } from '../../documents/unitbvDocuments'
import { transferUNITBVDocument } from '../../documents/extensionDocumentTransfer'
import { useLocale } from '../../i18n/useLocale'

export default function ExtensionDocumentImport({ transfer }: { transfer: ExtensionTransfer }) {
  const { t } = useTranslation(), { number } = useLocale()
  const [owner] = useState(getWorkspace)
  const capture = useWorkspaceLifetime()
  const [manifest, setManifest] = useState<DownloadManifest | null>(null), [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState<number | null>(null), [error, setError] = useState(''), [result, setResult] = useState('')
  const running = useRef(false), cancelled = useRef(false), committed = useRef(false), finalizing = useRef(false)
  useEffect(() => () => {
    cancelled.current = true
    if (running.current && !committed.current && !finalizing.current) void requestExtensionDocument(transfer, 'documentCancelTransfer').catch(() => {})
  }, [transfer])
  async function review() {
    const lifetime = capture()
    if (running.current || !lifetime?.active()) return
    setError(''); setBusy(true); running.current = true
    try {
      const response = await requestExtensionDocument(transfer, 'documentReview')
      lifetime.check()
      const value = documentManifest('manifest' in response ? response.manifest : undefined)
      assertKnownResource(value, owner); setManifest(value); setAccepted(false)
    } catch (failure) { if (lifetime.active()) setError(failure instanceof Error && failure.message.startsWith('unitbvDownload.') ? failure.message : 'unitbvDownload.transfer') }
    finally { if (lifetime.active()) setBusy(false); running.current = false }
  }
  async function save() {
    const lifetime = capture()
    if (!manifest || !accepted || running.current || !lifetime?.active()) return
    running.current = true; cancelled.current = false; committed.current = false; setBusy(true); setError(''); setProgress(0)
    try {
      const saved = await transferUNITBVDocument(transfer, { owner, expected: manifest, cancelled: () => cancelled.current || !lifetime.active(),
        progress: (received, total) => { if (lifetime.active()) setProgress(received / total) }, committing: () => { finalizing.current = true } })
      lifetime.check()
      committed.current = true; rememberExtension(transfer.extension); setResult(saved.unchanged ? 'unitbvDownload.unchanged' : 'unitbvDownload.saved')
      if (!saved.acknowledged) setError('unitbvDownload.acknowledgement')
      lifetime.check()
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    } catch (failure) { if (lifetime.active()) setError(cancelled.current ? 'unitbvDownload.cancelled' : failure instanceof Error && failure.message.startsWith('unitbvDownload.') ? failure.message : 'unitbvDownload.transfer') }
    finally { finalizing.current = false; if (lifetime.active()) { setBusy(false); setProgress(null) }; running.current = false }
  }
  const cancel = () => {
    if (committed.current || finalizing.current) return
    cancelled.current = true
    void requestExtensionDocument(transfer, 'documentCancelTransfer').catch(() => {})
  }
  return <><PageTitle eyebrow="UNITBV" title={t('unitbvDownload.title')} description={t('unitbvDownload.description')} />
    <Card className="extension-import"><p className="course-source-badge"><ShieldCheck size={14} /> {t('unitbvDownload.localOnly')}</p>
      {!manifest && <button className="button secondary mt-5" disabled={busy} onClick={() => void review()}>{t('unitbvDownload.review')}</button>}
      {manifest && <><dl className="connection-details"><div><dt>{t('unitbvDownload.name')}</dt><dd>{manifest.name}</dd></div><div><dt>{t('unitbvDownload.type')}</dt><dd>{manifest.mime}</dd></div><div><dt>{t('unitbvDownload.size')}</dt><dd>{number(manifest.size / 1024, { maximumFractionDigits: 1 })} KB</dd></div><div><dt>{t('unitbvDownload.section')}</dt><dd>{manifest.sectionTitle}</dd></div></dl>
        {!result && <><label className="browser-confirm"><input type="checkbox" checked={accepted} disabled={busy} onChange={event => setAccepted(event.target.checked)} />{t('unitbvDownload.consent')}</label>
          <button className="button primary mt-5" disabled={!accepted || busy} onClick={() => void save()}><Download size={16} />{t('unitbvDownload.save')}</button></>}
      </>}
      {busy && progress !== null && <><progress max={1} value={progress} aria-label={t('unitbvDownload.progress')} /><p role="status">{number(progress, { style: 'percent', maximumFractionDigits: 0 })}</p><button className="button secondary" disabled={committed.current || finalizing.current} onClick={cancel}>{t('unitbvDownload.cancel')}</button></>}
      {error && <p className="storage-warning mt-5" role="alert">{t(error)}</p>}{result && <p role="status" className="connection-feedback mt-5">{t(result)}</p>}
      <Link className="text-link mt-5" to="/courses">{t('common.courses')}</Link>
    </Card></>
}
