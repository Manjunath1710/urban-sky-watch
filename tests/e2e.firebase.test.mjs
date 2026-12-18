/**
 * Urban Sky Watch — End-to-End Live Firebase Lifecycle & Security Verification
 *
 * Tests the real Firebase project configured in .env.local (urban-sky-watch-final):
 * 1. Creates/signs in a temporary observer account + checks admin account custom claim
 * 2. Observer writes user profile (role: 'observer') and submits a 'pending' observation
 * 3. Verifies non-admin self-approval is rejected by Firestore rules (permission-denied)
 * 4. Verifies public/unauthenticated query for status=='approved' excludes the pending observation
 * 5. Admin real-time listener receives the pending observation and approves it
 * 6. Public/Community/Map real-time listener receives the newly approved observation
 * 7. Observer real-time listener sees status transition to 'approved'
 * 8. Cleans up temporary test observation and test observer user
 *
 * Requirements:
 * - Firebase Auth Email/Password provider enabled in Firebase Console
 * - Admin SDK credentials via GOOGLE_APPLICATION_CREDENTIALS (or ADC)
 * - An existing admin user with custom claim { admin: true } (pass --admin-email=...)
 */

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { initializeApp as initializeClientApp, deleteApp as deleteClientApp } from 'firebase/app'
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithCustomToken,
  signOut,
} from 'firebase/auth'
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  addDoc,
  updateDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  terminate,
} from 'firebase/firestore'
import {
  applicationDefault,
  cert,
  deleteApp as deleteAdminApp,
  initializeApp as initializeAdminApp,
} from 'firebase-admin/app'
import { getAuth as getAdminAuth } from 'firebase-admin/auth'
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore'

function loadEnvLocal() {
  const envPath = path.resolve('.env.local')
  if (!fs.existsSync(envPath)) {
    throw new Error('.env.local not found.')
  }
  const env = {}
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq > 0) {
      env[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim()
    }
  }
  return env
}

function parseArgs() {
  let adminEmail = process.env.ADMIN_EMAIL || 'gamingmanju40@gmail.com'
  let keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || null
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith('--admin-email=')) adminEmail = arg.slice(14).trim()
    else if (arg.startsWith('--key=')) keyPath = arg.slice(6).trim()
  }
  return { adminEmail, keyPath }
}

async function main() {
  const env = loadEnvLocal()
  const { adminEmail, keyPath } = parseArgs()
  const projectId = env.VITE_FIREBASE_PROJECT_ID

  console.log('==========================================================')
  console.log('  Urban Sky Watch — Live Firebase E2E Verification Suite  ')
  console.log('==========================================================')
  console.log(`Project ID:  ${projectId}`)
  console.log(`Admin Email: ${adminEmail}`)

  // Initialize Admin SDK
  let credential
  if (keyPath) {
    const keyJson = JSON.parse(fs.readFileSync(path.resolve(keyPath), 'utf8'))
    credential = cert(keyJson)
  } else {
    credential = applicationDefault()
  }

  const adminApp = initializeAdminApp({ credential, projectId }, 'e2e-admin')
  const adminAuth = getAdminAuth(adminApp)
  const adminDb = getAdminFirestore(adminApp)

  // Verify admin user exists and has { admin: true } claim
  const adminRecord = await adminAuth.getUserByEmail(adminEmail)
  assert.equal(
    adminRecord.customClaims?.admin,
    true,
    `Admin user ${adminEmail} must have custom claim { admin: true } before running E2E test.`,
  )
  console.log(`✓ Verified admin custom claim on ${adminEmail} (${adminRecord.uid})`)

  const firebaseConfig = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  }

  const observerClientApp = initializeClientApp(firebaseConfig, 'e2e-observer-client')
  const adminClientApp = initializeClientApp(firebaseConfig, 'e2e-admin-client')
  const publicClientApp = initializeClientApp(firebaseConfig, 'e2e-public-client')

  const observerAuth = getAuth(observerClientApp)
  const observerDb = getFirestore(observerClientApp)
  const adminClientAuth = getAuth(adminClientApp)
  const adminClientDb = getFirestore(adminClientApp)
  const publicDb = getFirestore(publicClientApp)

  let createdObsId = null
  let testObserverUid = null
  const testEmail = `e2e-observer-${Date.now()}@urbanskywatch.test`
  const testPass = `SkyWatch!${Date.now()}`

  const unsubs = []

  try {
    // 1. Register temporary observer
    const obsCred = await createUserWithEmailAndPassword(observerAuth, testEmail, testPass)
    testObserverUid = obsCred.user.uid
    console.log(`✓ Created temporary observer user: ${testObserverUid}`)

    // 2. Sync observer profile
    await setDoc(doc(observerDb, 'users', testObserverUid), {
      uid: testObserverUid,
      email: testEmail,
      displayName: 'E2E Test Observer',
      photoURL: null,
      role: 'observer',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    })
    console.log('✓ Observer profile created in Firestore')

    // 3. Sign in admin client via custom token (preserving { admin: true } claim)
    const adminCustomToken = await adminAuth.createCustomToken(adminRecord.uid, { admin: true })
    await signInWithCustomToken(adminClientAuth, adminCustomToken)
    console.log('✓ Admin client signed in with verified { admin: true } claim')

    // 4. Attach real-time listeners (Public/Community, Observer Dashboard, Admin Queue)
    let publicApproved = []
    let observerOwn = []
    let adminQueue = []

    await new Promise((resolve) => {
      let ready = 0
      const markReady = () => {
        ready += 1
        if (ready === 3) resolve()
      }

      unsubs.push(
        onSnapshot(
          query(collection(publicDb, 'observations'), where('status', '==', 'approved')),
          (snap) => {
            publicApproved = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
            markReady()
          },
        ),
      )
      unsubs.push(
        onSnapshot(
          query(collection(observerDb, 'observations'), where('authorId', '==', testObserverUid)),
          (snap) => {
            observerOwn = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
            markReady()
          },
        ),
      )
      unsubs.push(
        onSnapshot(
          query(collection(adminClientDb, 'observations'), where('status', '==', 'pending')),
          (snap) => {
            adminQueue = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
            markReady()
          },
        ),
      )
    })

    // 5. Observer submits pending observation with coordinates
    const obsRef = await addDoc(collection(observerDb, 'observations'), {
      authorId: testObserverUid,
      authorName: 'E2E Test Observer',
      authorEmail: testEmail,
      place: 'Kodaikanal Solar Observatory',
      title: 'E2E Verification Reading',
      city: 'Kodaikanal',
      state: 'Tamil Nadu',
      location: { placeName: 'Observatory Ridge', latitude: 10.2381, longitude: 77.4892 },
      bortleScale: 3,
      observedAt: new Date().toISOString(),
      sqm: 21.4,
      limitingMagnitude: 6.3,
      photos: [],
      cloudCover: 'Clear (<10%)',
      equipment: 'Naked Eye',
      notes: 'Automated E2E verification record.',
      status: 'pending',
      rejectionReason: null,
      reviewedAt: null,
      reviewedBy: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    createdObsId = obsRef.id
    console.log(`✓ Observer submitted pending observation: ${createdObsId}`)

    // 6. Verify observer cannot self-approve
    await assert.rejects(
      () =>
        updateDoc(doc(observerDb, 'observations', createdObsId), {
          status: 'approved',
          updatedAt: serverTimestamp(),
        }),
      (err) => err?.code === 'permission-denied',
      'Observer self-approval must be denied by Firestore security rules',
    )
    console.log('✓ Confirmed Firestore rules blocked observer self-approval')

    // Wait briefly for real-time snapshots to settle
    await new Promise((r) => setTimeout(r, 1500))

    assert.ok(
      observerOwn.some((o) => o.id === createdObsId && o.status === 'pending'),
      'Observer dashboard must see pending observation in real time',
    )
    assert.ok(
      adminQueue.some((o) => o.id === createdObsId && o.status === 'pending'),
      'Admin queue must see pending observation in real time',
    )
    assert.ok(
      !publicApproved.some((o) => o.id === createdObsId),
      'Public feed must NOT contain pending observation',
    )
    console.log('✓ Real-time sync verified for pending state (Observer + Admin yes, Public no)')

    // 7. Admin approves observation
    await updateDoc(doc(adminClientDb, 'observations', createdObsId), {
      status: 'approved',
      rejectionReason: null,
      reviewedBy: adminRecord.uid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    console.log('✓ Admin approved observation')

    await new Promise((r) => setTimeout(r, 1500))

    assert.ok(
      publicApproved.some((o) => o.id === createdObsId && o.status === 'approved'),
      'Public Community & Map feed must receive approved observation in real time',
    )
    assert.ok(
      observerOwn.some((o) => o.id === createdObsId && o.status === 'approved'),
      'Observer dashboard must reflect approved status in real time',
    )
    assert.ok(
      !adminQueue.some((o) => o.id === createdObsId),
      'Admin pending queue must remove approved observation in real time',
    )
    console.log('✓ Real-time sync verified for approved state across all listeners')

    // Verify direct unauthenticated query sees approved record
    const publicSnap = await getDocs(
      query(collection(publicDb, 'observations'), where('status', '==', 'approved')),
    )
    assert.ok(publicSnap.docs.some((d) => d.id === createdObsId))
    console.log('✓ Confirmed public read access to approved observation')

    console.log('\n==========================================================')
    console.log('✓ ALL LIVE FIREBASE E2E CHECKS PASSED')
    console.log('==========================================================')
  } finally {
    for (const unsub of unsubs) {
      try {
        unsub()
      } catch {}
    }

    if (createdObsId) {
      await adminDb.collection('observations').doc(createdObsId).delete().catch(() => {})
    }
    if (testObserverUid) {
      await adminDb.collection('users').doc(testObserverUid).delete().catch(() => {})
      await adminAuth.deleteUser(testObserverUid).catch(() => {})
    }

    await signOut(observerAuth).catch(() => {})
    await signOut(adminClientAuth).catch(() => {})
    await terminate(observerDb).catch(() => {})
    await terminate(adminClientDb).catch(() => {})
    await terminate(publicDb).catch(() => {})
    await deleteClientApp(observerClientApp).catch(() => {})
    await deleteClientApp(adminClientApp).catch(() => {})
    await deleteClientApp(publicClientApp).catch(() => {})
    await deleteAdminApp(adminApp).catch(() => {})
    console.log('✓ Cleaned up temporary E2E test records and user')
  }
}

main().catch((err) => {
  console.error('\n[E2E FAILURE]', err)
  process.exit(1)
})
