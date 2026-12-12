
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'

const navigationGroups = [
    {
        label: 'OVERVIEW',
        links: [
            { title: 'Dashboard', path: '/admin', symbol: '✧' },
        ],
    },
    {
        label: 'STORE MANAGEMENT',
        links: [
            { title: 'Products', path: '/admin/products', symbol: '♡' },
            { title: 'Orders', path: '/admin/orders', symbol: '✿' },
            { title: 'Customers', path: '/admin/customers', symbol: '♧' },
            { title: 'POS', path: '/admin/pos', symbol: '▣' },
            { title: 'Payments', path: '/admin/payments', symbol: '◇' },
            { title: 'Receipts', path: '/admin/receipts', symbol: '▤' },
        ],
    },
    {
        label: 'INVENTORY & SUPPLIERS',
        links: [
            { title: 'Inventory', path: '/admin/inventory', symbol: '❀' },
            { title: 'Suppliers', path: '/admin/suppliers', symbol: '♙' },
            { title: 'Purchase Orders', path: '/admin/purchase-orders', symbol: '▤' },
            { title: 'Deliveries', path: '/admin/deliveries', symbol: '✧' },
        ],
    },
    {
        label: 'BUSINESS MANAGEMENT',
        links: [
            { title: 'Staff', path: '/admin/staff', symbol: '♧' },
            { title: 'Reports', path: '/admin/reports', symbol: '▥' },
            { title: 'Audit Logs', path: '/admin/audit-logs', symbol: '◷' },
            { title: 'Website Content', path: '/admin/website-content', symbol: '♡' },
            { title: 'Settings', path: '/admin/settings', symbol: '⚙' },
        ],
    },
]

export function AdminLayout() {
    const navigate = useNavigate()
    const { profile, signOut } = useAuth()

    async function handleSignOut() {
        try {
            await signOut()
        } catch (error) {
            console.error('Admin sign out error:', error)
        } finally {
            navigate('/admin/login', { replace: true })
        }
    }

    return (
        <div className="min-h-screen bg-[#fbf5f1] text-[#49332d] lg:flex">
            <aside className="beauty-sidebar flex w-full shrink-0 flex-col lg:sticky lg:top-0 lg:h-screen lg:w-[260px]">
                <div className="border-b border-[#ead7d0] px-6 py-7 text-center">
                    <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-[#d9aaa1] bg-white text-3xl text-[#b77b6f]">
                        ✿
                    </div>

                    <h1 className="font-display text-3xl font-semibold tracking-wide text-[#49332d]">
                        GLOWELLE
                    </h1>

                    <p className="mt-1 text-[9px] font-bold tracking-[0.35em] text-[#ad796e]">
                        BEAUTY & CARE
                    </p>

                    <p className="mt-3 font-display text-sm italic text-[#98766c]">
                        Your Glow, Your Beauty, Your Confidence.
                    </p>
                </div>

                <nav className="scrollbar-beauty flex-1 space-y-6 overflow-y-auto px-4 py-6">
                    {navigationGroups.map((group) => (
                        <div key={group.label}>
                            <p className="mb-3 px-3 text-[10px] font-bold tracking-[0.18em] text-[#b18479]">
                                {group.label}
                            </p>

                            <div className="space-y-1">
                                {group.links.map((link) => (
                                    <NavLink
                                        key={link.path}
                                        to={link.path}
                                        end={link.path === '/admin'}
                                        className={({ isActive }) =>
                                            `group flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${isActive
                                                ? 'bg-gradient-to-r from-[#eac6bf] to-[#f5e2dc] font-semibold text-[#75483f] shadow-sm'
                                                : 'text-[#765c53] hover:bg-white/80 hover:text-[#a66b60]'
                                            }`
                                        }
                                    >
                                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/75 text-lg text-[#b77b6f]">
                                            {link.symbol}
                                        </span>

                                        <span>{link.title}</span>

                                        <span className="ml-auto opacity-0 transition group-hover:opacity-100">
                                            →
                                        </span>
                                    </NavLink>
                                ))}
                            </div>
                        </div>
                    ))}
                </nav>

                <div className="border-t border-[#ead7d0] p-5">
                    <button
                        type="button"
                        onClick={() => void handleSignOut()}
                        className="w-full rounded-xl border border-[#d9aaa1] bg-white px-4 py-3 text-sm font-semibold text-[#9c6257] transition hover:bg-[#f9e8e6]"
                    >
                        ↪ Sign Out
                    </button>

                    <p className="mt-4 text-center text-[10px] tracking-wider text-[#ad9289]">
                        GLOWELLE BEAUTY & CARE ©
                    </p>
                </div>
            </aside>

            <div className="min-w-0 flex-1">
                <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#eadbd5] bg-[#fffaf7]/95 px-5 py-4 backdrop-blur-md sm:px-8">
                    <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#b18479]">
                            GLOWELLE ADMINISTRATION
                        </p>
                        <p className="mt-1 font-display text-xl font-semibold text-[#49332d]">
                            Beauty Business Management
                        </p>
                    </div>

                    <div className="hidden items-center gap-2 rounded-full border border-[#ead7d0] bg-white px-4 py-2 sm:flex">
                        <span className="text-[#b77b6f]">✧</span>
                        <span className="text-xs font-semibold text-[#765c53]">
                            {profile?.full_name || 'Administrator'}
                        </span>
                    </div>
                </header>

                <main className="min-w-0 p-5 sm:p-8 lg:p-10">
                    <Outlet />
                </main>
            </div>
        </div>
    )
}
