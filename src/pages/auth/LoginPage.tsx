import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import {
    getPortalHomePath,
    getPortalLabel,
    getPortalLoginPath,
    type PortalScope,
    type UserRole,
} from '../../lib/authErrors'

type LoginPageProps = {
    portal?: PortalScope
}

type LoginLocationState = {
    from?: string
    sessionMessage?: string
} | null

const PORTAL_META: Record<
    PortalScope,
    { badge: string; heading: string; description: string }
> = {
    any: {
        badge: 'BEAUTY & CARE',
        heading: 'Welcome Back',
        description: 'Sign in to your GLOWELLE account',
    },
    customer: {
        badge: 'CUSTOMER PORTAL',
        heading: 'Customer Sign In',
        description: 'Sign in to shop and manage your orders',
    },
    staff: {
        badge: 'STAFF PORTAL',
        heading: 'Staff Sign In',
        description: 'Sign in to access authorized staff operations',
    },
    admin: {
        badge: 'ADMINISTRATION PORTAL',
        heading: 'Admin Sign In',
        description: 'Sign in with your administrator credentials',
    },
}

const PORTAL_LINKS: { scope: PortalScope; label: string; to: string }[] = [
    { scope: 'customer', label: 'Customer', to: '/customer/login' },
    { scope: 'staff', label: 'Staff', to: '/staff/login' },
    { scope: 'admin', label: 'Admin', to: '/admin/login' },
]

function isAllowedRedirectForRole(path: string | undefined, role: UserRole): boolean {
    if (!path || !path.startsWith('/')) return false
    if (role === 'admin') return path.startsWith('/admin') && path !== '/admin/login'
    if (role === 'staff') return path.startsWith('/staff') && path !== '/staff/login'
    return path.startsWith('/customer') && path !== '/customer/login'
}

export function LoginPage({ portal = 'any' }: LoginPageProps) {
    const {
        user,
        profile,
        staffAccount,
        loading: authLoading,
        sessionMessage,
        clearSessionMessage,
        signIn,
        signOut,
    } = useAuth()
    const navigate = useNavigate()
    const location = useLocation()
    const locationState = location.state as LoginLocationState

    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)
    const [switchingAccount, setSwitchingAccount] = useState(false)

    const meta = PORTAL_META[portal]
    const activeNotice = error ? '' : sessionMessage || locationState?.sessionMessage || ''

    const hasValidActiveProfile =
        Boolean(user && profile && profile.is_active) &&
        !(
            profile?.role === 'staff' &&
            staffAccount &&
            staffAccount.employment_status !== 'active'
        )

    // Automatically restore matching active sessions when refreshing or reopening a portal login URL.
    if (!authLoading && hasValidActiveProfile && profile) {
        if (portal === 'any' || portal === profile.role) {
            const targetPath = isAllowedRedirectForRole(
                locationState?.from,
                profile.role,
            )
                ? locationState!.from!
                : getPortalHomePath(profile.role)

            return <Navigate to={targetPath} replace />
        }
    }

    async function handleSwitchSession() {
        setSwitchingAccount(true)
        setError('')
        try {
            await signOut()
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to sign out the current session.',
            )
        } finally {
            setSwitchingAccount(false)
        }
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError('')
        clearSessionMessage()
        setLoading(true)

        try {
            const result = await signIn(email.trim(), password, portal)
            const homePath = getPortalHomePath(result.profile.role)
            const redirectTarget = isAllowedRedirectForRole(
                locationState?.from,
                result.profile.role,
            )
                ? locationState!.from!
                : homePath

            navigate(redirectTarget, { replace: true })
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to sign in. Please check your details.',
            )
        } finally {
            setLoading(false)
        }
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-[#fff8f5] px-4 py-12">
            <div className="w-full max-w-md rounded-2xl border border-[#f0ded8] bg-white p-8 shadow-lg">
                <div className="mb-8 text-center">
                    <Link
                        to="/"
                        className="inline-block text-3xl font-semibold tracking-wide text-[#9b6868]"
                    >
                        GLOWELLE
                    </Link>
                    <p className="mt-1 text-xs font-semibold tracking-[0.25em] text-[#a98b80]">
                        {meta.badge}
                    </p>
                    <p className="mt-6 text-2xl font-medium text-[#513d38]">
                        {meta.heading}
                    </p>
                    <p className="mt-2 text-sm text-[#8b7770]">
                        {meta.description}
                    </p>
                </div>

                {authLoading ? (
                    <div className="py-8 text-center text-sm text-[#8b7770]">
                        Checking your session...
                    </div>
                ) : hasValidActiveProfile && profile && portal !== 'any' && portal !== profile.role ? (
                    <div className="space-y-4">
                        <div className="rounded-xl border border-[#f0ded8] bg-[#fff8f5] p-4 text-sm text-[#513d38]">
                            <p className="font-semibold">
                                Active {getPortalLabel(profile.role)} Session Detected
                            </p>
                            <p className="mt-2 text-[#8b7770]">
                                This browser profile is currently signed in as{' '}
                                <span className="font-medium text-[#513d38]">
                                    {profile.full_name}
                                </span>{' '}
                                ({getPortalLabel(profile.role)}).
                            </p>
                            <p className="mt-2 text-xs text-[#a18d85]">
                                To run {getPortalLabel(portal)} and{' '}
                                {getPortalLabel(profile.role)} portals at the same time on
                                one computer, open a separate browser profile.
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() =>
                                navigate(getPortalHomePath(profile.role), {
                                    replace: true,
                                })
                            }
                            className="w-full rounded-lg bg-[#a97878] px-4 py-3 text-sm font-medium text-white hover:bg-[#916565]"
                        >
                            Continue to {getPortalLabel(profile.role)} Portal
                        </button>

                        <button
                            type="button"
                            disabled={switchingAccount}
                            onClick={() => void handleSwitchSession()}
                            className="w-full rounded-lg border border-[#e7d5cf] px-4 py-3 text-sm font-medium text-[#513d38] hover:bg-[#fff8f5] disabled:opacity-60"
                        >
                            {switchingAccount
                                ? 'Signing out...'
                                : `Sign Out This Browser & Sign In as ${getPortalLabel(portal)}`}
                        </button>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-5">
                        {activeNotice && (
                            <p
                                role="status"
                                className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
                            >
                                {activeNotice}
                            </p>
                        )}

                        <div>
                            <label
                                htmlFor="email"
                                className="mb-2 block text-sm font-medium text-[#513d38]"
                            >
                                Email Address
                            </label>
                            <input
                                id="email"
                                type="email"
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                placeholder="Enter your email"
                                autoComplete="email"
                                required
                                className="w-full rounded-lg border border-[#e7d5cf] px-4 py-3 text-sm outline-none focus:border-[#b77e7e]"
                            />
                        </div>

                        <div>
                            <label
                                htmlFor="password"
                                className="mb-2 block text-sm font-medium text-[#513d38]"
                            >
                                Password
                            </label>
                            <input
                                id="password"
                                type="password"
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                placeholder="Enter your password"
                                autoComplete="current-password"
                                required
                                className="w-full rounded-lg border border-[#e7d5cf] px-4 py-3 text-sm outline-none focus:border-[#b77e7e]"
                            />
                        </div>

                        {error && (
                            <p
                                role="alert"
                                className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
                            >
                                {error}
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full rounded-lg bg-[#a97878] px-4 py-3 font-medium text-white hover:bg-[#916565] disabled:opacity-60"
                        >
                            {loading ? 'Signing in...' : `Sign In${portal !== 'any' ? ` to ${meta.badge.split(' ')[0]}` : ''}`}
                        </button>
                    </form>
                )}

                <div className="mt-6 border-t border-[#f0ded8] pt-5">
                    <p className="mb-3 text-center text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a98b80]">
                        Portal Sign-In Pages
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                        {PORTAL_LINKS.map((item) => {
                            const isCurrent = portal === item.scope
                            return (
                                <Link
                                    key={item.scope}
                                    to={item.to}
                                    className={`rounded-lg border px-2 py-2 text-center text-xs font-medium transition ${
                                        isCurrent
                                            ? 'border-[#a97878] bg-[#fff1ed] text-[#9b6868]'
                                            : 'border-[#e7d5cf] text-[#806d66] hover:border-[#b77e7e] hover:text-[#513d38]'
                                    }`}
                                >
                                    {item.label}
                                </Link>
                            )
                        })}
                    </div>
                    {portal !== 'any' && (
                        <p className="mt-3 text-center text-xs text-[#806d66]">
                            <Link
                                to={getPortalLoginPath('any')}
                                className="hover:underline"
                            >
                                Or use unified GLOWELLE sign-in
                            </Link>
                        </p>
                    )}
                </div>

                {(portal === 'any' || portal === 'customer') && (
                    <p className="mt-5 text-center text-sm text-[#806d66]">
                        Don't have an account?{' '}
                        <Link
                            to="/register"
                            className="font-semibold text-[#a97878] hover:underline"
                        >
                            Create Account
                        </Link>
                    </p>
                )}

                <p className="mt-6 text-center text-xs text-[#a18d85]">
                    Your Glow, Your Beauty, Your Confidence.
                </p>
            </div>
        </main>
    )
}
