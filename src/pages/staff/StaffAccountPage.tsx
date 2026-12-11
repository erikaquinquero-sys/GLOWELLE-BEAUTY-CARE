
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getSupabaseClient } from '../../lib/supabase'

type Profile = {
    id: string
    full_name: string
    phone: string | null
    role: string
    is_active: boolean
    created_at: string
}

type StaffAccount = {
    employee_code: string
    job_title: string
    employment_status: string
    hired_at: string | null
}

type Permission = {
    code: string
    module: string
    description: string
}

export function StaffAccountPage() {
    const navigate = useNavigate()

    const [profile, setProfile] = useState<Profile | null>(null)
    const [staff, setStaff] = useState<StaffAccount | null>(null)
    const [permissions, setPermissions] = useState<Permission[]>([])
    const [email, setEmail] = useState('')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    const loadAccount = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const { data: authData, error: authError } =
                await supabase.auth.getUser()

            if (authError) throw authError

            if (!authData.user) {
                navigate('/login')
                return
            }

            setEmail(authData.user.email ?? '')

            const { data: profileData, error: profileError } = await supabase
                .from('profiles')
                .select('id, full_name, phone, role, is_active, created_at')
                .eq('id', authData.user.id)
                .single()

            if (profileError) throw profileError

            if (profileData.role !== 'staff') {
                throw new Error('This page is only available to staff accounts.')
            }

            const { data: staffData, error: staffError } = await supabase
                .from('staff_accounts')
                .select('employee_code, job_title, employment_status, hired_at')
                .eq('profile_id', authData.user.id)
                .maybeSingle()

            if (staffError) throw staffError

            let permissionData: Permission[] = []

            if (staffData) {
                const { data: staffAccountRow, error: staffAccountError } =
                    await supabase
                        .from('staff_accounts')
                        .select('id')
                        .eq('profile_id', authData.user.id)
                        .single()

                if (staffAccountError) throw staffAccountError

                const { data: assigned, error: permissionError } = await supabase
                    .from('staff_permissions')
                    .select(`
            permissions (
              code,
              module,
              description
            )
          `)
                    .eq('staff_account_id', staffAccountRow.id)

                if (permissionError) throw permissionError

                permissionData = (assigned ?? [])
                    .map((row) => {
                        const permission = row.permissions as unknown as
                            | Permission
                            | null
                        return permission
                    })
                    .filter((permission): permission is Permission => !!permission)
            }

            setProfile(profileData as Profile)
            setStaff(staffData as StaffAccount | null)
            setPermissions(permissionData)
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to load staff account.',
            )
        } finally {
            setLoading(false)
        }
    }, [navigate])

    useEffect(() => {
        void loadAccount()
    }, [loadAccount])

    async function handleSignOut() {
        const supabase = getSupabaseClient()
        const { error: signOutError } = await supabase.auth.signOut()

        if (signOutError) {
            setError(signOutError.message)
            return
        }

        navigate('/login')
    }

    if (loading) {
        return (
            <div className="min-h-screen bg-[#fffaf8] p-10 text-center text-stone-500">
                Loading staff account...
            </div>
        )
    }

    if (error && !profile) {
        return (
            <div className="min-h-screen bg-[#fffaf8] px-5 py-16 text-center">
                <p className="text-red-600">{error}</p>
                <button
                    type="button"
                    onClick={() => navigate('/staff')}
                    className="mt-5 rounded-xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white"
                >
                    Back to Dashboard
                </button>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#fffaf8] px-5 py-10">
            <div className="mx-auto max-w-4xl">
                <button
                    type="button"
                    onClick={() => navigate('/staff')}
                    className="mb-6 text-sm font-semibold text-rose-600"
                >
                    ← Back to Staff Dashboard
                </button>

                <div className="rounded-2xl border border-rose-100 bg-white p-6 sm:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <h1 className="text-3xl font-semibold text-stone-800">
                                My Staff Account
                            </h1>
                            <p className="mt-2 text-sm text-stone-500">
                                View your account details and assigned access.
                            </p>
                        </div>

                        <span
                            className={`rounded-full px-4 py-2 text-xs font-semibold ${profile?.is_active
                                    ? 'bg-green-50 text-green-700'
                                    : 'bg-red-50 text-red-700'
                                }`}
                        >
                            {profile?.is_active ? 'Active Account' : 'Inactive Account'}
                        </span>
                    </div>

                    {error && (
                        <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                            {error}
                        </p>
                    )}

                    <section className="mt-8">
                        <h2 className="font-semibold text-stone-800">
                            Personal Information
                        </h2>

                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            <div className="rounded-xl bg-[#fff8f6] p-4">
                                <p className="text-xs text-stone-500">Full Name</p>
                                <p className="mt-1 font-medium text-stone-800">
                                    {profile?.full_name}
                                </p>
                            </div>

                            <div className="rounded-xl bg-[#fff8f6] p-4">
                                <p className="text-xs text-stone-500">Email Address</p>
                                <p className="mt-1 break-all font-medium text-stone-800">
                                    {email}
                                </p>
                            </div>

                            <div className="rounded-xl bg-[#fff8f6] p-4">
                                <p className="text-xs text-stone-500">Phone Number</p>
                                <p className="mt-1 font-medium text-stone-800">
                                    {profile?.phone || 'Not provided'}
                                </p>
                            </div>

                            <div className="rounded-xl bg-[#fff8f6] p-4">
                                <p className="text-xs text-stone-500">Account Role</p>
                                <p className="mt-1 font-medium capitalize text-stone-800">
                                    {profile?.role}
                                </p>
                            </div>
                        </div>
                    </section>

                    <section className="mt-8">
                        <h2 className="font-semibold text-stone-800">
                            Employment Information
                        </h2>

                        {staff ? (
                            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                <div className="rounded-xl bg-[#fff8f6] p-4">
                                    <p className="text-xs text-stone-500">Employee Code</p>
                                    <p className="mt-1 font-medium text-stone-800">
                                        {staff.employee_code}
                                    </p>
                                </div>

                                <div className="rounded-xl bg-[#fff8f6] p-4">
                                    <p className="text-xs text-stone-500">Job Title</p>
                                    <p className="mt-1 font-medium text-stone-800">
                                        {staff.job_title}
                                    </p>
                                </div>

                                <div className="rounded-xl bg-[#fff8f6] p-4">
                                    <p className="text-xs text-stone-500">Employment Status</p>
                                    <p className="mt-1 font-medium capitalize text-stone-800">
                                        {staff.employment_status.replaceAll('_', ' ')}
                                    </p>
                                </div>

                                <div className="rounded-xl bg-[#fff8f6] p-4">
                                    <p className="text-xs text-stone-500">Hire Date</p>
                                    <p className="mt-1 font-medium text-stone-800">
                                        {staff.hired_at
                                            ? new Date(staff.hired_at).toLocaleDateString('en-PH')
                                            : 'Not provided'}
                                    </p>
                                </div>
                            </div>
                        ) : (
                            <p className="mt-3 text-sm text-stone-500">
                                No employment details have been assigned to this account.
                            </p>
                        )}
                    </section>

                    <section className="mt-8">
                        <h2 className="font-semibold text-stone-800">
                            Assigned Permissions
                        </h2>

                        {permissions.length > 0 ? (
                            <div className="mt-4 space-y-3">
                                {permissions.map((permission) => (
                                    <div
                                        key={permission.code}
                                        className="rounded-xl border border-stone-100 p-4"
                                    >
                                        <p className="font-medium text-stone-800">
                                            {permission.description}
                                        </p>
                                        <p className="mt-1 text-xs text-stone-500">
                                            {permission.module} · {permission.code}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="mt-3 text-sm text-stone-500">
                                No individual permissions are currently assigned.
                            </p>
                        )}
                    </section>

                    <button
                        type="button"
                        onClick={() => void handleSignOut()}
                        className="mt-9 rounded-xl border border-red-200 px-5 py-3 text-sm font-semibold text-red-600 hover:bg-red-50"
                    >
                        Sign Out
                    </button>
                </div>
            </div>
        </div>
    )
}
