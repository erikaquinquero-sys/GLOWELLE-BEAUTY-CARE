export type UserRole = 'admin' | 'staff' | 'customer'

export type PortalScope = UserRole | 'any'

const SESSION_ERROR_PATTERNS = [
  'jwt expired',
  'invalid jwt',
  'invalid claim',
  'invalid refresh token',
  'refresh token not found',
  'session_not_found',
  'session from session_id claim in jwt does not exist',
  'auth session missing',
  'authsessionmissingerror',
  'user from sub claim in jwt does not exist',
]

const PERMISSION_ERROR_PATTERNS = [
  'permission denied',
  'row-level security',
  'insufficient_privilege',
  'violates row-level security policy',
]

function extractErrorDetails(error: unknown): {
  message: string
  code?: string
  status?: number
} {
  if (!error) return { message: '' }

  if (typeof error === 'string') {
    return { message: error }
  }

  if (typeof error === 'object') {
    const errObj = error as {
      message?: unknown
      code?: unknown
      status?: unknown
      name?: unknown
    }

    const message =
      typeof errObj.message === 'string'
        ? errObj.message
        : typeof errObj.name === 'string'
          ? errObj.name
          : ''

    return {
      message,
      code: typeof errObj.code === 'string' ? errObj.code : undefined,
      status: typeof errObj.status === 'number' ? errObj.status : undefined,
    }
  }

  return { message: '' }
}

export function isSessionExpiredError(error: unknown): boolean {
  const { message, code, status } = extractErrorDetails(error)
  const lower = message.toLowerCase()

  if (code === 'PGRST301' || code === 'PGRST302' || status === 401) {
    return true
  }

  return SESSION_ERROR_PATTERNS.some((pattern) => lower.includes(pattern))
}

export function isPermissionDeniedError(error: unknown): boolean {
  const { message, code, status } = extractErrorDetails(error)
  const lower = message.toLowerCase()

  if (code === '42501' || status === 403) {
    return true
  }

  return PERMISSION_ERROR_PATTERNS.some((pattern) => lower.includes(pattern))
}

export function formatAuthError(
  error: unknown,
  fallback = 'Authentication failed. Please try again.',
): string {
  const { message } = extractErrorDetails(error)
  const lower = message.toLowerCase()

  if (!message) return fallback

  if (lower.includes('invalid login credentials')) {
    return 'Invalid email address or password.'
  }

  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address before signing in.'
  }

  if (isSessionExpiredError(error)) {
    return 'Your session has expired or is no longer valid. Please sign in again.'
  }

  if (lower.includes('too many requests') || lower.includes('rate limit')) {
    return 'Too many sign-in attempts. Please wait a moment and try again.'
  }

  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Network error while contacting the authentication service. Please check your connection.'
  }

  return message
}

export function getPortalHomePath(role: UserRole): string {
  if (role === 'admin') return '/admin'
  if (role === 'staff') return '/staff'
  return '/customer'
}

export function getPortalLoginPath(role: PortalScope): string {
  if (role === 'admin') return '/admin/login'
  if (role === 'staff') return '/staff/login'
  if (role === 'customer') return '/customer/login'
  return '/login'
}

export function getPortalLabel(role: PortalScope): string {
  if (role === 'admin') return 'Admin'
  if (role === 'staff') return 'Staff'
  if (role === 'customer') return 'Customer'
  return 'GLOWELLE'
}
