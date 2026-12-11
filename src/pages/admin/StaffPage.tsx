
import { useCallback, useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase'

type StaffAccount = {
    id: string
    profile_id: string
    employee_code: string
    job_title: string
    employment_status: string
    hired_at: string | null
    deactivated_at: string | null
}

type Profile = {
    id: string
    full_name: string
    phone: string | null
    is_active: boolean
}

type Permission = {
    id: string
    code: string
    module: string
    description: string
}

type StaffPermission = {
    id: string
    staff_account_id: string
    permission_id: string
}

type StaffRecord = {
    account: StaffAccount
    profile: Profile | undefined
    permissions: Permission[]
}

export function StaffPage() {
    const [staff, setStaff] = useState<StaffRecord[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [search, setSearch] = useState('')
    const [selectedStaff, setSelectedStaff] = useState<StaffRecord | null>(null)

    const loadStaff = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const [
                staffResult,
                profilesResult,
                permissionsResult,
                assignmentsResult,
            ] = await Promise.all([
                supabase
                    .from('staff_accounts')
                    .select(`
                        id,
                        profile_id,
                        employee_code,
                        job_title,
                        employment_status,
                        hired_at,
                        deactivated_at
                    `)
                    .order('created_at', { ascending: false }),

                supabase
                    .from('profiles')
                    .select('id, full_name, phone, is_active'),

                supabase
                    .from('permissions')
                    .select('id, code, module, description')
                    .order('module'),

                supabase
                    .from('staff_permissions')
                    .select('id, staff_account_id, permission_id'),
            ])

            if (staffResult.error) throw staffResult.error
            if (profilesResult.error) throw profilesResult.error
            if (permissionsResult.error) throw permissionsResult.error
            if (assignmentsResult.error) throw assignmentsResult.error

            const accounts = (staffResult.data ?? []) as StaffAccount[]
            const profiles = (profilesResult.data ?? []) as Profile[]
            const permissions = (permissionsResult.data ?? []) as Permission[]
            const assignments = (assignmentsResult.data ?? []) as StaffPermission[]

            const profileMap = new Map(
                profiles.map((profile) => [profile.id, profile]),
            )

            const permissionMap = new Map(
                permissions.map((permission) => [permission.id, permission]),
            )

            const records: StaffRecord[] = accounts.map((account) => {
                const assignedPermissions = assignments
                    .filter(
                        (assignment) =>
                            assignment.staff_account_id === account.id,
                    )
                    .map((assignment) =>
                        permissionMap.get(assignment.permission_id),
                    )
                    .filter(
                        (permission): permission is Permission =>
                            Boolean(permission),
                    )

                return {
                    account,
                    profile: profileMap.get(account.profile_id),
                    permissions: assignedPermissions,
                }
            })

            setStaff(records)
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load staff accounts.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadStaff()
    }, [loadStaff])

    const filteredStaff = staff.filter(({ account, profile }) => {
        const term = search.toLowerCase()

        return (
            account.employee_code.toLowerCase().includes(term) ||
            account.job_title.toLowerCase().includes(term) ||
            account.employment_status.toLowerCase().includes(term) ||
            (profile?.full_name ?? '').toLowerCase().includes(term) ||
            (profile?.phone ?? '').toLowerCase().includes(term)
        )
    })

    const activeCount = staff.filter(
        ({ account, profile }) =>
            account.employment_status.toLowerCase() === 'active' &&
            profile?.is_active,
    ).length

    const inactiveCount = staff.length - activeCount

    function formatDate(date: string | null) {
        if (!date) return 'Not provided'

        const parsedDate = new Date(date)

        if (Number.isNaN(parsedDate.getTime())) return date

        return parsedDate.toLocaleDateString('en-PH', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        })
    }

    function getEmploymentStatus(status: string) {
        return status.replaceAll('_', ' ')
    }

    function isStaffActive(record: StaffRecord) {
        return (
            record.account.employment_status.toLowerCase() === 'active' &&
            record.profile?.is_active === true
        )
    }

    return (
        <div className="beauty-page space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <p className="beauty-eyebrow">Administration</p>
                    <h1 className="beauty-heading mt-1 text-3xl">
                        Staff Management
                    </h1>
                    <p className="mt-2 text-sm text-stone-500">
                        Manage staff information, employment records, and system permissions.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => void loadStaff()}
                    disabled={loading}
                    className="beauty-button-outline disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {loading ? 'Refreshing...' : 'Refresh Staff'}
                </button>
            </div>

            {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    <div className="flex items-start justify-between gap-3">
                        <p>{error}</p>
                        <button
                            type="button"
                            onClick={() => setError('')}
                            className="font-semibold underline"
                        >
                            Dismiss
                        </button>
                    </div>
                </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
                <div className="beauty-card p-5">
                    <p className="text-sm font-medium text-stone-500">
                        Registered Staff
                    </p>
                    <p className="mt-3 text-3xl font-semibold text-stone-800">
                        {staff.length}
                    </p>
                    <p className="mt-1 text-xs text-stone-400">
                        Total staff accounts
                    </p>
                </div>

                <div className="beauty-card p-5">
                    <p className="text-sm font-medium text-stone-500">
                        Active Staff
                    </p>
                    <p className="mt-3 text-3xl font-semibold text-stone-800">
                        {activeCount}
                    </p>
                    <p className="mt-1 text-xs text-stone-400">
                        Currently active accounts
                    </p>
                </div>

                <div className="beauty-card p-5">
                    <p className="text-sm font-medium text-stone-500">
                        Inactive Staff
                    </p>
                    <p className="mt-3 text-3xl font-semibold text-stone-800">
                        {inactiveCount}
                    </p>
                    <p className="mt-1 text-xs text-stone-400">
                        Inactive or deactivated accounts
                    </p>
                </div>
            </div>

            <section className="beauty-card overflow-hidden">
                <div className="flex flex-col justify-between gap-4 border-b border-stone-100 p-5 sm:flex-row sm:items-center sm:p-6">
                    <div>
                        <p className="beauty-eyebrow">Employee Records</p>
                        <h2 className="mt-1 text-xl font-semibold text-stone-800">
                            Staff Directory
                        </h2>
                        <p className="mt-1 text-sm text-stone-400">
                            Review registered employees and their account details.
                        </p>
                    </div>

                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search staff..."
                        className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-rose-300 focus:ring-2 focus:ring-rose-100 sm:w-64"
                    />
                </div>

                {loading ? (
                    <p className="p-8 text-center text-sm text-stone-500">
                        Loading staff records...
                    </p>
                ) : filteredStaff.length === 0 ? (
                    <div className="p-10 text-center">
                        <p className="font-medium text-stone-700">
                            No staff accounts found.
                        </p>
                        <p className="mt-1 text-sm text-stone-400">
                            Try another search term or check your staff records.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[850px] text-left text-sm">
                            <thead className="bg-rose-50/70 text-xs uppercase tracking-wide text-stone-500">
                                <tr>
                                    <th className="px-5 py-4">Employee</th>
                                    <th className="px-5 py-4">Employee Code</th>
                                    <th className="px-5 py-4">Job Title</th>
                                    <th className="px-5 py-4">Employment</th>
                                    <th className="px-5 py-4">Permissions</th>
                                    <th className="px-5 py-4">Action</th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-stone-100">
                                {filteredStaff.map((record) => (
                                    <tr
                                        key={record.account.id}
                                        className="transition hover:bg-rose-50/30"
                                    >
                                        <td className="px-5 py-4">
                                            <p className="font-semibold text-stone-800">
                                                {record.profile?.full_name ??
                                                    'Profile unavailable'}
                                            </p>
                                            <p className="mt-1 text-xs text-stone-400">
                                                {record.profile?.phone ??
                                                    'No phone number'}
                                            </p>
                                        </td>

                                        <td className="px-5 py-4 font-medium text-stone-600">
                                            {record.account.employee_code}
                                        </td>

                                        <td className="px-5 py-4 text-stone-600">
                                            {record.account.job_title}
                                        </td>

                                        <td className="px-5 py-4">
                                            <span
                                                className={`inline-flex rounded-full px-3 py-1 text-xs font-medium capitalize ${isStaffActive(record)
                                                        ? 'border border-green-200 bg-green-50 text-green-700'
                                                        : 'border border-stone-200 bg-stone-50 text-stone-600'
                                                    }`}
                                            >
                                                {getEmploymentStatus(
                                                    record.account.employment_status,
                                                )}
                                            </span>
                                        </td>

                                        <td className="px-5 py-4 text-stone-600">
                                            <span className="inline-flex rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                                                {record.permissions.length} assigned
                                            </span>
                                        </td>

                                        <td className="px-5 py-4">
                                            <button
                                                type="button"
                                                onClick={() => setSelectedStaff(record)}
                                                className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                                            >
                                                View Details
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                <div className="border-t border-stone-100 px-5 py-3 text-xs text-stone-400">
                    Showing {filteredStaff.length} of {staff.length} staff accounts
                </div>
            </section>

            {selectedStaff && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4 backdrop-blur-sm"
                    onClick={() => setSelectedStaff(null)}
                >
                    <div
                        className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-rose-100 bg-white p-6 shadow-beauty sm:p-7"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-4 border-b border-stone-100 pb-5">
                            <div>
                                <p className="beauty-eyebrow">Employee Information</p>
                                <h2 className="mt-1 text-2xl font-semibold text-stone-800">
                                    Staff Details
                                </h2>
                                <p className="mt-1 text-sm text-stone-400">
                                    Complete staff account information.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setSelectedStaff(null)}
                                className="rounded-xl border border-stone-200 px-3 py-2 text-sm font-medium text-stone-600 transition hover:bg-stone-50"
                            >
                                Close
                            </button>
                        </div>

                        <div className="mt-5 space-y-5">
                            <div className="rounded-2xl bg-rose-50/70 p-4">
                                <p className="text-xs font-medium uppercase tracking-wide text-rose-500">
                                    Employee
                                </p>
                                <p className="mt-1 text-lg font-semibold text-stone-800">
                                    {selectedStaff.profile?.full_name ??
                                        'Profile unavailable'}
                                </p>
                                <p className="mt-1 text-sm text-stone-500">
                                    {selectedStaff.account.job_title}
                                </p>
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                    <p className="text-xs font-medium text-stone-400">
                                        Employee Code
                                    </p>
                                    <p className="mt-1 font-medium text-stone-800">
                                        {selectedStaff.account.employee_code}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs font-medium text-stone-400">
                                        Job Title
                                    </p>
                                    <p className="mt-1 font-medium text-stone-800">
                                        {selectedStaff.account.job_title}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs font-medium text-stone-400">
                                        Phone Number
                                    </p>
                                    <p className="mt-1 font-medium text-stone-800">
                                        {selectedStaff.profile?.phone ??
                                            'Not provided'}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs font-medium text-stone-400">
                                        Employment Status
                                    </p>
                                    <p className="mt-1 font-medium capitalize text-stone-800">
                                        {getEmploymentStatus(
                                            selectedStaff.account.employment_status,
                                        )}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs font-medium text-stone-400">
                                        Profile Status
                                    </p>
                                    <p className="mt-1 font-medium text-stone-800">
                                        {selectedStaff.profile?.is_active
                                            ? 'Active'
                                            : 'Inactive'}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs font-medium text-stone-400">
                                        Date Hired
                                    </p>
                                    <p className="mt-1 font-medium text-stone-800">
                                        {formatDate(
                                            selectedStaff.account.hired_at,
                                        )}
                                    </p>
                                </div>

                                <div className="sm:col-span-2">
                                    <p className="text-xs font-medium text-stone-400">
                                        Deactivation Date
                                    </p>
                                    <p className="mt-1 font-medium text-stone-800">
                                        {formatDate(
                                            selectedStaff.account.deactivated_at,
                                        )}
                                    </p>
                                </div>
                            </div>

                            <div className="border-t border-stone-100 pt-5">
                                <div className="flex items-center justify-between gap-3">
                                    <h3 className="font-semibold text-stone-800">
                                        Assigned Permissions
                                    </h3>
                                    <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                                        {selectedStaff.permissions.length} total
                                    </span>
                                </div>

                                {selectedStaff.permissions.length === 0 ? (
                                    <p className="mt-3 rounded-xl bg-stone-50 p-4 text-sm text-stone-500">
                                        No permissions assigned to this staff account.
                                    </p>
                                ) : (
                                    <div className="mt-3 space-y-3">
                                        {selectedStaff.permissions.map((permission) => (
                                            <div
                                                key={permission.id}
                                                className="rounded-xl border border-rose-100 bg-rose-50/40 p-4"
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <p className="font-semibold text-stone-800">
                                                        {permission.code}
                                                    </p>
                                                    <span className="rounded-full bg-white px-3 py-1 text-xs capitalize text-rose-600">
                                                        {permission.module}
                                                    </span>
                                                </div>

                                                <p className="mt-1 text-xs leading-relaxed text-stone-500">
                                                    {permission.description}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="mt-6 border-t border-stone-100 pt-5">
                            <button
                                type="button"
                                onClick={() => setSelectedStaff(null)}
                                className="beauty-button w-full"
                            >
                                Close Details
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
