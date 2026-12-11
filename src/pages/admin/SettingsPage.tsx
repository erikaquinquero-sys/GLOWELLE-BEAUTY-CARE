
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { getSupabaseClient } from '../../lib/supabase'

type SiteSetting = {
    key: string
    category: string
    value: unknown
    is_public: boolean
}

export function SettingsPage() {
    const [settings, setSettings] = useState<SiteSetting[]>([])
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [search, setSearch] = useState('')

    const [settingKey, setSettingKey] = useState('')
    const [category, setCategory] = useState('general')
    const [valueText, setValueText] = useState('""')
    const [isPublic, setIsPublic] = useState(false)
    const [editingKey, setEditingKey] = useState<string | null>(null)

    const loadSettings = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const { data, error: queryError } = await supabase
                .from('site_settings')
                .select('key, category, value, is_public')
                .order('category', { ascending: true })
                .order('key', { ascending: true })

            if (queryError) throw queryError

            setSettings((data ?? []) as SiteSetting[])
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to load settings.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadSettings()
    }, [loadSettings])

    function resetForm() {
        setSettingKey('')
        setCategory('general')
        setValueText('""')
        setIsPublic(false)
        setEditingKey(null)
    }

    function editSetting(setting: SiteSetting) {
        setEditingKey(setting.key)
        setSettingKey(setting.key)
        setCategory(setting.category)
        setValueText(JSON.stringify(setting.value, null, 2))
        setIsPublic(setting.is_public)
        setError('')
        setSuccess('')
        window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    async function saveSetting(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError('')
        setSuccess('')

        const cleanKey = settingKey.trim()
        const cleanCategory = category.trim()

        if (!cleanKey || !cleanCategory) {
            setError('Please enter a setting key and category.')
            return
        }

        let parsedValue: unknown

        try {
            parsedValue = JSON.parse(valueText)
        } catch {
            setError('The setting value must contain valid JSON.')
            return
        }

        setSaving(true)

        try {
            const supabase = getSupabaseClient()

            const payload = {
                key: cleanKey,
                category: cleanCategory,
                value: parsedValue,
                is_public: isPublic,
            }

            if (editingKey) {
                const { error: updateError } = await supabase
                    .from('site_settings')
                    .update(payload)
                    .eq('key', editingKey)

                if (updateError) throw updateError

                setSuccess('Setting updated successfully.')
            } else {
                const { error: insertError } = await supabase
                    .from('site_settings')
                    .insert(payload)

                if (insertError) throw insertError

                setSuccess('Setting added successfully.')
            }

            resetForm()
            await loadSettings()
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to save setting.',
            )
        } finally {
            setSaving(false)
        }
    }

    const filteredSettings = settings.filter((setting) => {
        const term = search.toLowerCase()

        return (
            setting.key.toLowerCase().includes(term) ||
            setting.category.toLowerCase().includes(term)
        )
    })

    const publicCount = settings.filter((setting) => setting.is_public).length
    const privateCount = settings.length - publicCount

    return (
        <div className="beauty-page space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <p className="beauty-eyebrow">Administration</p>
                    <h1 className="beauty-heading mt-1 text-3xl">
                        System Settings
                    </h1>
                    <p className="mt-2 text-sm text-stone-500">
                        Manage GLOWELLE system configuration and settings.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => void loadSettings()}
                    disabled={loading}
                    className="beauty-button-outline disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {loading ? 'Refreshing...' : 'Refresh Settings'}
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

            {success && (
                <div className="rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
                    <div className="flex items-start justify-between gap-3">
                        <p>{success}</p>
                        <button
                            type="button"
                            onClick={() => setSuccess('')}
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
                        Total Settings
                    </p>
                    <p className="mt-3 text-3xl font-semibold text-stone-800">
                        {settings.length}
                    </p>
                </div>

                <div className="beauty-card p-5">
                    <p className="text-sm font-medium text-stone-500">
                        Public Settings
                    </p>
                    <p className="mt-3 text-3xl font-semibold text-stone-800">
                        {publicCount}
                    </p>
                </div>

                <div className="beauty-card p-5">
                    <p className="text-sm font-medium text-stone-500">
                        Private Settings
                    </p>
                    <p className="mt-3 text-3xl font-semibold text-stone-800">
                        {privateCount}
                    </p>
                </div>
            </div>

            <form
                onSubmit={saveSetting}
                className="beauty-card space-y-5 p-5 sm:p-6"
            >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                        <p className="beauty-eyebrow">Configuration</p>
                        <h2 className="mt-1 text-xl font-semibold text-stone-800">
                            {editingKey ? 'Edit Setting' : 'Add New Setting'}
                        </h2>
                        <p className="mt-1 text-sm text-stone-400">
                            Create or update a system configuration value.
                        </p>
                    </div>

                    {editingKey && (
                        <button
                            type="button"
                            onClick={resetForm}
                            className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-600 transition hover:bg-stone-50"
                        >
                            Cancel Editing
                        </button>
                    )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                        <label
                            htmlFor="setting-key"
                            className="mb-2 block text-sm font-medium text-stone-700"
                        >
                            Setting Key
                        </label>

                        <input
                            id="setting-key"
                            value={settingKey}
                            onChange={(event) => setSettingKey(event.target.value)}
                            disabled={Boolean(editingKey)}
                            required
                            placeholder="example: store_name"
                            className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-rose-300 focus:ring-2 focus:ring-rose-100 disabled:bg-stone-100"
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="setting-category"
                            className="mb-2 block text-sm font-medium text-stone-700"
                        >
                            Category
                        </label>

                        <input
                            id="setting-category"
                            value={category}
                            onChange={(event) => setCategory(event.target.value)}
                            required
                            placeholder="general"
                            className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-rose-300 focus:ring-2 focus:ring-rose-100"
                        />
                    </div>
                </div>

                <div>
                    <label
                        htmlFor="setting-value"
                        className="mb-2 block text-sm font-medium text-stone-700"
                    >
                        Setting Value (JSON)
                    </label>

                    <textarea
                        id="setting-value"
                        value={valueText}
                        onChange={(event) => setValueText(event.target.value)}
                        required
                        rows={6}
                        spellCheck={false}
                        placeholder={'"Your setting value"'}
                        className="w-full rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 font-mono text-sm outline-none transition focus:border-rose-300 focus:bg-white focus:ring-2 focus:ring-rose-100"
                    />

                    <p className="mt-2 text-xs leading-relaxed text-stone-400">
                        Enter valid JSON. Text values need quotation marks.
                        Numbers, booleans, arrays, and objects are also supported.
                    </p>
                </div>

                <div className="rounded-xl border border-rose-100 bg-rose-50/50 p-4">
                    <label className="flex cursor-pointer items-start gap-3">
                        <input
                            type="checkbox"
                            checked={isPublic}
                            onChange={(event) => setIsPublic(event.target.checked)}
                            className="mt-1 h-4 w-4 accent-rose-600"
                        />

                        <span>
                            <span className="block text-sm font-semibold text-stone-800">
                                Public Setting
                            </span>
                            <span className="mt-1 block text-xs text-stone-500">
                                Mark this setting as public if it is intended to be accessible to public-facing parts of the system. This does not replace database access policies.
                            </span>
                        </span>
                    </label>
                </div>

                <div className="flex flex-wrap gap-3">
                    <button
                        type="submit"
                        disabled={saving}
                        className="beauty-button disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {saving
                            ? 'Saving...'
                            : editingKey
                                ? 'Update Setting'
                                : 'Add Setting'}
                    </button>

                    {(settingKey || editingKey) && (
                        <button
                            type="button"
                            onClick={resetForm}
                            disabled={saving}
                            className="beauty-button-outline"
                        >
                            Clear Form
                        </button>
                    )}
                </div>
            </form>

            <section className="beauty-card overflow-hidden">
                <div className="flex flex-col justify-between gap-4 border-b border-stone-100 p-5 sm:flex-row sm:items-center sm:p-6">
                    <div>
                        <p className="beauty-eyebrow">System Configuration</p>
                        <h2 className="mt-1 text-xl font-semibold text-stone-800">
                            Saved Settings
                        </h2>
                        <p className="mt-1 text-sm text-stone-400">
                            {settings.length} setting records
                        </p>
                    </div>

                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search settings..."
                        className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-rose-300 focus:ring-2 focus:ring-rose-100 sm:w-64"
                    />
                </div>

                {loading ? (
                    <p className="p-8 text-center text-sm text-stone-500">
                        Loading settings...
                    </p>
                ) : filteredSettings.length === 0 ? (
                    <div className="p-10 text-center">
                        <p className="font-medium text-stone-700">
                            No settings found.
                        </p>
                        <p className="mt-1 text-sm text-stone-400">
                            Try another search or add a new system setting.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[750px] text-left text-sm">
                            <thead className="bg-rose-50/70 text-xs uppercase tracking-wide text-stone-500">
                                <tr>
                                    <th className="px-5 py-4">Setting Key</th>
                                    <th className="px-5 py-4">Category</th>
                                    <th className="px-5 py-4">Value</th>
                                    <th className="px-5 py-4">Visibility</th>
                                    <th className="px-5 py-4">Action</th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-stone-100">
                                {filteredSettings.map((setting) => (
                                    <tr
                                        key={setting.key}
                                        className="transition hover:bg-rose-50/30"
                                    >
                                        <td className="px-5 py-4 font-semibold text-stone-800">
                                            {setting.key}
                                        </td>

                                        <td className="px-5 py-4 capitalize text-stone-600">
                                            {setting.category}
                                        </td>

                                        <td className="max-w-[280px] px-5 py-4">
                                            <p
                                                className="truncate font-mono text-xs text-stone-500"
                                                title={JSON.stringify(setting.value)}
                                            >
                                                {JSON.stringify(setting.value)}
                                            </p>
                                        </td>

                                        <td className="px-5 py-4">
                                            {setting.is_public ? (
                                                <span className="inline-flex rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-medium text-green-700">
                                                    Public
                                                </span>
                                            ) : (
                                                <span className="inline-flex rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-stone-600">
                                                    Private
                                                </span>
                                            )}
                                        </td>

                                        <td className="px-5 py-4">
                                            <button
                                                type="button"
                                                onClick={() => editSetting(setting)}
                                                className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                                            >
                                                Edit Setting
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                <div className="border-t border-stone-100 px-5 py-3 text-xs text-stone-400">
                    Showing {filteredSettings.length} of {settings.length} settings
                </div>
            </section>
        </div>
    )
}
