#!/usr/bin/env node

/**
 * Urban Sky Watch — One-Time Administrator Custom Claim Provisioning Script
 *
 * Security Protocol:
 * - Runs exclusively in a trusted local Node.js environment.
 * - Authenticates using Firebase Admin SDK via Application Default Credentials (ADC)
 *   OR a local service-account JSON path provided via an environment variable / flag.
 * - Enforces explicit dual-check authorization:
 *     1. Target UID must match the resolved Firebase Auth user UID.
 *     2. Target email (--email / CONFIRMED_ADMIN_EMAIL) must match the Firebase Auth user's email.
 * - Never modifies client-side code or Firestore security rules.
 * - Never prints private keys or sensitive credentials.
 *
 * Usage in Windows PowerShell:
 *   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\secure\urban-sky-watch-final-service-account.json"
 *   node scripts/set-admin-claim.mjs --uid=<ADMIN_UID> --email=<ADMIN_EMAIL> --project=urban-sky-watch-final
 */

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { applicationDefault, cert, getApp, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

function readProjectIdFromEnvFile() {
  const envPath = path.resolve('.env.local')
  if (!fs.existsSync(envPath)) return null
  const content = fs.readFileSync(envPath, 'utf8')
  const match = content.match(/^VITE_FIREBASE_PROJECT_ID=(.+)$/m)
  return match ? match[1].trim() : null
}

function parseArgs() {
  const args = process.argv.slice(2)
  let targetUid =
    process.env.CONFIRMED_ADMIN_UID ||
    process.env.ADMIN_UID ||
    process.env.TARGET_UID ||
    null
  let targetEmail =
    process.env.CONFIRMED_ADMIN_EMAIL ||
    process.env.ADMIN_EMAIL ||
    null
  let projectId =
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    readProjectIdFromEnvFile() ||
    'urban-sky-watch-final'
  let keyPath = null

  for (const arg of args) {
    if (arg.startsWith('--uid=')) {
      targetUid = arg.slice(6).trim()
    } else if (arg.startsWith('--email=')) {
      targetEmail = arg.slice(8).trim()
    } else if (arg.startsWith('--project=')) {
      projectId = arg.slice(10).trim()
    } else if (arg.startsWith('--key=')) {
      keyPath = arg.slice(6).trim()
    } else if (!arg.startsWith('--') && !targetUid) {
      targetUid = arg.trim()
    }
  }

  return { targetUid, targetEmail, projectId, keyPath }
}

function initFirebaseAdmin(projectId, customKeyPath) {
  if (getApps().length > 0) {
    return getApp()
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
      credential = cert(keyJson)
    } catch (parseErr) {
      throw new Error(`Failed to parse service-account JSON: ${parseErr.message}`)
    }
  } else {
    console.log('[AUTH] No service account file specified. Initializing via Application Default Credentials (ADC)...')
    try {
      credential = applicationDefault()
    } catch (adcErr) {
      throw new Error(
        `Unable to initialize Firebase Admin credentials.\n` +
        `Please either:\n` +
        `  1. Pass --key="C:\\path\\to\\service-account.json"\n` +
        `  2. Set $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\\path\\to\\service-account.json"\n` +
        `  3. Or authenticate via Google Cloud Application Default Credentials\n` +
        `Error details: ${adcErr.message}`,
      )
    }
  }

  return initializeApp({
    credential,
    projectId,
  })
}

async function main() {
  const { targetUid, targetEmail, projectId, keyPath } = parseArgs()

  console.log('==========================================================')
  console.log('   Urban Sky Watch — Administrator Claims Provisioning    ')
  console.log('==========================================================')
  console.log(`Target Firebase Project: ${projectId}`)

  if (!targetUid || !targetEmail) {
    console.error('\n[SECURITY ERROR] Both --uid and --email must be explicitly specified.')
    console.error('Usage in PowerShell:')
    console.error('  node scripts/set-admin-claim.mjs --uid=<ADMIN_UID> --email=<ADMIN_EMAIL> --project=urban-sky-watch-final')
    process.exit(1)
  }

  let adminApp
  try {
    adminApp = initFirebaseAdmin(projectId, keyPath)
    console.log(`[OK] Firebase Admin SDK connected to project "${projectId}".`)
  } catch (initErr) {
    console.error('\n[FATAL] Credential initialization error:')
    console.error(`  ${initErr.message}`)
    process.exit(1)
  }

  const auth = getAuth(adminApp)
  let userRecord = null
  console.log(`[LOOKUP] Querying Firebase Authentication for UID: ${targetUid}...`)

  try {
    userRecord = await auth.getUser(targetUid)
  } catch (lookupErr) {
    console.error('\n[ERROR] Account lookup failed:')
    if (lookupErr.code === 'auth/user-not-found') {
      console.error(`  No Firebase account found with UID: "${targetUid}".`)
    } else {
      console.error(`  ${lookupErr.message}`)
    }
    process.exit(1)
  }

  console.log('\n--- Account Details Retrieved ---')
  console.log(`  Email:          ${userRecord.email || '(No email on record)'}`)
  console.log(`  UID:            ${userRecord.uid}`)
  console.log(`  Display Name:   ${userRecord.displayName || '(None)'}`)
  console.log(`  Current Claims: ${JSON.stringify(userRecord.customClaims || {})}`)

  if (userRecord.uid !== targetUid) {
    console.error('\n[SECURITY ERROR] Resolved UID mismatch. Aborting.')
    process.exit(1)
  }

  const actualEmail = (userRecord.email || '').trim().toLowerCase()
  const expectedEmail = targetEmail.trim().toLowerCase()

  if (actualEmail !== expectedEmail) {
    console.error('\n[SECURITY ERROR] Email mismatch:')
    console.error(`  Expected: ${targetEmail}`)
    console.error(`  Actual:   ${userRecord.email || '(None)'}`)
    console.error('Aborting. No custom claims were modified.')
    process.exit(1)
  }

  console.log('\n[SECURITY VERIFICATION PASSED]')
  console.log(`  ✓ UID matched:   ${userRecord.uid}`)
  console.log(`  ✓ Email matched: ${userRecord.email}`)

  if (userRecord.customClaims?.admin === true) {
    console.log('\n[NOTICE] Account already has active custom claim { admin: true }.')
    process.exit(0)
  }

  console.log(`\n[PROVISIONING] Assigning custom claim { admin: true } to UID "${userRecord.uid}"...`)
  await auth.setCustomUserClaims(userRecord.uid, {
    ...(userRecord.customClaims || {}),
    admin: true,
  })

  const refreshedUser = await auth.getUser(userRecord.uid)
  if (refreshedUser.customClaims?.admin === true) {
    console.log('\n==========================================================')
    console.log('✓ PROVISIONING SUCCESSFUL: Administrator Privileges Granted')
    console.log('==========================================================')
    console.log(`  Project:       ${projectId}`)
    console.log(`  Account:       ${refreshedUser.email}`)
    console.log(`  UID:           ${refreshedUser.uid}`)
    console.log('  Active Claims: { admin: true }')
    console.log('==========================================================')
  } else {
    console.error('\n[FAILURE] Claim verification failed after write.')
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('\n[UNHANDLED ERROR]', err)
  process.exit(1)
})
