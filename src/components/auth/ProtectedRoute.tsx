import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth, type UserRole } from '../../contexts/AuthContext'
import {
    getPortalHomePath,
    getPortalLabel,
    getPortalLoginPath,
    type PortalScope,
} from '../../lib/authErrors'

type ProtectedRouteProps = {
    allowedRoles?: UserRole[]
}

function resolvePortalScope(allowedRoles?: UserRole[]): PortalScope {
    if (allowedRoles && allowedRoles.length === 1) {
        return allowedRoles[0]
    }
    return 'any'
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
    const {
        user,
        profile,
        staffAccount,
        loading,
        profileError,
        sessionMessage,
        signOut,
        refreshProfile,
    } = useAuth()
    const location = useLocation()
    const navigate = useNavigate()

    const portalScope = resolvePortalScope(allowedRoles)
    const portalLoginPath = getPortalLoginPath(portalScope)

    async function handleLocalSignOut() {
        await signOut()
        navigate(portalLoginPath, { replace: true })
    }

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#fff8f5] px-4">
                <div className="rounded-2xl border border-[#f0ded8] bg-white px-8 py-6 text-center shadow-sm">
                    <p className="text-sm font-medium text-[#513d38]">
                        Verifying your session...
                    </p>
                </div>
            </div>
        )
    }

    if (!user) {
        return (
            <Navigate
                to={portalLoginPath}
                replace
                state={{
                    from: `${location.pathname}${location.search}`,
                    sessionMessage,
                }}
            />
        )
    }

    if (!profile) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-[#fff8f5] px-4 py-12">
                <div className="w-full max-w-md rounded-2xl border border-[#f0ded8] bg-white p-8 text-center shadow-lg">
                    <h1 className="text-xl font-semibold text-[#513d38]">
                        Profile Unavailable
                    </h1>
                    <p className="mt-3 text-sm text-[#8b7770]">
                        {profileError ||
                            'Unable to load your account profile. Please try again or contact the administrator.'}
                    </p>
                    <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
                        <button
                            type="button"
                            onClick={() => void refreshProfile()}
                            className="rounded-lg bg-[#a97878] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#916565]"
                        >
                            Retry
                        </button>
                        <button
                            type="button"
                            onClick={() => void handleLocalSignOut()}
                            className="rounded-lg border border-[#e7d5cf] px-5 py-2.5 text-sm font-medium text-[#513d38] hover:bg-[#fff8f5]"
                        >
                            Sign Out This Session
                        </button>
                    </div>
                </div>
            </main>
        )
    }

    if (!profile.is_active) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-[#fff8f5] px-4 py-12">
                <div className="w-full max-w-md rounded-2xl border border-[#f0ded8] bg-white p-8 text-center shadow-lg">
                    <h1 className="text-xl font-semibold text-[#513d38]">
                        Account Inactive
                    </h1>
                    <p className="mt-3 text-sm text-[#8b7770]">
                        Your account is inactive. Please contact the administrator.
                    </p>
                    <button
                        type="button"
                        onClick={() => void handleLocalSignOut()}
                        className="mt-6 rounded-lg bg-[#a97878] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#916565]"
                    >
                        Sign Out This Session
                    </button>
                </div>
            </main>
        )
    }

    if (
        profile.role === 'staff' &&
        staffAccount &&
        staffAccount.employment_status !== 'active'
    ) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-[#fff8f5] px-4 py-12">
                <div className="w-full max-w-md rounded-2xl border border-[#f0ded8] bg-white p-8 text-center shadow-lg">
                    <h1 className="text-xl font-semibold text-[#513d38]">
                        Staff Access Restricted
                    </h1>
                    <p className="mt-3 text-sm text-[#8b7770]">
                        Your staff employment status is currently{' '}
                        <span className="font-semibold capitalize">
                            {staffAccount.employment_status}
                        </span>
                        . Please contact the administrator.
                    </p>
                    <button
                        type="button"
                        onClick={() => void handleLocalSignOut()}
                        className="mt-6 rounded-lg bg-[#a97878] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#916565]"
                    >
                        Sign Out This Session
                    </button>
                </div>
            </main>
        )
    }

    if (allowedRoles && !allowedRoles.includes(profile.role)) {
        const homePath = getPortalHomePath(profile.role)
        const currentRoleLabel = getPortalLabel(profile.role)
        const requiredRoleLabel = allowedRoles
            .map((role) => getPortalLabel(role))
            .join(' or ')

        return (
            <main className="flex min-h-screen items-center justify-center bg-[#fff8f5] px-4 py-12">
                <div className="w-full max-w-md rounded-2xl border border-[#f0ded8] bg-white p-8 text-center shadow-lg">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a97878]">
                        Portal Access Restricted
                    </p>
                    <h1 className="mt-2 text-2xl font-semibold text-[#513d38]">
                        {requiredRoleLabel} Portal Only
                    </h1>
                    <p className="mt-3 text-sm text-[#8b7770]">
                        You are currently signed in as{' '}
                        <span className="font-semibold text-[#513d38]">
                            {profile.full_name}
                        </span>{' '}
                        ({currentRoleLabel}), which does not have permission to access this
                        section.
                    </p>
                    <p className="mt-2 text-xs text-[#a18d85]">
                        To use another role simultaneously on this computer, open a
                        separate browser profile.
                    </p>
                    <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
                        <button
                            type="button"
                            onClick={() => navigate(homePath, { replace: true })}
                            className="rounded-lg bg-[#a97878] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#916565]"
                        >
                            Go to {currentRoleLabel} Portal
                        </button>
                        <button
                            type="button"
                            onClick={() => void handleLocalSignOut()}
                            className="rounded-lg border border-[#e7d5cf] px-5 py-2.5 text-sm font-medium text-[#513d38] hover:bg-[#fff8f5]"
                        >
                            Sign Out This Session
                        </button>
                    </div>
                </div>
            </main>
        )
    }

    return <Outlet />
}
