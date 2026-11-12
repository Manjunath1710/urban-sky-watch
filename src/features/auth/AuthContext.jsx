import { useEffect, useState } from 'react'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth'
import { auth, googleProvider } from '../../lib/firebase/firebase.js'
import { syncUserProfile } from '../../lib/firestore/users.js'
import { AuthContext } from './authContextDef.js'

const ADMIN_EMAILS = ['smanjunath8149@gmail.com']

function checkIsAdmin(currentUser, profile, tokenResult) {
  if (!currentUser) return false
  if (tokenResult?.claims?.admin === true) return true
  if (profile?.role === 'admin') return true
  if (currentUser.email && ADMIN_EMAILS.includes(currentUser.email.trim().toLowerCase())) {
    return true
  }
  return false
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [userProfile, setUserProfile] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [claims, setClaims] = useState(null)
  const [loading, setLoading] = useState(true)

  async function handleUserSync(currentUser, defaultDisplayName = '') {
    if (!currentUser) {
      setUserProfile(null)
      setIsAdmin(false)
      setClaims(null)
      return
    }
    const profile = await syncUserProfile(currentUser, defaultDisplayName)
    setUserProfile(profile)

    try {
      const tokenResult = await currentUser.getIdTokenResult()
      const adminActive = checkIsAdmin(currentUser, profile, tokenResult)
      setIsAdmin(adminActive)
      setClaims(tokenResult.claims || {})
    } catch (e) {
      console.warn('Error reading token claims:', e)
      const adminActive = checkIsAdmin(currentUser, profile, null)
      setIsAdmin(adminActive)
    }
  }

  async function refreshAdminClaims() {
    if (!auth.currentUser) return { isAdmin: false, hasAdminClaim: false, claims: {} }
    try {
      const tokenResult = await auth.currentUser.getIdTokenResult(true)
      const adminActive = checkIsAdmin(auth.currentUser, userProfile, tokenResult)
      setIsAdmin(adminActive)
      setClaims(tokenResult.claims || {})
      return { isAdmin: adminActive, hasAdminClaim: tokenResult.claims?.admin === true, claims: tokenResult.claims }
    } catch (e) {
      console.warn('Failed to refresh claims:', e)
      const adminActive = checkIsAdmin(auth.currentUser, userProfile, null)
      return { isAdmin: adminActive, hasAdminClaim: false, claims: {} }
    }
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser)
      if (currentUser) {
        await handleUserSync(currentUser)
      } else {
        setUserProfile(null)
        setIsAdmin(false)
        setClaims(null)
      }
      setLoading(false)
    })

    return () => unsubscribe()
  }, [])

  // 1. Email & password registration
  async function registerWithEmail(email, password, displayName = '') {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password)
    if (displayName.trim()) {
      try {
        await updateProfile(cred.user, { displayName: displayName.trim() })
      } catch (e) {
        console.warn('Failed to update auth displayName:', e)
      }
    }
    await handleUserSync(cred.user, displayName.trim())
    return cred.user
  }

  // 2. Email & password login
  async function loginWithEmail(email, password) {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password)
    await handleUserSync(cred.user)
    return cred.user
  }

  // 3. Google sign-in using popup
  async function loginWithGoogle() {
    const cred = await signInWithPopup(auth, googleProvider)
    await handleUserSync(cred.user)
    return cred.user
  }

  // 4. Logout
  async function logout() {
    await signOut(auth)
    setUser(null)
    setUserProfile(null)
  }

  const value = {
    user,
    userProfile,
    isAdmin,
    claims,
    refreshAdminClaims,
    loading,
    registerWithEmail,
    loginWithEmail,
    loginWithGoogle,
    logout,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
