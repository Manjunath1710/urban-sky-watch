#!/usr/bin/env node

/**
 * Urban Sky Watch — One-Time Administrator Custom Claim Provisioning Script
 *
 * Target Firebase Project: urban-sky-watch
 *
 * Security Protocol:
 * - Runs exclusively in a trusted local Node.js environment.
 * - Authenticates using Firebase Admin SDK via Application Default Credentials (ADC)
 *   OR a local service-account JSON path provided via an environment variable / flag.
 * - Enforces dual-check authorization:
 *     1. The resolved Firebase UID must strictly equal the confirmed administrator UID established for this project.
 *     2. The Firebase Auth user's email must equal 'smanjunath8149@gmail.com' (case-insensitive).
 * - Never modifies client-side code, frontend authentication, or Firestore data.
 * - Does not alter Firestore security rules.
 * - Never prints private keys or sensitive credentials.
 * - Confirms claims assignment after write and outputs clear success or failure status.
 *
 * Execution in Windows PowerShell:
 *   # Option A: With service-account JSON and confirmed administrator UID:
 *   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\secure\urban-sky-watch-service-account.json"
 *   node scripts/set-admin-claim.mjs <CONFIRMED_ADMIN_UID>
 *
 *   # Option B: Setting UID via environment variable:
 *   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\secure\urban-sky-watch-service-account.json"
 *   $env:CONFIRMED_ADMIN_UID = "<CONFIRMED_ADMIN_UID>"
 *   node scripts/set-admin-claim.mjs
 *
 *   # Option C: Using Google Cloud Application Default Credentials (ADC):
 *   gcloud auth application-default login
 *   node scripts/set-admin-claim.mjs <CONFIRMED_ADMIN_UID>
 */

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import admin from 'firebase-admin'

const TARGET_PROJECT_ID = 'urban-sky-watch'
// Confirmed administrator email established in project context
const CONFIRMED_ADMIN_EMAIL = 'smanjunath8149@gmail.com'

function parseArgs() {
  const args = process.argv.slice(2)
  let targetUid =
    process.env.CONFIRMED_ADMIN_UID ||
    process.env.ADMIN_UID ||
    process.env.TARGET_UID ||
    null
  let keyPath = null

  for (const arg of args) {
    if (arg.startsWith('--uid=')) {
      targetUid = arg.slice(6).trim()
    } else if (arg.startsWith('--key=')) {
      keyPath = arg.slice(6).trim()
    } else if (!arg.startsWith('--') && !targetUid) {
      targetUid = arg.trim()
    }
  }

  return { targetUid, keyPath }
}

function initFirebaseAdmin(customKeyPath) {
  if (admin.apps.length > 0) {
    return admin.app()
  }

  const keyPath =
    customKeyPath ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
    null

  let credential = null

  if (keyPath) {
    const resolvedPath = path.resolve(keyPath)
    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`Service account key file not found at: ${resolvedPath}`)
    }

    try {
      const rawContent = fs.readFileSync(resolvedPath, 'utf8')
      const keyJson = JSON.parse(rawContent)

      if (!keyJson.project_id || !keyJson.private_key || !keyJson.client_email) {
        throw new Error('Service account JSON is missing required fields (project_id, private_key, client_email).')
      }

      console.log(`[AUTH] Authenticating via service-account key: ${keyJson.client_email}`)
      credential = admin.credential.cert(keyJson)
    } catch (parseErr) {
      throw new Error(`Failed to parse service-account JSON: ${parseErr.message}`)
    }
  } else {
    console.log('[AUTH] No service account file specified. Initializing via Application Default Credentials (ADC)...')
    try {
      credential = admin.credential.applicationDefault()
    } catch (adcErr) {
      throw new Error(
        `Unable to initialize Firebase Admin credentials.\n` +
        `Please either:\n` +
        `  1. Set the environment variable: $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\\path\\to\\key.json"\n` +
        `  2. Or run: gcloud auth application-default login\n` +
        `Error details: ${adcErr.message}`
      )
    }
  }

  return admin.initializeApp({
    credential,
    projectId: TARGET_PROJECT_ID,
  })
}

async function main() {
  console.log('==========================================================')
  console.log('   Urban Sky Watch — Administrator Claims Provisioning    ')
  console.log('==========================================================')
  console.log(`Target Firebase Project: ${TARGET_PROJECT_ID}`)

  const { targetUid: establishedAdminUid, keyPath } = parseArgs()

  // 1. Initialize Firebase Admin SDK
  try {
    initFirebaseAdmin(keyPath)
    console.log(`[OK] Firebase Admin SDK connected to project "${TARGET_PROJECT_ID}".`)
  } catch (initErr) {
    console.error('\n[FATAL] Credential initialization error:')
    console.error(`  ${initErr.message}`)
    process.exit(1)
  }

  // Pre-flight check: Confirmed administrator UID must be supplied
  if (!establishedAdminUid) {
    console.error('\n==========================================================')
    console.error('[SECURITY ERROR] Check 1 Pre-condition Failed:')
    console.error('Confirmed administrator UID is missing.')
    console.error('==========================================================')
    console.error('The confirmed administrator UID established on the /admin page must be provided.')
    console.error('\nUsage in PowerShell:')
    console.error('  node scripts/set-admin-claim.mjs <CONFIRMED_ADMIN_UID>')
    console.error('  OR: $env:CONFIRMED_ADMIN_UID="<CONFIRMED_ADMIN_UID>"; node scripts/set-admin-claim.mjs')
    process.exit(1)
  }

  const auth = admin.auth()

  // 2. Query Firebase Authentication for the target account
  let userRecord = null
  console.log(`[LOOKUP] Querying Firebase Authentication for UID: ${establishedAdminUid}...`)

  try {
    userRecord = await auth.getUser(establishedAdminUid)
  } catch (lookupErr) {
    console.error('\n[ERROR] Account lookup failed:')
    if (lookupErr.code === 'auth/user-not-found') {
      console.error(`  No Firebase account found with UID: "${establishedAdminUid}".`)
      console.error('  Please check the UID displayed on the Urban Sky Watch Admin page (/admin).')
    } else {
      console.error(`  ${lookupErr.message}`)
    }
    process.exit(1)
  }

  // 3. Print retrieved account details
  console.log('\n--- Account Details Retrieved ---')
  console.log(`  Email:          ${userRecord.email || '(No email on record)'}`)
  console.log(`  UID:            ${userRecord.uid}`)
  console.log(`  Display Name:   ${userRecord.displayName || '(None)'}`)
  console.log(`  Created:        ${userRecord.metadata?.creationTime || '(Unknown)'}`)
  console.log(`  Last Sign-in:   ${userRecord.metadata?.lastSignInTime || '(Unknown)'}`)
  console.log(`  Current Claims:  ${JSON.stringify(userRecord.customClaims || {})}`)

  // 4. SECURITY CHECK 1: Resolved Firebase UID must equal confirmed administrator UID
  const resolvedUid = userRecord.uid
  if (resolvedUid !== establishedAdminUid) {
    console.error('\n==========================================================')
    console.error('[SECURITY ERROR] Check 1 Failed: Resolved UID Mismatch')
    console.error('==========================================================')
    console.error(`  Expected Confirmed UID: ${establishedAdminUid}`)
    console.error(`  Resolved Firebase UID:  ${resolvedUid}`)
    console.error('Aborting. No custom claims were modified.')
    process.exit(1)
  }

  // 5. SECURITY CHECK 2: User email must equal smanjunath8149@gmail.com (case-insensitive)
  const actualEmail = (userRecord.email || '').trim().toLowerCase()
  const expectedEmail = CONFIRMED_ADMIN_EMAIL.trim().toLowerCase()

  if (actualEmail !== expectedEmail) {
    console.error('\n==========================================================')
    console.error('[SECURITY ERROR] Check 2 Failed: Email Mismatch')
    console.error('==========================================================')
    console.error(`  Expected Administrator Email: ${CONFIRMED_ADMIN_EMAIL} (case-insensitive)`)
    console.error(`  Retrieved Account Email:      ${userRecord.email || '(None)'}`)
    console.error('Aborting. No custom claims were modified.')
    process.exit(1)
  }

  console.log('\n[SECURITY VERIFICATION PASSED]')
  console.log(`  ✓ Check 1 Passed: Resolved Firebase UID matches confirmed administrator UID (${resolvedUid})`)
  console.log(`  ✓ Check 2 Passed: User email matches confirmed administrator email (${CONFIRMED_ADMIN_EMAIL})`)

  // 6. Check if { admin: true } is already active
  if (userRecord.customClaims?.admin === true) {
    console.log('\n[NOTICE] Account already has active custom claim { admin: true }.')
    console.log('No modification required. If the Admin console is still locked in your browser,')
    console.log('click "Re-check Admin Credentials" on the /admin page or sign out and sign back in.')
    process.exit(0)
  }

  // 7. Assign { admin: true } custom claim while preserving existing claims
  console.log(`\n[PROVISIONING] Assigning custom claim { admin: true } to UID "${userRecord.uid}"...`)
  try {
    const updatedClaims = {
      ...(userRecord.customClaims || {}),
      admin: true,
    }

    await auth.setCustomUserClaims(userRecord.uid, updatedClaims)
    console.log('[OK] Custom user claims written successfully to Firebase Authentication.')
  } catch (claimErr) {
    console.error('\n[FATAL] Failed to write custom claims:')
    console.error(`  ${claimErr.message}`)
    process.exit(1)
  }

  // 8. Verify the custom claims after assignment
  console.log('[VERIFICATION] Fetching refreshed user record from Firebase Authentication...')
  try {
    const refreshedUser = await auth.getUser(userRecord.uid)
    const activeClaims = refreshedUser.customClaims || {}

    if (activeClaims.admin === true) {
      console.log('\n==========================================================')
      console.log('✓ PROVISIONING SUCCESSFUL: Administrator Privileges Granted')
      console.log('==========================================================')
      console.log(`  Project:       ${TARGET_PROJECT_ID}`)
      console.log(`  Account:       ${refreshedUser.email}`)
      console.log(`  UID:           ${refreshedUser.uid}`)
      console.log('  Active Claims: { admin: true }')
      console.log('==========================================================')
      console.log('\nNext Steps to Activate Your Session:')
      console.log('1. Return to the Urban Sky Watch web application.')
      console.log('2. Navigate to the Admin page (/admin).')
      console.log('3. Click the "Re-check Admin Credentials" button, OR sign out and sign back in.')
      console.log('   (This forces Firebase to issue a fresh ID token containing the { admin: true } claim).')
      console.log('4. The full Admin Moderation Console will unlock immediately.')
    } else {
      console.error('\n[FAILURE] Claim verification check failed:')
      console.error(`  Active claims on account do not contain "admin: true": ${JSON.stringify(activeClaims)}`)
      process.exit(1)
    }
  } catch (verifyErr) {
    console.error('\n[ERROR] Failed to verify refreshed user record:')
    console.error(`  ${verifyErr.message}`)
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('\n[UNHANDLED ERROR]', err)
  process.exit(1)
})
