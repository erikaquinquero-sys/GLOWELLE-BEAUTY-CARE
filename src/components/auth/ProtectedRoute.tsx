
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'

type UserRole = 'admin' | 'staff' | 'customer'

type ProtectedRouteProps = {
    allowedRoles?: UserRole[]
}

export function ProtectedRoute({
    allowedRoles,
}: ProtectedRouteProps) {
    const { user, profile, loading } = useAuth()

    if (loading) {
        return <div className="p-8 text-center">Loading...</div>
    }

    if (!user) {
        return <Navigate to="/login" replace />
    }

    if (!profile) {
        return (
            <div className="p-8 text-center">
                Unable to load your account profile. Please contact the administrator.
            </div>
        )
    }

    if (!profile.is_active) {
        return (
            <div className="p-8 text-center">
                Your account is inactive. Please contact the administrator.
            </div>
        )
    }

    if (allowedRoles && !allowedRoles.includes(profile.role)) {
        return <Navigate to="/" replace />
    }

    return <Outlet />
}
