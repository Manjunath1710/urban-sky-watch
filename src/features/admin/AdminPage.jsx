import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { getBortleBadgeClasses } from '../../lib/bortle.js'
import {
  approveObservation,
  deleteObservationAsAdmin,
  OBSERVATION_STATUS,
  rejectObservation,
  subscribeToAdminObservations,
} from '../../lib/firestore/index.js'

function getBortleBadge(bortle) {
  if (!bortle) return null
  const colorClass = getBortleBadgeClasses(bortle)

  return (
    <span
      className={`inline-flex items-center rounded-sm border px-2 py-0.5 font-mono text-[11px] font-semibold ${colorClass}`}
    >
      Bortle {bortle}
    </span>
  )
}

export function AdminPage() {
  const { user, userProfile, isAdmin, claims, refreshAdminClaims } = useAuth()

  const [observations, setObservations] = useState([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState(OBSERVATION_STATUS.PENDING)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedRecord, setSelectedRecord] = useState(null)

  // Moderation action states
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')

  // Rejection modal state
  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [rejectTargetId, setRejectTargetId] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectReasonError, setRejectReasonError] = useState('')

  // Credential check refresh state
  const [refreshingClaims, setRefreshingClaims] = useState(false)
  const [claimRefreshNotice, setClaimRefreshNotice] = useState('')
  const [listenerKey, setListenerKey] = useState(0)

  const forceRefresh = useCallback(() => {
    setLoading(true)
    setListenerKey((k) => k + 1)
  }, [])

  const isAuthorizedAdmin = Boolean(isAdmin)

  useEffect(() => {
    if (!isAuthorizedAdmin) {
      return
    }

    const unsubscribe = subscribeToAdminObservations(
      (docs) => {
        setObservations(docs)
        setSelectedRecord((prev) => (prev ? docs.find((d) => d.id === prev.id) || null : null))
        setLoading(false)
      },
      (err) => {
        console.error('Error in real-time admin observations subscription:', err)
        setActionError(
          err.message ||
            'Failed to sync observation records. Ensure custom claims { admin: true } are active.',
        )
        setLoading(false)
      },
      { limitCount: 200 },
    )

    return () => {
      unsubscribe()
    }
  }, [isAuthorizedAdmin, listenerKey])

  async function handleRefreshCredentials() {
    setRefreshingClaims(true)
    setClaimRefreshNotice('')
    try {
      const res = await refreshAdminClaims()
      if (res.hasAdminClaim || res.isAdmin) {
        setClaimRefreshNotice('Admin claims successfully verified and active!')
        forceRefresh()
      } else {
        setClaimRefreshNotice(
          'Token refreshed: No custom claim { admin: true } was found on your Firebase account yet.',
        )
      }
    } catch (err) {
      setClaimRefreshNotice(`Token refresh error: ${err.message}`)
    } finally {
      setRefreshingClaims(false)
    }
  }

  async function handleApprove(record) {
    if (!record?.id) return

    setActionError('')
    setActionSuccess('')
    setBusyId(record.id)

    try {
      await approveObservation(record.id, user)
      setActionSuccess(
        `Observation "${record.place || record.city || 'Submission'}" approved and published to Community and Map.`,
      )
      if (selectedRecord?.id === record.id) {
        setSelectedRecord(null)
      }
    } catch (err) {
      console.error('Failed to approve observation:', err)
      setActionError(err.message || 'Failed to approve observation.')
    } finally {
      setBusyId(null)
    }
  }

  function openRejectModal(record) {
    if (!record?.id) return
    setRejectTargetId(record.id)
    setRejectReason('')
    setRejectReasonError('')
    setRejectModalOpen(true)
  }

  async function confirmReject() {
    if (!rejectReason.trim()) {
      setRejectReasonError('Please provide a reason for rejection to guide the observer.')
      return
    }
    if (rejectReason.trim().length > 500) {
      setRejectReasonError('Rejection reason must be 500 characters or fewer.')
      return
    }

    setActionError('')
    setActionSuccess('')
    setBusyId(rejectTargetId)

    try {
      await rejectObservation(rejectTargetId, rejectReason.trim(), user)
      setActionSuccess('Observation rejected and returned to observer with feedback.')
      setRejectModalOpen(false)
      setRejectTargetId(null)
      setRejectReason('')
      if (selectedRecord?.id === rejectTargetId) {
        setSelectedRecord(null)
      }
    } catch (err) {
      setActionError(err.message || 'Failed to reject observation.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDeleteRecord(record) {
    if (!record?.id) return
    if (
      !window.confirm(
        `Permanently delete observation "${record.place || record.city || record.id}"? This cannot be undone.`,
      )
    ) {
      return
    }

    setActionError('')
    setActionSuccess('')
    setBusyId(record.id)

    try {
      await deleteObservationAsAdmin(record.id, user)
      setActionSuccess(
        `Observation "${record.place || record.city || record.id}" deleted by administrator.`,
      )
      if (selectedRecord?.id === record.id) {
        setSelectedRecord(null)
      }
    } catch (err) {
      setActionError(err.message || 'Failed to delete observation.')
    } finally {
      setBusyId(null)
    }
  }

  // Aggregate counts
  const pendingCount = observations.filter((o) => o.status === OBSERVATION_STATUS.PENDING).length
  const approvedCount = observations.filter((o) => o.status === OBSERVATION_STATUS.APPROVED).length
  const rejectedCount = observations.filter((o) => o.status === OBSERVATION_STATUS.REJECTED).length
  const draftCount = observations.filter((o) => o.status === OBSERVATION_STATUS.DRAFT).length

  // Filtered observations
  const filteredObservations = observations.filter((obs) => {
    if (activeTab !== 'all' && obs.status !== activeTab) {
      return false
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      const matchPlace = (obs.place || '').toLowerCase().includes(q)
      const matchCity = (obs.city || '').toLowerCase().includes(q)
      const matchAuthor = (obs.authorName || '').toLowerCase().includes(q)
      const matchEmail = (obs.authorEmail || '').toLowerCase().includes(q)
      const matchNotes = (obs.notes || '').toLowerCase().includes(q)
      return matchPlace || matchCity || matchAuthor || matchEmail || matchNotes
    }

    return true
  })

  // Access guard: ordinary observers cannot access admin moderation
  if (!isAuthorizedAdmin) {
    return (
      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="rounded-sm border border-red-500/40 bg-surface p-6 sm:p-8">
          <div className="flex items-center gap-2 border-b border-line pb-4">
            <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
            <h1 className="font-mono text-sm uppercase tracking-wider text-red-400 font-semibold">
              Administrative Access Restricted
            </h1>
          </div>

          <div className="mt-6 space-y-4 text-sm text-muted">
            <p className="text-base text-ink">
              Observer account detected: <span className="font-mono text-accent">{user?.email}</span>
            </p>
            <p>
              Urban Sky Watch moderation requires administrative credentials with Firebase custom claim{' '}
              <code className="rounded-xs border border-line bg-bg px-1.5 py-0.5 font-mono text-xs text-amber-300">
                request.auth.token.admin == true
              </code>
              . Ordinary observers are not permitted to inspect or moderate submissions.
            </p>

            <div className="rounded-sm border border-line bg-[#070c16] p-4 text-xs font-mono text-muted space-y-2">
              <p className="text-ink font-semibold">Configuring Admin Claims via Firebase Admin SDK:</p>
              <pre className="overflow-x-auto text-sky-300 p-2 bg-bg rounded-xs border border-line/60">
{`const admin = require('firebase-admin');
admin.initializeApp();

// Set admin claim for your account:
await admin.auth().setCustomUserClaims('${user?.uid || '<OBSERVER_UID>'}', {
  admin: true
});`}
              </pre>
              <p className="text-[11px] text-muted">
                Your UID: <span className="text-ink">{user?.uid}</span> • Role:{' '}
                <span className="text-ink">{userProfile?.role || 'observer'}</span>
              </p>
            </div>

            {claimRefreshNotice && (
              <div
                role="status"
                className="rounded-sm border border-accent/40 bg-accent/10 p-3 text-xs text-accent"
              >
                {claimRefreshNotice}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-4">
              <button
                type="button"
                disabled={refreshingClaims}
                onClick={handleRefreshCredentials}
                className="rounded-sm bg-accent px-4 py-2 text-xs font-medium text-bg hover:bg-accent/90 disabled:opacity-60"
              >
                {refreshingClaims ? 'Refreshing Token...' : 'Re-check Admin Credentials'}
              </button>
              <Link
                to="/dashboard"
                className="rounded-sm border border-line bg-surface-2 px-4 py-2 text-xs text-muted hover:text-ink"
              >
                ← Return to Observer Dashboard
              </Link>
            </div>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex rounded-xs border border-accent/60 bg-accent/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent uppercase">
              Admin Moderation Console
            </span>
            {claims?.admin && (
              <span className="font-mono text-[10px] text-emerald-400">
                ● Claim Active: admin=true
              </span>
            )}
          </div>
          <h1 className="mt-1 text-3xl font-medium tracking-tight text-ink sm:text-4xl">
            Observation Review Queue
          </h1>
          <p className="mt-1 text-sm text-muted">
            Moderate community night sky submissions. Verify astronomical parameters before publishing to the public map and community directory.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={forceRefresh}
            className="rounded-sm border border-line bg-surface px-3 py-2 text-xs font-medium text-muted hover:text-ink"
          >
            {loading ? 'Refreshing...' : '↻ Refresh Queue'}
          </button>
        </div>
      </div>

      {/* Global Action Notices */}
      {actionError && (
        <div
          role="alert"
          className="mt-6 rounded-sm border border-red-500/40 bg-red-950/20 p-4 text-sm text-red-200"
        >
          <p className="font-mono text-xs font-semibold text-red-400">Moderation Notice</p>
          <p className="mt-1">{actionError}</p>
        </div>
      )}

      {actionSuccess && (
        <div
          role="status"
          className="mt-6 rounded-sm border border-emerald-500/40 bg-emerald-950/20 p-4 text-sm text-emerald-200"
        >
          <p className="font-mono text-xs font-semibold text-emerald-400">Success</p>
          <p className="mt-1">{actionSuccess}</p>
        </div>
      )}

      {/* Status Metric Cards */}
      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-sm border border-blue-500/30 bg-surface p-4">
          <p className="font-mono text-xs text-blue-400 uppercase font-semibold">Pending Review</p>
          <p className="mt-1 font-mono text-3xl font-bold text-blue-300">{pendingCount}</p>
          <p className="mt-1 text-[11px] text-muted">Awaiting moderation action</p>
        </div>
        <div className="rounded-sm border border-emerald-500/30 bg-surface p-4">
          <p className="font-mono text-xs text-emerald-400 uppercase font-semibold">Approved</p>
          <p className="mt-1 font-mono text-3xl font-bold text-emerald-300">{approvedCount}</p>
          <p className="mt-1 text-[11px] text-muted">Published to Map & Community</p>
        </div>
        <div className="rounded-sm border border-red-500/30 bg-surface p-4">
          <p className="font-mono text-xs text-red-400 uppercase font-semibold">Rejected</p>
          <p className="mt-1 font-mono text-3xl font-bold text-red-300">{rejectedCount}</p>
          <p className="mt-1 text-[11px] text-muted">Returned with revision notes</p>
        </div>
        <div className="rounded-sm border border-line bg-surface p-4">
          <p className="font-mono text-xs text-muted uppercase font-semibold">Total Records</p>
          <p className="mt-1 font-mono text-3xl font-bold text-ink">{observations.length}</p>
          <p className="mt-1 text-[11px] text-muted">{draftCount} drafts in user dashboards</p>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab(OBSERVATION_STATUS.PENDING)}
            className={`rounded-sm px-3 py-1.5 font-mono text-xs transition-colors ${
              activeTab === OBSERVATION_STATUS.PENDING
                ? 'bg-accent text-bg font-semibold'
                : 'border border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            Pending Review ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab(OBSERVATION_STATUS.APPROVED)}
            className={`rounded-sm px-3 py-1.5 font-mono text-xs transition-colors ${
              activeTab === OBSERVATION_STATUS.APPROVED
                ? 'bg-accent text-bg font-semibold'
                : 'border border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            Approved ({approvedCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab(OBSERVATION_STATUS.REJECTED)}
            className={`rounded-sm px-3 py-1.5 font-mono text-xs transition-colors ${
              activeTab === OBSERVATION_STATUS.REJECTED
                ? 'bg-accent text-bg font-semibold'
                : 'border border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            Rejected ({rejectedCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`rounded-sm px-3 py-1.5 font-mono text-xs transition-colors ${
              activeTab === 'all'
                ? 'bg-accent text-bg font-semibold'
                : 'border border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            All Submissions ({observations.length})
          </button>
        </div>

        <div className="w-full sm:w-64">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search observer, place, city..."
            className="w-full rounded-sm border border-line bg-bg px-3 py-1.5 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-hidden"
          />
        </div>
      </div>

      {/* Main List */}
      <div className="mt-6">
        {loading ? (
          <div className="rounded-sm border border-line bg-surface p-12 text-center">
            <p className="font-mono text-xs tracking-wider text-muted uppercase">
              Loading submission queue...
            </p>
          </div>
        ) : filteredObservations.length === 0 ? (
          <div className="rounded-sm border border-line bg-surface p-12 text-center">
            <p className="inline-flex rounded-sm border border-line bg-surface-2 px-2 py-1 font-mono text-xs tracking-wide text-muted">
              Queue Status
            </p>
            <h2 className="mt-3 text-xl font-medium text-ink">
              {activeTab === OBSERVATION_STATUS.PENDING
                ? 'No Pending Submissions'
                : `No records found under "${activeTab}" filter.`}
            </h2>
            <p className="mt-2 text-sm text-muted max-w-md mx-auto">
              {activeTab === OBSERVATION_STATUS.PENDING
                ? 'All submitted night sky observations have been reviewed. New community submissions will appear here automatically.'
                : 'Try adjusting your search query or switching tabs.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredObservations.map((obs) => {
              const isSelf = obs.authorId === user?.uid
              const isBusy = busyId === obs.id
              const isPending = obs.status === OBSERVATION_STATUS.PENDING
              const isApproved = obs.status === OBSERVATION_STATUS.APPROVED
              const isRejected = obs.status === OBSERVATION_STATUS.REJECTED

              return (
                <div
                  key={obs.id}
                  className="rounded-sm border border-line bg-surface p-6 transition-colors hover:border-line/80"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-2 flex-1">
                      {/* Top Badges */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex rounded-sm px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                            isApproved
                              ? 'border border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                              : isPending
                              ? 'border border-blue-500/40 bg-blue-950/40 text-blue-300'
                              : isRejected
                              ? 'border border-red-500/40 bg-red-950/40 text-red-300'
                              : 'border border-yellow-500/40 bg-yellow-950/40 text-yellow-300'
                          }`}
                        >
                          {obs.status}
                        </span>

                        {getBortleBadge(obs.bortleScale)}

                        {obs.sqm && (
                          <span className="rounded-sm border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                            SQM: {obs.sqm} mag/arcsec²
                          </span>
                        )}

                        {obs.limitingMagnitude && (
                          <span className="rounded-sm border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                            NELM: {obs.limitingMagnitude}
                          </span>
                        )}

                        {isSelf && (
                          <span className="rounded-sm border border-amber-500/40 bg-amber-950/30 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                            Your Own Submission
                          </span>
                        )}
                      </div>

                      {/* Title & Place */}
                      <div>
                        <h3 className="text-lg font-medium text-ink">
                          {obs.place || obs.city || 'Observation Site'}
                        </h3>
                        {obs.title && (
                          <p className="text-xs text-muted mt-0.5">{obs.title}</p>
                        )}
                      </div>

                      {/* Observer Metadata Grid */}
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4 text-xs text-muted pt-1">
                        <div>
                          <span className="font-mono text-[10px] uppercase block text-muted/70">Observer:</span>
                          <span className="text-ink font-medium">{obs.authorName}</span>
                        </div>
                        <div>
                          <span className="font-mono text-[10px] uppercase block text-muted/70">City / State:</span>
                          <span className="text-ink">{obs.city || obs.place}{obs.state ? `, ${obs.state}` : ''}</span>
                        </div>
                        <div>
                          <span className="font-mono text-[10px] uppercase block text-muted/70">Observed At:</span>
                          <span className="text-ink font-mono">
                            {obs.observedAt ? new Date(obs.observedAt).toLocaleString() : 'N/A'}
                          </span>
                        </div>
                        <div>
                          <span className="font-mono text-[10px] uppercase block text-muted/70">Submitted:</span>
                          <span className="text-ink font-mono">
                            {obs.createdAt?.toMillis
                              ? new Date(obs.createdAt.toMillis()).toLocaleDateString()
                              : 'N/A'}
                          </span>
                        </div>
                      </div>

                      {/* Equipment and Cloud cover */}
                      {(obs.equipment || obs.cloudCover) && (
                        <div className="flex flex-wrap gap-3 text-xs text-muted pt-1">
                          {obs.equipment && (
                            <span>
                              <strong className="text-ink font-normal">Equipment:</strong> {obs.equipment}
                            </span>
                          )}
                          {obs.cloudCover && (
                            <span>
                              <strong className="text-ink font-normal">Clouds:</strong> {obs.cloudCover}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Notes Preview */}
                      {obs.notes && (
                        <div className="rounded-sm border border-line/60 bg-bg p-3 text-xs text-muted">
                          <p className="font-mono text-[10px] uppercase font-semibold text-muted/80 mb-1">
                            Field Notes:
                          </p>
                          <p className="line-clamp-2 leading-relaxed">{obs.notes}</p>
                        </div>
                      )}

                      {/* Moderation Notes if rejected */}
                      {isRejected && obs.rejectionReason && (
                        <div className="rounded-sm border border-red-500/30 bg-red-950/20 p-2.5 text-xs text-red-200">
                          <span className="font-mono font-semibold text-red-400">Rejection Reason: </span>
                          {obs.rejectionReason}
                        </div>
                      )}
                    </div>

                    {/* Action Controls */}
                    <div className="flex flex-col gap-2 min-w-[170px] lg:items-end">
                      <button
                        type="button"
                        onClick={() => setSelectedRecord(obs)}
                        className="rounded-sm border border-line bg-surface-2 px-3 py-1.5 text-xs text-ink hover:bg-surface-2/80 w-full sm:w-auto text-center"
                      >
                        Inspect Details
                      </button>

                      {isPending && (
                        <div className="flex flex-col gap-2 w-full sm:w-auto">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApprove(obs)}
                            className="rounded-sm bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
                          >
                            {isBusy ? 'Approving...' : '✓ Approve & Publish'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openRejectModal(obs)}
                            className="rounded-sm border border-red-500/40 bg-red-950/30 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-900/50 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
                          >
                            ✕ Reject with Feedback
                          </button>
                        </div>
                      )}

                      {isApproved && (
                        <span className="font-mono text-xs text-emerald-400">
                          ✓ Live on Community & Map
                        </span>
                      )}

                      {isRejected && (
                        <span className="font-mono text-xs text-red-400">
                          ● Under Revision
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteRecord(obs)}
                        className="rounded-sm border border-line bg-bg px-3 py-1.5 text-xs text-red-400 hover:text-red-300 disabled:opacity-60 w-full sm:w-auto text-center"
                      >
                        Delete Record
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Inspect Individual Submission Modal / Drawer */}
      {selectedRecord && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-sm border border-line bg-surface p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between border-b border-line pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs uppercase text-accent font-semibold">
                    Observation #{selectedRecord.id.slice(0, 8)}
                  </span>
                  <span className="font-mono text-xs text-muted uppercase">
                    • Status: {selectedRecord.status}
                  </span>
                </div>
                <h2 className="mt-1 text-2xl font-medium text-ink">
                  {selectedRecord.place || selectedRecord.city}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="rounded-sm border border-line bg-surface-2 p-1 text-muted hover:text-ink text-sm px-2"
              >
                ✕ Close
              </button>
            </div>

            {/* Complete Data Breakdown */}
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4 rounded-sm border border-line bg-bg p-4 sm:grid-cols-3">
                <div>
                  <p className="font-mono uppercase text-muted text-[10px]">Observer</p>
                  <p className="text-ink font-medium mt-0.5">{selectedRecord.authorName}</p>
                  <p className="text-muted text-[10px]">{selectedRecord.authorEmail}</p>
                </div>
                <div>
                  <p className="font-mono uppercase text-muted text-[10px]">Location</p>
                  <p className="text-ink font-medium mt-0.5">{selectedRecord.place || selectedRecord.city}</p>
                  <p className="text-muted text-[10px]">{selectedRecord.state || 'India'}</p>
                  {selectedRecord.location?.latitude !== undefined &&
                    selectedRecord.location?.longitude !== undefined && (
                      <p className="font-mono text-[10px] text-accent mt-0.5">
                        {Number(selectedRecord.location.latitude).toFixed(4)}°N,{' '}
                        {Number(selectedRecord.location.longitude).toFixed(4)}°E
                      </p>
                    )}
                </div>
                <div>
                  <p className="font-mono uppercase text-muted text-[10px]">Observation Time</p>
                  <p className="text-ink font-mono mt-0.5">
                    {selectedRecord.observedAt ? new Date(selectedRecord.observedAt).toLocaleString() : 'N/A'}
                  </p>
                </div>
                <div>
                  <p className="font-mono uppercase text-muted text-[10px]">Bortle Dark-Sky Scale</p>
                  <p className="text-ink font-medium mt-0.5">
                    {selectedRecord.bortleScale ? `Class ${selectedRecord.bortleScale}` : 'Not Specified'}
                  </p>
                </div>
                <div>
                  <p className="font-mono uppercase text-muted text-[10px]">Sky Quality (SQM)</p>
                  <p className="text-ink font-mono mt-0.5">
                    {selectedRecord.sqm ? `${selectedRecord.sqm} mag/arcsec²` : 'None reported'}
                  </p>
                </div>
                <div>
                  <p className="font-mono uppercase text-muted text-[10px]">Limiting Magnitude</p>
                  <p className="text-ink font-mono mt-0.5">
                    {selectedRecord.limitingMagnitude ? selectedRecord.limitingMagnitude : 'None reported'}
                  </p>
                </div>
                <div>
                  <p className="font-mono uppercase text-muted text-[10px]">Cloud Cover</p>
                  <p className="text-ink mt-0.5">{selectedRecord.cloudCover || 'Unspecified'}</p>
                </div>
                <div>
                  <p className="font-mono uppercase text-muted text-[10px]">Equipment</p>
                  <p className="text-ink mt-0.5">{selectedRecord.equipment || 'Naked Eye'}</p>
                </div>
                <div>
                  <p className="font-mono uppercase text-muted text-[10px]">Submission ID</p>
                  <p className="text-muted font-mono text-[10px] mt-0.5 truncate">{selectedRecord.id}</p>
                </div>
              </div>

              {/* Full Field Notes */}
              <div>
                <p className="font-mono uppercase text-muted text-[10px] font-semibold mb-1">
                  Observer Field Notes & Sky Narrative
                </p>
                <div className="rounded-sm border border-line bg-bg p-4 text-ink leading-relaxed">
                  {selectedRecord.notes || 'No field notes provided.'}
                </div>
              </div>

              {/* Photos */}
              {Array.isArray(selectedRecord.photos) && selectedRecord.photos.length > 0 && (
                <div>
                  <p className="font-mono uppercase text-muted text-[10px] font-semibold mb-1">
                    Attached Photographs ({selectedRecord.photos.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selectedRecord.photos.map((url, i) => (
                      <a
                        key={i}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-sm border border-line bg-surface-2 px-2.5 py-1 font-mono text-[11px] text-accent hover:underline truncate max-w-xs"
                      >
                        Photo #{i + 1}: {url}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Moderation History */}
              {selectedRecord.reviewedAt && (
                <div className="rounded-sm border border-line/60 bg-surface-2 p-3 text-[11px] text-muted">
                  <p className="font-mono uppercase text-ink font-semibold">Moderation Record</p>
                  <p className="mt-1">
                    Reviewed on{' '}
                    {selectedRecord.reviewedAt?.toMillis
                      ? new Date(selectedRecord.reviewedAt.toMillis()).toLocaleString()
                      : 'Just now'}{' '}
                    by <span className="font-mono text-ink">{selectedRecord.reviewedBy}</span>
                  </p>
                  {selectedRecord.rejectionReason && (
                    <p className="mt-1 text-red-300">
                      Reason: {selectedRecord.rejectionReason}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Modal Bottom Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  className="rounded-sm border border-line bg-surface-2 px-4 py-2 text-xs text-muted hover:text-ink"
                >
                  Close Inspection
                </button>
                <button
                  type="button"
                  disabled={busyId === selectedRecord.id}
                  onClick={() => handleDeleteRecord(selectedRecord)}
                  className="rounded-sm border border-red-500/40 bg-bg px-3.5 py-2 text-xs text-red-400 hover:text-red-300 disabled:opacity-60"
                >
                  Delete Record
                </button>
              </div>

              {selectedRecord.status === OBSERVATION_STATUS.PENDING && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === selectedRecord.id}
                    onClick={() => openRejectModal(selectedRecord)}
                    className="rounded-sm border border-red-500/40 bg-red-950/30 px-3.5 py-2 text-xs font-semibold text-red-300 hover:bg-red-900/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Reject...
                  </button>
                  <button
                    type="button"
                    disabled={busyId === selectedRecord.id}
                    onClick={() => handleApprove(selectedRecord)}
                    className="rounded-sm bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busyId === selectedRecord.id ? 'Approving...' : 'Approve & Publish'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rejection Modal */}
      {rejectModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-sm border border-line bg-surface p-6 space-y-4">
            <div className="border-b border-line pb-3">
              <h3 className="text-lg font-medium text-ink">Reject Observation Submission</h3>
              <p className="text-xs text-muted mt-1">
                Provide clear, actionable feedback to the observer explaining what needs revision before resubmission.
              </p>
            </div>

            {rejectReasonError && (
              <p className="text-xs font-mono text-red-400">{rejectReasonError}</p>
            )}

            <div>
              <label
                htmlFor="rejectReason"
                className="block font-mono text-xs uppercase tracking-wide text-muted"
              >
                Rejection Reason & Revision Feedback *
              </label>
              <textarea
                id="rejectReason"
                rows={4}
                maxLength={500}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Please clarify the observation place name; the coordinates or Bortle rating (Class 2) seem inconsistent with downtown Mumbai light dome levels."
                className="mt-1.5 block w-full rounded-sm border border-line bg-bg px-3 py-2 text-xs text-ink placeholder:text-muted focus:border-red-400 focus:outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setRejectModalOpen(false)}
                className="rounded-sm border border-line bg-surface-2 px-3 py-2 text-xs text-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === rejectTargetId}
                onClick={confirmReject}
                className="rounded-sm bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-60"
              >
                {busyId === rejectTargetId ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
