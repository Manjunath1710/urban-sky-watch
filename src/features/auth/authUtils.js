export function formatAuthError(error) {
  if (!error) return ''
  const code = error.code || ''
  switch (code) {
    case 'auth/invalid-email':
      return 'The email address format is invalid.'
    case 'auth/user-disabled':
      return 'This user account has been disabled.'
    case 'auth/user-not-found':
      return 'No account exists with this email address.'
    case 'auth/wrong-password':
      return 'Incorrect password. Please try again.'
    case 'auth/invalid-credential':
      return 'Invalid email or password. Please check your details.'
    case 'auth/email-already-in-use':
      return 'An account already exists with this email address.'
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.'
    case 'auth/popup-closed-by-user':
      return 'Google sign-in was cancelled before completion.'
    case 'auth/popup-blocked':
      return 'The sign-in popup was blocked by your browser. Please allow popups.'
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not enabled in your Firebase Console. Please enable Email/Password or Google provider under Authentication > Sign-in method.'
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Google authentication in Firebase Console.'
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with the same email using a different sign-in method.'
    case 'auth/too-many-requests':
      return 'Too many authentication attempts. Please wait a moment and try again.'
    case 'auth/network-request-failed':
      return 'Network error communicating with Firebase Authentication. Check your connection and try again.'
    default:
      return error.message || 'An unexpected authentication error occurred.'
  }
}
