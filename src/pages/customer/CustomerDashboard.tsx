
import { Link, useNavigate } from 'react-router-dom'
import {
    ArrowRight,
    ClipboardList,
    Heart,
    LogOut,
    MapPin,
    Package,
    ShoppingBag,
    ShoppingCart,
    Sparkles,
    UserRound,
} from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { Container } from '../../components/ui/Container'
import { BRAND } from '../../config/brand'

const customerSections = [
    {
        title: 'Shop Products',
        description: 'Discover beauty essentials and find your new favorites.',
        path: '/customer/shop',
        icon: ShoppingBag,
        label: 'Explore the Collection',
    },
    {
        title: 'My Orders & Track Order',
        description: 'View your purchases and follow your order progress.',
        path: '/customer/orders',
        icon: ClipboardList,
        label: 'Track Your Orders',
    },
    {
        title: 'My Profile',
        description: 'Manage your personal and account information.',
        path: '/customer/profile',
        icon: UserRound,
        label: 'Manage Profile',
    },
    {
        title: 'My Addresses',
        description: 'Save and manage your delivery and billing addresses.',
        path: '/customer/addresses',
        icon: MapPin,
        label: 'Manage Addresses',
    },
    {
        title: 'Shopping Cart',
        description: 'Review your selected beauty products before checkout.',
        path: '/customer/cart',
        icon: ShoppingCart,
        label: 'View Shopping Cart',
    },
]

export function CustomerDashboard() {
    const { profile, signOut } = useAuth()
    const navigate = useNavigate()

    async function handleSignOut() {
        try {
            await signOut()
            navigate('/customer/login', { replace: true })
        } catch (error) {
            console.error('Sign out failed:', error)
        }
    }

    return (
        <main className="min-h-screen bg-ivory">
            <header className="sticky top-0 z-40 border-b border-rose-gold/15 bg-white/95 backdrop-blur">
                <Container className="flex items-center justify-between gap-4 py-4">
                    <Link to="/customer" className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-rose-gold/30 bg-blush-soft">
                            <Sparkles className="h-5 w-5 text-rose-gold-deep" />
                        </div>

                        <div>
                            <p className="font-display text-2xl font-semibold tracking-wide text-dark-brown">
                                GLOWELLE
                            </p>
                            <p className="text-[9px] font-semibold tracking-[0.25em] text-rose-gold-deep">
                                BEAUTY & CARE
                            </p>
                        </div>
                    </Link>

                    <button
                        type="button"
                        onClick={handleSignOut}
                        className="inline-flex items-center gap-2 rounded-full border border-rose-gold/30 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-rose-gold-deep transition hover:bg-blush-soft"
                    >
                        <LogOut className="h-4 w-4" />
                        <span>Sign Out</span>
                    </button>
                </Container>
            </header>

            <section className="relative overflow-hidden border-b border-rose-gold/15 bg-gradient-to-br from-blush-soft via-ivory to-cream">
                <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full border border-rose-gold/15" />
                <div className="pointer-events-none absolute -right-5 -top-9 h-52 w-52 rounded-full border border-rose-gold/15" />
                <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-white/30 blur-3xl" />

                <Container className="relative py-14 sm:py-20">
                    <div className="max-w-3xl">
                        <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.24em] text-rose-gold-deep">
                            <Sparkles className="h-4 w-4" />
                            Customer Account
                        </p>

                        <h1 className="mt-5 font-display text-4xl font-semibold leading-tight text-dark-brown sm:text-6xl">
                            Welcome,
                            <span className="block italic text-rose-gold-deep">
                                {profile?.full_name || 'GLOWELLE Customer'}!
                            </span>
                        </h1>

                        <p className="mt-5 max-w-xl text-sm leading-7 text-warm-brown sm:text-base">
                            Your beauty journey starts here. Explore your favorite products,
                            manage your orders, and enjoy a shopping experience made to
                            celebrate you.
                        </p>

                        <div className="mt-8 flex flex-wrap gap-3">
                            <Link
                                to="/customer/shop"
                                className="inline-flex items-center gap-2 rounded-full bg-rose-gold px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.13em] text-white shadow-md transition hover:bg-rose-gold-deep"
                            >
                                <ShoppingBag className="h-4 w-4" />
                                Shop Now
                                <ArrowRight className="h-4 w-4" />
                            </Link>

                            <Link
                                to="/customer/orders"
                                className="inline-flex items-center gap-2 rounded-full border border-rose-gold/35 bg-white/70 px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.13em] text-rose-gold-deep transition hover:bg-white"
                            >
                                <Package className="h-4 w-4" />
                                Track My Order
                            </Link>
                        </div>
                    </div>

                    <div className="mt-12 flex items-center gap-3 border-t border-rose-gold/15 pt-6">
                        <Heart className="h-5 w-5 text-rose-gold" />
                        <p className="font-display text-lg italic text-warm-brown">
                            {BRAND.tagline}
                        </p>
                    </div>
                </Container>
            </section>

            <Container className="py-12 sm:py-16">
                <div className="mb-8">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-gold-deep">
                        Your GLOWELLE Space
                    </p>

                    <h2 className="mt-2 font-display text-3xl font-semibold text-dark-brown sm:text-4xl">
                        Explore Your Account
                    </h2>

                    <p className="mt-3 max-w-xl text-sm leading-6 text-warm-brown">
                        Everything you need for your shopping experience, all in one place.
                    </p>
                </div>

                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {customerSections.map((section, index) => {
                        const Icon = section.icon
                        const isOrders = section.path === '/customer/orders'

                        return (
                            <Link
                                key={section.path}
                                to={section.path}
                                className={`group relative overflow-hidden rounded-[1.5rem] border bg-white p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-beauty sm:p-7 ${isOrders
                                        ? 'border-rose-gold/40 ring-1 ring-rose-gold/15'
                                        : 'border-rose-gold/15 hover:border-rose-gold/40'
                                    }`}
                            >
                                <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-blush-soft/60 transition-transform duration-300 group-hover:scale-125" />

                                <div className="relative">
                                    <div className="flex items-center justify-between">
                                        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-rose-gold/20 bg-blush-soft">
                                            <Icon className="h-5 w-5 text-rose-gold-deep" />
                                        </div>

                                        <span className="font-display text-2xl italic text-rose-gold/50">
                                            0{index + 1}
                                        </span>
                                    </div>

                                    <h3 className="mt-7 font-display text-2xl font-semibold text-dark-brown">
                                        {section.title}
                                    </h3>

                                    <p className="mt-2 min-h-12 text-sm leading-6 text-warm-brown">
                                        {section.description}
                                    </p>

                                    <div className="mt-6 flex items-center justify-between border-t border-rose-gold/10 pt-5">
                                        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-rose-gold-deep">
                                            {section.label}
                                        </span>

                                        <ArrowRight className="h-4 w-4 text-rose-gold transition-transform group-hover:translate-x-1" />
                                    </div>
                                </div>
                            </Link>
                        )
                    })}
                </div>

                <div className="mt-12 overflow-hidden rounded-[1.75rem] border border-rose-gold/15 bg-gradient-to-r from-blush-soft via-ivory to-cream px-7 py-9 text-center sm:px-12 sm:py-12">
                    <Sparkles className="mx-auto h-7 w-7 text-rose-gold" />

                    <h2 className="mt-4 font-display text-3xl font-semibold text-dark-brown">
                        Feel Beautiful. Be Confident.
                    </h2>

                    <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-warm-brown">
                        Discover beauty and care essentials that make every day feel a
                        little more special.
                    </p>

                    <Link
                        to="/customer/shop"
                        className="mt-6 inline-flex items-center gap-2 rounded-full bg-rose-gold px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.13em] text-white transition hover:bg-rose-gold-deep"
                    >
                        Discover Products
                        <ArrowRight className="h-4 w-4" />
                    </Link>
                </div>

                <p className="mt-10 text-center text-[10px] font-medium uppercase tracking-[0.2em] text-warm-brown/70">
                    © {new Date().getFullYear()} {BRAND.name}. All rights reserved.
                </p>
            </Container>
        </main>
    )
}
