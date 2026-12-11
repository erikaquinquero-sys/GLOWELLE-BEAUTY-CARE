
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { getSupabaseClient } from '../../lib/supabase'

export function LoginPage() {
    const { signIn } = useAuth()
    const navigate = useNavigate()

    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError('')
        setLoading(true)

        try {
            await signIn(email.trim(), password)

            const supabase = getSupabaseClient()
            const { data: userData, error: userError } =
                await supabase.auth.getUser()

            if (userError || !userData.user) {
                throw new Error('Unable to verify your account.')
            }

            const { data: profile, error: profileError } = await supabase
                .from('profiles')
                .select('role, is_active')
                .eq('id', userData.user.id)
                .maybeSingle()

            if (profileError || !profile) {
                throw new Error('Your account profile could not be loaded.')
            }

            if (!profile.is_active) {
                await supabase.auth.signOut()
                throw new Error('Your account is inactive. Contact the administrator.')
            }

            if (profile.role === 'admin') {
                navigate('/admin', { replace: true })
            } else if (profile.role === 'staff') {
                navigate('/staff', { replace: true })
            } else if (profile.role === 'customer') {
                navigate('/customer', { replace: true })
            } else {
                throw new Error('Your account has an unrecognized role.')
            }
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
                    <h1 className="text-3xl font-semibold tracking-wide text-[#9b6868]">
                        GLOWELLE
                    </h1>
                    <p className="mt-1 text-sm tracking-widest text-[#a98b80]">
                        BEAUTY & CARE
                    </p>
                    <p className="mt-6 text-2xl font-medium text-[#513d38]">
                        Welcome Back
                    </p>
                    <p className="mt-2 text-sm text-[#8b7770]">
                        Sign in to your GLOWELLE account
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                        <label htmlFor="email" className="mb-2 block text-sm font-medium text-[#513d38]">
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
                        <label htmlFor="password" className="mb-2 block text-sm font-medium text-[#513d38]">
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
                        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                            {error}
                        </p>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full rounded-lg bg-[#a97878] px-4 py-3 font-medium text-white hover:bg-[#916565] disabled:opacity-60"
                    >
                        {loading ? 'Signing in...' : 'Sign In'}
                    </button>
                </form>

                <p className="mt-6 text-center text-sm text-[#806d66]">
                    Don't have an account?{' '}
                    <Link to="/register" className="font-semibold text-[#a97878] hover:underline">
                        Create Account
                    </Link>
                </p>

                <p className="mt-8 text-center text-xs text-[#a18d85]">
                    Your Glow, Your Beauty, Your Confidence.
                </p>
            </div>
        </main>
    )
}
