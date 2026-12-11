
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'

export function RegisterPage() {
    const { signUp } = useAuth()

    const [fullName, setFullName] = useState('')
    const [phone, setPhone] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const [loading, setLoading] = useState(false)

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError('')
        setMessage('')

        if (password.length < 8) {
            setError('Your password must contain at least 8 characters.')
            return
        }

        if (password !== confirmPassword) {
            setError('Your passwords do not match.')
            return
        }

        setLoading(true)

        try {
            await signUp(fullName.trim(), phone.trim(), email.trim(), password)
            setMessage(
                'Registration successful! Please check your email if verification is required before signing in.',
            )
            setFullName('')
            setPhone('')
            setEmail('')
            setPassword('')
            setConfirmPassword('')
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to create your account. Please try again.',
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
                    <h2 className="mt-6 text-2xl font-medium text-[#513d38]">
                        Create Account
                    </h2>
                    <p className="mt-2 text-sm text-[#8b7770]">
                        Join GLOWELLE and discover your beauty.
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label htmlFor="fullName" className="mb-2 block text-sm font-medium text-[#513d38]">
                            Full Name
                        </label>
                        <input
                            id="fullName"
                            type="text"
                            value={fullName}
                            onChange={(event) => setFullName(event.target.value)}
                            placeholder="Enter your full name"
                            autoComplete="name"
                            required
                            className="w-full rounded-lg border border-[#e7d5cf] px-4 py-3 text-sm outline-none focus:border-[#b77e7e] focus:ring-2 focus:ring-[#f4e2df]"
                        />
                    </div>

                    <div>
                        <label htmlFor="phone" className="mb-2 block text-sm font-medium text-[#513d38]">
                            Phone Number
                        </label>
                        <input
                            id="phone"
                            type="tel"
                            value={phone}
                            onChange={(event) => setPhone(event.target.value)}
                            placeholder="Enter your phone number"
                            autoComplete="tel"
                            className="w-full rounded-lg border border-[#e7d5cf] px-4 py-3 text-sm outline-none focus:border-[#b77e7e] focus:ring-2 focus:ring-[#f4e2df]"
                        />
                    </div>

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
                            className="w-full rounded-lg border border-[#e7d5cf] px-4 py-3 text-sm outline-none focus:border-[#b77e7e] focus:ring-2 focus:ring-[#f4e2df]"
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
                            placeholder="At least 8 characters"
                            autoComplete="new-password"
                            minLength={8}
                            required
                            className="w-full rounded-lg border border-[#e7d5cf] px-4 py-3 text-sm outline-none focus:border-[#b77e7e] focus:ring-2 focus:ring-[#f4e2df]"
                        />
                    </div>

                    <div>
                        <label htmlFor="confirmPassword" className="mb-2 block text-sm font-medium text-[#513d38]">
                            Confirm Password
                        </label>
                        <input
                            id="confirmPassword"
                            type="password"
                            value={confirmPassword}
                            onChange={(event) => setConfirmPassword(event.target.value)}
                            placeholder="Re-enter your password"
                            autoComplete="new-password"
                            required
                            className="w-full rounded-lg border border-[#e7d5cf] px-4 py-3 text-sm outline-none focus:border-[#b77e7e] focus:ring-2 focus:ring-[#f4e2df]"
                        />
                    </div>

                    {error && (
                        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                            {error}
                        </p>
                    )}

                    {message && (
                        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
                            {message}
                        </p>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full rounded-lg bg-[#a97878] px-4 py-3 font-medium text-white transition hover:bg-[#916565] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {loading ? 'Creating Account...' : 'Create Account'}
                    </button>
                </form>

                <p className="mt-6 text-center text-sm text-[#806d66]">
                    Already have an account?{' '}
                    <Link to="/login" className="font-semibold text-[#a97878] hover:underline">
                        Sign In
                    </Link>
                </p>

                <p className="mt-8 text-center text-xs text-[#a18d85]">
                    Your Glow, Your Beauty, Your Confidence.
                </p>
            </div>
        </main>
    )
}
