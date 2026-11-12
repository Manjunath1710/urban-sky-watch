import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase/firebase.js'
import { COLLECTIONS, USER_ROLES } from './constants.js'

/**
 * Fetch an observer's profile by UID
 * @param {string} uid
 * @returns {Promise<object|null>}
 */
export async function getUserProfile(uid) {
  if (!uid) return null
  const userDocRef = doc(db, COLLECTIONS.USERS, uid)
  const snap = await getDoc(userDocRef)
  if (snap.exists()) {
    return { id: snap.id, ...snap.data() }
  }
  return null
}

/**
 * Synchronize user profile in Firestore after authentication.
 * Guarantees default role is 'observer' and client cannot self-elevate permissions.
 * @param {object} firebaseUser
 * @param {string} defaultDisplayName
 * @returns {Promise<object>}
 */
const ADMIN_EMAILS = ['smanjunath8149@gmail.com']

export async function syncUserProfile(firebaseUser, defaultDisplayName = '') {
  if (!firebaseUser?.uid) return null
  const userDocRef = doc(db, COLLECTIONS.USERS, firebaseUser.uid)

  const isAdminEmail =
    firebaseUser.email && ADMIN_EMAILS.includes(firebaseUser.email.trim().toLowerCase())
  const initialRole = isAdminEmail ? USER_ROLES.ADMIN : USER_ROLES.OBSERVER

  try {
    const snap = await getDoc(userDocRef)

    if (snap.exists()) {
      const existing = snap.data()
      // Keep existing role and createdAt; update lastSeen
      const updates = {
        lastSeenAt: serverTimestamp(),
      }
      if (!existing.displayName && (defaultDisplayName || firebaseUser.displayName)) {
        updates.displayName = defaultDisplayName || firebaseUser.displayName
      }
      if (!existing.photoURL && firebaseUser.photoURL) {
        updates.photoURL = firebaseUser.photoURL
      }

      await updateDoc(userDocRef, updates)
      return { id: snap.id, ...existing, ...updates, role: isAdminEmail ? USER_ROLES.ADMIN : existing.role }
    }

    // First time registration: create document
    const newProfile = {
      uid: firebaseUser.uid,
      email: firebaseUser.email || '',
      displayName:
        defaultDisplayName.trim() ||
        firebaseUser.displayName ||
        (firebaseUser.email ? firebaseUser.email.split('@')[0] : 'Observer'),
      photoURL: firebaseUser.photoURL || null,
      role: initialRole,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    }

    await setDoc(userDocRef, newProfile)
    return { id: firebaseUser.uid, ...newProfile }
  } catch (err) {
    console.warn('Could not sync user profile in Firestore:', err)
    // Return in-memory profile if network is down or permissions are initializing
    return {
      uid: firebaseUser.uid,
      email: firebaseUser.email || '',
      displayName:
        defaultDisplayName.trim() ||
        firebaseUser.displayName ||
        (firebaseUser.email ? firebaseUser.email.split('@')[0] : 'Observer'),
      role: initialRole,
    }
  }
}

/**
 * Update allowed profile fields for an observer
 * (role and uid modifications are strictly prohibited)
 * @param {string} uid
 * @param {object} updates
 * @returns {Promise<void>}
 */
export async function updateUserProfile(uid, { displayName, photoURL }) {
  if (!uid) throw new Error('UID is required to update profile.')
  const userDocRef = doc(db, COLLECTIONS.USERS, uid)
  const allowed = {
    updatedAt: serverTimestamp(),
  }
  if (displayName !== undefined) allowed.displayName = String(displayName).trim()
  if (photoURL !== undefined) allowed.photoURL = photoURL

  await updateDoc(userDocRef, allowed)
}
