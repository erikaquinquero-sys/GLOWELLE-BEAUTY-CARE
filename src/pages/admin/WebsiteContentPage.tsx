
import { useCallback, useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase'

type ContentRecord = Record<string, unknown>

function displayValue(value: unknown) {
    if (value === null || value === undefined) return '—'

    if (typeof value === 'object') {
        return JSON.stringify(value)
    }

    return String(value)
}

export function WebsiteContentPage() {
    const [records, setRecords] = useState<ContentRecord[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [search, setSearch] = useState('')
    const [selectedRecord, setSelectedRecord] =
        useState<ContentRecord | null>(null)

    const loadContent = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const { data, error: queryError } = await supabase
                .from('website_contents')
                .select('*')
                .limit(500)

            if (queryError) throw queryError

            setRecords((data ?? []) as ContentRecord[])
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load website content.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadContent()
    }, [loadContent])

    const filteredRecords = records.filter((record) =>
        Object.values(record)
            .map((value) => displayValue(value))
            .join(' ')
            .toLowerCase()
            .includes(search.toLowerCase()),
    )

    const columns = Array.from(
        new Set(records.flatMap((record) => Object.keys(record))),
    )

    return (
        <div className="beauty-page space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <p className="beauty-eyebrow">Administration</p>
                    <h1 className="beauty-heading mt-1 text-3xl">
                        Website Content
                    </h1>
                    <p className="mt-2 text-sm text-stone-500">
                        View and review the content records stored for the GLOWELLE website.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => void loadContent()}
                    disabled={loading}
                    className="beauty-button-outline disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {loading ? 'Refreshing...' : 'Refresh Content'}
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
                        Total Content Records
                    </p>
                    <p className="mt-3 text-3xl font-semibold text-stone-800">
                        {records.length}
                    </p>
                    <p className="mt-1 text-xs text-stone-400">
                        Retrieved website records
                    </p>
                </div>

                <div className="beauty-card p-5">
                    <p className="text-sm font-medium text-stone-500">
                        Matching Records
                    </p>
                    <p className="mt-3 text-3xl font-semibold text-stone-800">
                        {filteredRecords.length}
                    </p>
                    <p className="mt-1 text-xs text-stone-400">
                        Based on current search
                    </p>
                </div>

                <div className="beauty-card p-5">
                    <p className="text-sm font-medium text-stone-500">
                        Content Fields
                    </p>
                    <p className="mt-3 text-3xl font-semibold text-stone-800">
                        {columns.length}
                    </p>
                    <p className="mt-1 text-xs text-stone-400">
                        Available database columns
                    </p>
                </div>
            </div>

            <section className="beauty-card overflow-hidden">
                <div className="flex flex-col justify-between gap-4 border-b border-stone-100 p-5 sm:flex-row sm:items-center sm:p-6">
                    <div>
                        <p className="beauty-eyebrow">Website Management</p>
                        <h2 className="mt-1 text-xl font-semibold text-stone-800">
                            Saved Website Content
                        </h2>
                        <p className="mt-1 text-sm text-stone-400">
                            Latest available records from the website_contents table.
                        </p>
                    </div>

                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search content..."
                        className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-rose-300 focus:ring-2 focus:ring-rose-100 sm:w-64"
                    />
                </div>

                {loading ? (
                    <p className="p-8 text-center text-sm text-stone-500">
                        Loading website content...
                    </p>
                ) : filteredRecords.length === 0 ? (
                    <div className="p-10 text-center">
                        <p className="font-medium text-stone-700">
                            No website content records found.
                        </p>
                        <p className="mt-1 text-sm text-stone-400">
                            Try another search term or check your website content records.
                        </p>
                    </div>
                ) : columns.length === 0 ? (
                    <p className="p-8 text-center text-sm text-stone-500">
                        No content columns are available.
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[750px] text-left text-sm">
                            <thead className="bg-rose-50/70 text-xs uppercase tracking-wide text-stone-500">
                                <tr>
                                    {columns.map((column) => (
                                        <th
                                            key={column}
                                            className="whitespace-nowrap px-5 py-4"
                                        >
                                            {column.replaceAll('_', ' ')}
                                        </th>
                                    ))}
                                    <th className="px-5 py-4">Action</th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-stone-100">
                                {filteredRecords.map((record, index) => (
                                    <tr
                                        key={String(record.id ?? index)}
                                        className="transition hover:bg-rose-50/30"
                                    >
                                        {columns.map((column) => (
                                            <td
                                                key={column}
                                                className="max-w-[240px] truncate px-5 py-4 text-stone-600"
                                                title={displayValue(record[column])}
                                            >
                                                {displayValue(record[column])}
                                            </td>
                                        ))}

                                        <td className="px-5 py-4">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setSelectedRecord(record)
                                                }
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
                    Showing {filteredRecords.length} of {records.length} records
                    {records.length === 500 ? ' (maximum 500 retrieved)' : ''}
                </div>
            </section>

            {selectedRecord && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4 backdrop-blur-sm"
                    onClick={() => setSelectedRecord(null)}
                >
                    <div
                        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-rose-100 bg-white p-6 shadow-beauty sm:p-7"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-4 border-b border-stone-100 pb-5">
                            <div>
                                <p className="beauty-eyebrow">
                                    Website Management
                                </p>
                                <h2 className="mt-1 text-2xl font-semibold text-stone-800">
                                    Content Record Details
                                </h2>
                                <p className="mt-1 text-sm text-stone-400">
                                    Complete database record information.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setSelectedRecord(null)}
                                className="rounded-xl border border-stone-200 px-3 py-2 text-sm font-medium text-stone-600 transition hover:bg-stone-50"
                            >
                                Close
                            </button>
                        </div>

                        <div className="mt-5">
                            <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-2xl border border-rose-100 bg-rose-50/40 p-5 font-mono text-xs leading-relaxed text-stone-700">
                                {JSON.stringify(selectedRecord, null, 2)}
                            </pre>
                        </div>

                        <button
                            type="button"
                            onClick={() => setSelectedRecord(null)}
                            className="beauty-button mt-5 w-full"
                        >
                            Close Details
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}
