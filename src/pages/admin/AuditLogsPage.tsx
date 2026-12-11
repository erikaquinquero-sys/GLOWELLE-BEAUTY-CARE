
import { useCallback, useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase'

type AuditLog = {
    id: string
    actor_id: string | null
    actor_role: string | null
    action: string
    entity_type: string
    entity_id: string | null
    old_values: Record<string, unknown> | null
    new_values: Record<string, unknown> | null
    metadata: Record<string, unknown>
    created_at: string
}

function formatDate(value: string) {
    return new Date(value).toLocaleString('en-PH', {
        dateStyle: 'medium',
        timeStyle: 'short',
    })
}

function formatLabel(value: string) {
    return value.replaceAll('_', ' ')
}

function formatJson(value: unknown) {
    return JSON.stringify(value, null, 2) ?? 'No data available.'
}

export function AuditLogsPage() {
    const [logs, setLogs] = useState<AuditLog[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [search, setSearch] = useState('')
    const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null)

    const loadLogs = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const { data, error: queryError } = await supabase
                .from('audit_logs')
                .select(`
                    id,
                    actor_id,
                    actor_role,
                    action,
                    entity_type,
                    entity_id,
                    old_values,
                    new_values,
                    metadata,
                    created_at
                `)
                .order('created_at', { ascending: false })
                .limit(500)

            if (queryError) throw queryError

            setLogs((data ?? []) as AuditLog[])
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load audit logs.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadLogs()
    }, [loadLogs])

    const term = search.trim().toLowerCase()

    const filteredLogs = logs.filter((log) => {
        return (
            log.action.toLowerCase().includes(term) ||
            log.entity_type.toLowerCase().includes(term) ||
            (log.actor_role ?? '').toLowerCase().includes(term) ||
            (log.actor_id ?? '').toLowerCase().includes(term) ||
            (log.entity_id ?? '').toLowerCase().includes(term)
        )
    })

    return (
        <div className="beauty-page space-y-8">
            <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                    <p className="beauty-eyebrow">
                        Administration
                    </p>

                    <h1 className="beauty-heading mt-2 text-3xl sm:text-4xl">
                        Audit Logs
                    </h1>

                    <p className="mt-2 text-sm text-stone-500">
                        Review recorded activities and changes within your GLOWELLE system.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => void loadLogs()}
                    disabled={loading}
                    className="beauty-button-outline inline-flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <span>↻</span>
                    {loading ? 'Refreshing...' : 'Refresh Logs'}
                </button>
            </header>

            {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    <p className="font-semibold">Unable to load activity records</p>
                    <p className="mt-1">{error}</p>
                </div>
            )}

            <section className="grid gap-4 sm:grid-cols-2">
                <div className="beauty-card">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-stone-500">
                                Loaded Activity Records
                            </p>
                            <p className="mt-2 text-3xl font-semibold text-[#49332d]">
                                {logs.length}
                            </p>
                        </div>

                        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f9e9e5] text-2xl text-[#ad796e]">
                            ◷
                        </span>
                    </div>
                    <p className="mt-3 text-xs text-stone-400">
                        Latest available system records
                    </p>
                </div>

                <div className="beauty-card">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-stone-500">
                                Matching Records
                            </p>
                            <p className="mt-2 text-3xl font-semibold text-[#49332d]">
                                {filteredLogs.length}
                            </p>
                        </div>

                        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f5e9dd] text-2xl text-[#ad796e]">
                            ⌕
                        </span>
                    </div>
                    <p className="mt-3 text-xs text-stone-400">
                        Records matching your search
                    </p>
                </div>
            </section>

            <section className="beauty-card">
                <div className="mb-4">
                    <p className="beauty-eyebrow">
                        Activity search
                    </p>
                    <h2 className="mt-1 text-lg font-semibold text-[#49332d]">
                        Find System Records
                    </h2>
                </div>

                <label
                    htmlFor="audit-search"
                    className="mb-2 block text-sm font-medium text-stone-600"
                >
                    Search Activity
                </label>

                <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg text-[#b18479]">
                        ⌕
                    </span>

                    <input
                        id="audit-search"
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search action, module, user ID, or record ID..."
                        className="w-full rounded-xl border border-[#ead8d1] bg-[#fffdfc] py-3 pl-11 pr-4 text-sm text-stone-700 outline-none transition placeholder:text-stone-400 focus:border-[#c58f83] focus:ring-2 focus:ring-[#f5e3df]"
                    />
                </div>
            </section>

            <section className="overflow-hidden rounded-[22px] border border-[#ead8d1] bg-white shadow-beauty">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f1e5e0] p-5 sm:p-6">
                    <div>
                        <p className="beauty-eyebrow">
                            System monitoring
                        </p>

                        <h2 className="mt-1 text-xl font-semibold text-[#49332d]">
                            Activity History
                        </h2>

                        <p className="mt-1 text-xs text-stone-400">
                            Showing the latest 500 available records.
                        </p>
                    </div>

                    <span className="rounded-full border border-[#ead8d1] bg-[#fff8f6] px-3 py-2 text-xs font-semibold text-[#a66b60]">
                        {filteredLogs.length} Records
                    </span>
                </div>

                {loading ? (
                    <div className="p-10 text-center">
                        <p className="text-sm text-stone-500">
                            Loading audit logs...
                        </p>
                    </div>
                ) : filteredLogs.length === 0 ? (
                    <div className="p-10 text-center">
                        <span className="text-4xl text-[#d9aaa1]">◷</span>
                        <p className="mt-3 font-medium text-[#49332d]">
                            No activity records found
                        </p>
                        <p className="mt-1 text-sm text-stone-400">
                            Try another search term or refresh the records.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[850px] text-left text-sm">
                            <thead className="bg-[#fcf5f2] text-xs uppercase tracking-wide text-[#98766c]">
                                <tr>
                                    <th className="px-5 py-4">Date and Time</th>
                                    <th className="px-5 py-4">Action</th>
                                    <th className="px-5 py-4">Module</th>
                                    <th className="px-5 py-4">User Role</th>
                                    <th className="px-5 py-4">Record ID</th>
                                    <th className="px-5 py-4">Details</th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-[#f3e9e5]">
                                {filteredLogs.map((log) => (
                                    <tr
                                        key={log.id}
                                        className="transition hover:bg-[#fffaf8]"
                                    >
                                        <td className="whitespace-nowrap px-5 py-4 text-stone-600">
                                            {formatDate(log.created_at)}
                                        </td>

                                        <td className="px-5 py-4">
                                            <span className="inline-flex rounded-full border border-[#efdcd6] bg-[#fff5f2] px-3 py-1 text-xs font-semibold text-[#a66b60]">
                                                {formatLabel(log.action)}
                                            </span>
                                        </td>

                                        <td className="px-5 py-4 capitalize text-stone-600">
                                            {formatLabel(log.entity_type)}
                                        </td>

                                        <td className="px-5 py-4 capitalize text-stone-600">
                                            {log.actor_role
                                                ? formatLabel(log.actor_role)
                                                : 'System'}
                                        </td>

                                        <td className="max-w-[180px] truncate px-5 py-4 text-xs text-stone-500">
                                            {log.entity_id ?? '—'}
                                        </td>

                                        <td className="px-5 py-4">
                                            <button
                                                type="button"
                                                onClick={() => setSelectedLog(log)}
                                                className="font-semibold text-[#a66b60] transition hover:text-[#805047] hover:underline"
                                            >
                                                View Details →
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {selectedLog && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-[#38231f]/50 p-4 backdrop-blur-sm"
                    onClick={() => setSelectedLog(null)}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="audit-details-title"
                        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-[24px] border border-[#ead8d1] bg-white p-5 shadow-2xl sm:p-7"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="flex items-center justify-between gap-4 border-b border-[#f1e5e0] pb-5">
                            <div>
                                <p className="beauty-eyebrow">
                                    System monitoring
                                </p>

                                <h2
                                    id="audit-details-title"
                                    className="mt-1 text-xl font-semibold text-[#49332d]"
                                >
                                    Activity Details
                                </h2>
                            </div>

                            <button
                                type="button"
                                onClick={() => setSelectedLog(null)}
                                className="rounded-xl border border-[#ead8d1] px-4 py-2 text-sm font-medium text-stone-600 transition hover:bg-[#fff5f2]"
                            >
                                Close
                            </button>
                        </div>

                        <div className="mt-5 grid gap-5 sm:grid-cols-2">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                                    Action
                                </p>
                                <p className="mt-1 font-semibold text-[#49332d]">
                                    {formatLabel(selectedLog.action)}
                                </p>
                            </div>

                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                                    Module
                                </p>
                                <p className="mt-1 capitalize text-stone-700">
                                    {formatLabel(selectedLog.entity_type)}
                                </p>
                            </div>

                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                                    Date and Time
                                </p>
                                <p className="mt-1 text-stone-700">
                                    {formatDate(selectedLog.created_at)}
                                </p>
                            </div>

                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                                    User Role
                                </p>
                                <p className="mt-1 capitalize text-stone-700">
                                    {selectedLog.actor_role
                                        ? formatLabel(selectedLog.actor_role)
                                        : 'System'}
                                </p>
                            </div>

                            <div className="sm:col-span-2">
                                <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                                    User ID
                                </p>
                                <p className="mt-1 break-all text-sm text-stone-700">
                                    {selectedLog.actor_id ?? 'System'}
                                </p>
                            </div>

                            <div className="sm:col-span-2">
                                <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                                    Record ID
                                </p>
                                <p className="mt-1 break-all text-sm text-stone-700">
                                    {selectedLog.entity_id ?? 'Not specified'}
                                </p>
                            </div>
                        </div>

                        <div className="mt-7 space-y-5">
                            <div>
                                <h3 className="mb-2 text-sm font-semibold text-[#49332d]">
                                    Previous Values
                                </h3>
                                <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[#ead8d1] bg-[#fffaf8] p-4 text-xs leading-6 text-stone-700">
                                    {formatJson(selectedLog.old_values)}
                                </pre>
                            </div>

                            <div>
                                <h3 className="mb-2 text-sm font-semibold text-[#49332d]">
                                    New Values
                                </h3>
                                <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[#ead8d1] bg-[#fffaf8] p-4 text-xs leading-6 text-stone-700">
                                    {formatJson(selectedLog.new_values)}
                                </pre>
                            </div>

                            <div>
                                <h3 className="mb-2 text-sm font-semibold text-[#49332d]">
                                    Additional Metadata
                                </h3>
                                <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[#ead8d1] bg-[#fffaf8] p-4 text-xs leading-6 text-stone-700">
                                    {formatJson(selectedLog.metadata)}
                                </pre>
                            </div>
                        </div>

                        <div className="mt-6 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setSelectedLog(null)}
                                className="beauty-button"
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
