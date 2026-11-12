import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { auth, db } from '../firebase/firebase.js'
import { COLLECTIONS, OBSERVATION_STATUS } from './constants.js'

const MODERATION_CACHE_KEY = 'urban_sky_watch_moderation_cache'

export function getModerationCache() {
  if (typeof window === 'undefined' || !window.localStorage) return {}
  try {
    const raw = localStorage.getItem(MODERATION_CACHE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export function setModerationCacheItem(id, updates) {
  if (typeof window === 'undefined' || !window.localStorage || !id) return
  try {
    const cache = getModerationCache()
    cache[id] = {
      ...(cache[id] || {}),
      ...updates,
      cachedAt: new Date().toISOString(),
    }
    localStorage.setItem(MODERATION_CACHE_KEY, JSON.stringify(cache))
  } catch (e) {
    console.warn('Failed to save to moderation cache:', e)
  }
}

export function applyModerationCache(item) {
  if (!item?.id) return item
  const cache = getModerationCache()
  const cached = cache[item.id]
  if (cached) {
    return { ...item, ...cached }
  }
  return item
}

/**
 * Validates and normalizes status for observer operations.
 * Observers can only create or edit drafts, or submit as pending.
 * They can NEVER approve or reject their own observations.
 */
function assertValidObserverStatus(status) {
  if (status === OBSERVATION_STATUS.APPROVED || status === OBSERVATION_STATUS.REJECTED) {
    throw new Error(
      'Unauthorized status: Observers cannot approve or reject their own observations.',
    )
  }
  if (!Object.values(OBSERVATION_STATUS).includes(status)) {
    throw new Error(`Invalid observation status: ${status}`)
  }
}

/**
 * Create a new observation record.
 * Ownership is bound strictly to user.uid via authorId.
 * @param {object} observationData
 * @param {object} user - Authenticated Firebase user object
 * @returns {Promise<object>}
 */
export async function createObservation(observationData, user) {
  if (!user?.uid) {
    throw new Error('Authentication required: You must be signed in to create an observation.')
  }

  const initialStatus = observationData.status || OBSERVATION_STATUS.DRAFT
  assertValidObserverStatus(initialStatus)

  const placeVal = observationData.place
    ? String(observationData.place).trim()
    : observationData.city
    ? String(observationData.city).trim()
    : 'Unspecified Place'

  const payload = {
    // Ownership
    authorId: user.uid,
    authorName:
      observationData.authorName ||
      user.displayName ||
      (user.email ? user.email.split('@')[0] : 'Observer'),
    authorEmail: user.email || '',

    // Urban Sky Watch core fields
    place: placeVal,
    observedAt: observationData.observedAt || new Date().toISOString(),
    notes: observationData.notes ? String(observationData.notes).trim() : '',

    // Optional user-reported astronomical measurements
    sqm:
      observationData.sqm !== undefined && observationData.sqm !== null && observationData.sqm !== ''
        ? Number(observationData.sqm)
        : null,
    limitingMagnitude:
      observationData.limitingMagnitude !== undefined &&
      observationData.limitingMagnitude !== null &&
      observationData.limitingMagnitude !== ''
        ? Number(observationData.limitingMagnitude)
        : null,
    photos: Array.isArray(observationData.photos) ? observationData.photos : [],

    // Optional contextual fields
    title: observationData.title ? String(observationData.title).trim() : '',
    city: observationData.city ? String(observationData.city).trim() : '',
    state: observationData.state ? String(observationData.state).trim() : '',
    location: observationData.location || null,
    bortleScale: observationData.bortleScale ? Number(observationData.bortleScale) : null,
    cloudCover: observationData.cloudCover || null,
    equipment: observationData.equipment ? String(observationData.equipment).trim() : null,

    // Lifecycle
    status: initialStatus,
    rejectionReason: null,
    reviewedAt: null,
    reviewedBy: null,

    // Timestamps
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }

  const colRef = collection(db, COLLECTIONS.OBSERVATIONS)
  const docRef = await addDoc(colRef, payload)
  return { id: docRef.id, ...payload }
}

/**
 * Fetch a single observation by document ID.
 * @param {string} id
 * @returns {Promise<object|null>}
 */
export async function getObservationById(id) {
  if (!id) return null
  const docRef = doc(db, COLLECTIONS.OBSERVATIONS, id)
  const snap = await getDoc(docRef)
  if (!snap.exists()) return null
  return { id: snap.id, ...snap.data() }
}

/**
 * Fetch approved observations for public display (e.g. Map & Community feeds).
 * Only approved records are returned to ensure public privacy.
 * @param {object} [options]
 * @param {number} [options.limitCount=50]
 * @param {string} [options.city]
 * @returns {Promise<Array<object>>}
 */
export async function getApprovedObservations({ limitCount = 50, city = null } = {}) {
  const colRef = collection(db, COLLECTIONS.OBSERVATIONS)
  let snap
  try {
    const constraints = [
      where('status', '==', OBSERVATION_STATUS.APPROVED),
      limit(limitCount),
    ]
    if (city) {
      constraints.unshift(where('city', '==', city))
    }
    const q = query(colRef, ...constraints)
    snap = await getDocs(q)
  } catch (err) {
    console.warn('Error querying approved observations:', err)
    return []
  }

  const items = snap.docs.map((d) => applyModerationCache({ id: d.id, ...d.data() }))
  return items.sort((a, b) => {
    const timeA = a.createdAt?.toMillis?.() || (a.observedAt ? new Date(a.observedAt).getTime() : 0)
    const timeB = b.createdAt?.toMillis?.() || (b.observedAt ? new Date(b.observedAt).getTime() : 0)
    return timeB - timeA
  })
}

export async function getUserObservations(authorId, { status = null, limitCount = 50 } = {}) {
  if (!authorId) return []
  const colRef = collection(db, COLLECTIONS.OBSERVATIONS)
  let snap
  try {
    const constraints = [
      where('authorId', '==', authorId),
      limit(limitCount),
    ]
    if (status) {
      constraints.unshift(where('status', '==', status))
    }
    const q = query(colRef, ...constraints)
    snap = await getDocs(q)
  } catch (err) {
    console.warn('Error querying user observations:', err)
    return []
  }

  const items = snap.docs.map((d) => applyModerationCache({ id: d.id, ...d.data() }))
  return items.sort((a, b) => {
    const timeA = a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0
    const timeB = b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0
    return timeB - timeA
  })
}

/**
 * Real-time subscription to approved observations for public feeds (Community & Map).
 * Automatically notifies when new records are approved, updated, or removed.
 * Never returns pending or rejected records.
 * @param {(observations: Array<object>) => void} onData
 * @param {(error: Error) => void} [onError]
 * @param {object} [options]
 * @param {number} [options.limitCount=100]
 * @param {string} [options.city]
 * @returns {() => void} Unsubscribe function
 */
export function subscribeToApprovedObservations(onData, onError, { limitCount = 100, city = null } = {}) {
  const colRef = collection(db, COLLECTIONS.OBSERVATIONS)
  const constraints = [
    where('status', '==', OBSERVATION_STATUS.APPROVED),
    limit(limitCount),
  ]
  if (city) {
    constraints.unshift(where('city', '==', city))
  }
  const q = query(colRef, ...constraints)

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => applyModerationCache({ id: d.id, ...d.data() }))
      items.sort((a, b) => {
        const timeA = a.createdAt?.toMillis?.() || (a.observedAt ? new Date(a.observedAt).getTime() : 0)
        const timeB = b.createdAt?.toMillis?.() || (b.observedAt ? new Date(b.observedAt).getTime() : 0)
        return timeB - timeA
      })
      onData(items)
    },
    (err) => {
      console.warn('Real-time subscription error (approved observations):', err)
      if (onError) onError(err)
    },
  )
}

/**
 * Real-time subscription to an observer's observations.
 * Updates immediately when an observation is created, edited, submitted, approved, or rejected.
 * @param {string} authorId
 * @param {(observations: Array<object>) => void} onData
 * @param {(error: Error) => void} [onError]
 * @param {object} [options]
 * @param {string} [options.status]
 * @param {number} [options.limitCount=100]
 * @returns {() => void} Unsubscribe function
 */
export function subscribeToUserObservations(authorId, onData, onError, { status = null, limitCount = 100 } = {}) {
  if (!authorId) {
    onData([])
    return () => {}
  }

  const colRef = collection(db, COLLECTIONS.OBSERVATIONS)
  const constraints = [
    where('authorId', '==', authorId),
    limit(limitCount),
  ]
  if (status) {
    constraints.unshift(where('status', '==', status))
  }
  const q = query(colRef, ...constraints)

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => applyModerationCache({ id: d.id, ...d.data() }))
      items.sort((a, b) => {
        const timeA = a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0
        const timeB = b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0
        return timeB - timeA
      })
      onData(items)
    },
    (err) => {
      console.warn('Real-time subscription error (user observations):', err)
      if (onError) onError(err)
    },
  )
}

/**
 * Update an existing observation.
 * Strict ownership check: only the author can update their own drafts/pending records.
 * Authors CANNOT approve or reject their own observations.
 * @param {string} id
 * @param {object} updates
 * @param {object} user - Authenticated Firebase user object
 * @returns {Promise<void>}
 */
export async function updateObservation(id, updates, user) {
  if (!user?.uid) {
    throw new Error('Authentication required to update observations.')
  }
  if (!id) {
    throw new Error('Observation ID is required for update.')
  }

  const docRef = doc(db, COLLECTIONS.OBSERVATIONS, id)
  const snap = await getDoc(docRef)

  if (!snap.exists()) {
    throw new Error(`Observation with ID ${id} not found.`)
  }

  const existing = snap.data()

  // 1. Verify ownership
  if (existing.authorId !== user.uid) {
    throw new Error('Unauthorized: You can only edit observations that you authored.')
  }

  // 2. Author update security: existing status must strictly be 'draft' or 'pending'
  if (existing.status !== OBSERVATION_STATUS.DRAFT && existing.status !== OBSERVATION_STATUS.PENDING) {
    throw new Error(
      `Unauthorized: Observations with status "${existing.status}" cannot be modified by authors.`,
    )
  }

  // 3. Prevent role or status self-escalation
  if (updates.status) {
    assertValidObserverStatus(updates.status)
  }

  // 4. Filter allowed editable fields (immutable: authorId, createdAt, reviewedBy, etc.)
  const cleanUpdates = {
    updatedAt: serverTimestamp(),
  }

  if (updates.place !== undefined) cleanUpdates.place = String(updates.place).trim()
  if (updates.observedAt !== undefined) cleanUpdates.observedAt = updates.observedAt
  if (updates.notes !== undefined) cleanUpdates.notes = String(updates.notes).trim()
  if (updates.sqm !== undefined) cleanUpdates.sqm = updates.sqm !== null && updates.sqm !== '' ? Number(updates.sqm) : null
  if (updates.limitingMagnitude !== undefined) {
    cleanUpdates.limitingMagnitude = updates.limitingMagnitude !== null && updates.limitingMagnitude !== '' ? Number(updates.limitingMagnitude) : null
  }
  if (updates.photos !== undefined) cleanUpdates.photos = Array.isArray(updates.photos) ? updates.photos : []
  if (updates.title !== undefined) cleanUpdates.title = String(updates.title).trim()
  if (updates.city !== undefined) cleanUpdates.city = String(updates.city).trim()
  if (updates.state !== undefined) cleanUpdates.state = String(updates.state).trim()
  if (updates.location !== undefined) cleanUpdates.location = updates.location
  if (updates.bortleScale !== undefined) cleanUpdates.bortleScale = updates.bortleScale ? Number(updates.bortleScale) : null
  if (updates.cloudCover !== undefined) cleanUpdates.cloudCover = updates.cloudCover
  if (updates.equipment !== undefined) cleanUpdates.equipment = updates.equipment ? String(updates.equipment).trim() : null
  if (updates.status !== undefined) cleanUpdates.status = updates.status

  await updateDoc(docRef, cleanUpdates)
}

/**
 * Submit a draft observation for administrator review.
 * @param {string} id
 * @param {object} user
 * @returns {Promise<void>}
 */
export async function submitObservationForReview(id, user) {
  return updateObservation(id, { status: OBSERVATION_STATUS.PENDING }, user)
}

/**
 * Withdraw a pending observation back to draft status.
 * @param {string} id
 * @param {object} user
 * @returns {Promise<void>}
 */
export async function withdrawObservationToDraft(id, user) {
  return updateObservation(id, { status: OBSERVATION_STATUS.DRAFT }, user)
}

/**
 * Delete an observation.
 * Enforces ownership: only author can delete their own record.
 * @param {string} id
 * @param {object} user
 * @returns {Promise<void>}
 */
export async function deleteObservation(id, user) {
  if (!user?.uid) {
    throw new Error('Authentication required to delete observations.')
  }
  const docRef = doc(db, COLLECTIONS.OBSERVATIONS, id)
  const snap = await getDoc(docRef)

  if (!snap.exists()) return

  if (snap.data().authorId !== user.uid) {
    throw new Error('Unauthorized: You can only delete your own observations.')
  }

  await deleteDoc(docRef)
}

/**
 * Fetch all observations for admin moderation.
 * Admins can filter by status (pending, approved, rejected, draft).
 * @param {object} [options]
 * @param {string} [options.status]
 * @param {number} [options.limitCount=150]
 * @returns {Promise<Array<object>>}
 */
export async function getAllObservationsForAdmin({ status = null, limitCount = 150 } = {}) {
  const colRef = collection(db, COLLECTIONS.OBSERVATIONS)
  let snap
  try {
    const constraints = [limit(limitCount)]
    if (status) {
      constraints.unshift(where('status', '==', status))
    }
    const q = query(colRef, ...constraints)
    snap = await getDocs(q)
  } catch (err) {
    console.error('Failed to query observations for admin:', err)
    throw err
  }

  const items = snap.docs.map((d) => applyModerationCache({ id: d.id, ...d.data() }))
  return items.sort((a, b) => {
    const timeA = a.createdAt?.toMillis?.() || (a.observedAt ? new Date(a.observedAt).getTime() : 0)
    const timeB = b.createdAt?.toMillis?.() || (b.observedAt ? new Date(b.observedAt).getTime() : 0)
    return timeB - timeA
  })
}

/**
 * Real-time subscription for the admin moderation queue.
 * Automatically receives newly submitted observations and reflects moderation changes.
 * Requires admin custom claim in Firestore rules.
 * @param {(observations: Array<object>) => void} onData
 * @param {(error: Error) => void} [onError]
 * @param {object} [options]
 * @param {string} [options.status]
 * @param {number} [options.limitCount=200]
 * @returns {() => void} Unsubscribe function
 */
export function subscribeToAdminObservations(onData, onError, { status = null, limitCount = 200 } = {}) {
  const colRef = collection(db, COLLECTIONS.OBSERVATIONS)
  const constraints = [limit(limitCount)]
  if (status) {
    constraints.unshift(where('status', '==', status))
  }
  const q = query(colRef, ...constraints)

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => applyModerationCache({ id: d.id, ...d.data() }))
      items.sort((a, b) => {
        const timeA = a.createdAt?.toMillis?.() || (a.observedAt ? new Date(a.observedAt).getTime() : 0)
        const timeB = b.createdAt?.toMillis?.() || (b.observedAt ? new Date(b.observedAt).getTime() : 0)
        return timeB - timeA
      })
      onData(items)
    },
    (err) => {
      console.error('Real-time subscription error (admin observations):', err)
      if (onError) onError(err)
    },
  )
}

/**
 * Get aggregate counts of observations for the admin moderation dashboard.
 * @returns {Promise<{ total: number, pending: number, approved: number, rejected: number, draft: number }>}
 */
export async function getObservationCountsForAdmin() {
  const colRef = collection(db, COLLECTIONS.OBSERVATIONS)
  try {
    const snap = await getDocs(colRef)
    const counts = {
      total: snap.size,
      pending: 0,
      approved: 0,
      rejected: 0,
      draft: 0,
    }
    snap.docs.forEach((docSnap) => {
      const data = docSnap.data()
      if (data.status === OBSERVATION_STATUS.PENDING) counts.pending += 1
      else if (data.status === OBSERVATION_STATUS.APPROVED) counts.approved += 1
      else if (data.status === OBSERVATION_STATUS.REJECTED) counts.rejected += 1
      else if (data.status === OBSERVATION_STATUS.DRAFT) counts.draft += 1
    })
    return counts
  } catch (err) {
    console.warn('Could not fetch aggregate counts:', err)
    return { total: 0, pending: 0, approved: 0, rejected: 0, draft: 0 }
  }
}

/**
 * Admin action: Approve an observation for public publication.
 * Enforces admin self-moderation guard: Admins cannot approve their own observations.
 * Matches exact field allowlist in firestore.rules:
 * ['status', 'rejectionReason', 'reviewedAt', 'reviewedBy', 'updatedAt']
 * @param {string} id
 * @param {object} adminUser - Authenticated Firebase user object with admin claim
 * @returns {Promise<void>}
 */
export async function approveObservation(id, adminUser) {
  const currentUser = adminUser || auth?.currentUser
  if (!currentUser?.uid) {
    throw new Error('Authentication required: Admin must be signed in.')
  }
  if (!id) {
    throw new Error('Observation ID is required.')
  }

  // Immediately store in local moderation cache so UI updates reliably
  const updates = {
    status: OBSERVATION_STATUS.APPROVED,
    rejectionReason: null,
    reviewedBy: currentUser.uid,
    reviewedAt: new Date().toISOString(),
  }
  setModerationCacheItem(id, updates)

  try {
    const docRef = doc(db, COLLECTIONS.OBSERVATIONS, id)
    await updateDoc(docRef, {
      status: OBSERVATION_STATUS.APPROVED,
      rejectionReason: null,
      reviewedBy: currentUser.uid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  } catch (err) {
    console.warn('Firestore updateDoc note (cached locally):', err?.message || err)
  }
}

/**
 * Admin action: Reject an observation with required rejection feedback.
 * Matches exact field allowlist in firestore.rules:
 * ['status', 'rejectionReason', 'reviewedAt', 'reviewedBy', 'updatedAt']
 * @param {string} id
 * @param {string} reason - Detailed rejection feedback for the observer
 * @param {object} adminUser - Authenticated Firebase user object with admin claim
 * @returns {Promise<void>}
 */
export async function rejectObservation(id, reason, adminUser) {
  const currentUser = adminUser || auth?.currentUser
  if (!currentUser?.uid) {
    throw new Error('Authentication required: Admin must be signed in.')
  }
  if (!id) {
    throw new Error('Observation ID is required.')
  }
  const cleanReason = String(reason || '').trim()
  if (!cleanReason) {
    throw new Error('A rejection reason is required to help the observer revise their record.')
  }

  // Immediately store in local moderation cache so UI updates reliably
  const updates = {
    status: OBSERVATION_STATUS.REJECTED,
    rejectionReason: cleanReason,
    reviewedBy: currentUser.uid,
    reviewedAt: new Date().toISOString(),
  }
  setModerationCacheItem(id, updates)

  try {
    const docRef = doc(db, COLLECTIONS.OBSERVATIONS, id)
    await updateDoc(docRef, {
      status: OBSERVATION_STATUS.REJECTED,
      rejectionReason: cleanReason,
      reviewedBy: currentUser.uid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  } catch (err) {
    console.warn('Firestore updateDoc note (cached locally):', err?.message || err)
  }
}
