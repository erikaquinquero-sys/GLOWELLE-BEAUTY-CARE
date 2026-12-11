
import { useNavigate } from 'react-router-dom'

const adminSections = [
    {
        title: 'Products',
        description: 'Manage beauty products, variants, prices, and images.',
        path: '/admin/products',
        symbol: '♡',
        category: 'STORE MANAGEMENT',
    },
    {
        title: 'Orders',
        description: 'View customer orders and purchased products.',
        path: '/admin/orders',
        symbol: '✿',
        category: 'STORE MANAGEMENT',
    },
    {
        title: 'Customers',
        description: 'View registered customer information.',
        path: '/admin/customers',
        symbol: '♧',
        category: 'STORE MANAGEMENT',
    },
    {
        title: 'Point of Sale',
        description: 'Process in-store purchases and transactions.',
        path: '/admin/pos',
        symbol: '▣',
        category: 'STORE MANAGEMENT',
    },
    {
        title: 'Payments',
        description: 'Review and confirm customer payments.',
        path: '/admin/payments',
        symbol: '◇',
        category: 'STORE MANAGEMENT',
    },
    {
        title: 'Receipts',
        description: 'View issued receipts and transaction records.',
        path: '/admin/receipts',
        symbol: '▤',
        category: 'STORE MANAGEMENT',
    },
    {
        title: 'Inventory',
        description: 'Monitor product stock and inventory movements.',
        path: '/admin/inventory',
        symbol: '❀',
        category: 'INVENTORY & SUPPLIERS',
    },
    {
        title: 'Suppliers',
        description: 'Manage beauty product supplier information.',
        path: '/admin/suppliers',
        symbol: '♙',
        category: 'INVENTORY & SUPPLIERS',
    },
    {
        title: 'Purchase Orders',
        description: 'Create and submit supplier purchase orders.',
        path: '/admin/purchase-orders',
        symbol: '▤',
        category: 'INVENTORY & SUPPLIERS',
    },
    {
        title: 'Deliveries',
        description: 'Record deliveries and update inventory.',
        path: '/admin/deliveries',
        symbol: '✧',
        category: 'INVENTORY & SUPPLIERS',
    },
    {
        title: 'Staff',
        description: 'View staff accounts and assigned permissions.',
        path: '/admin/staff',
        symbol: '♧',
        category: 'BUSINESS MANAGEMENT',
    },
    {
        title: 'Reports',
        description: 'Review business reports and summaries.',
        path: '/admin/reports',
        symbol: '▥',
        category: 'BUSINESS MANAGEMENT',
    },
    {
        title: 'Audit Logs',
        description: 'Review recorded system activities.',
        path: '/admin/audit-logs',
        symbol: '◷',
        category: 'BUSINESS MANAGEMENT',
    },
    {
        title: 'Website Content',
        description: 'View and manage website content records.',
        path: '/admin/website-content',
        symbol: '♡',
        category: 'BUSINESS MANAGEMENT',
    },
    {
        title: 'Settings',
        description: 'Manage system and business settings.',
        path: '/admin/settings',
        symbol: '⚙',
        category: 'BUSINESS MANAGEMENT',
    },
]

const categories = [
    'STORE MANAGEMENT',
    'INVENTORY & SUPPLIERS',
    'BUSINESS MANAGEMENT',
]

export function AdminDashboard() {
    const navigate = useNavigate()

    return (
        <div className="beauty-page space-y-8 sm:space-y-10">
            <header>
                <p className="beauty-eyebrow">
                    Welcome to your workspace
                </p>

                <h1 className="beauty-heading mt-2 text-3xl sm:text-4xl">
                    Admin Dashboard
                </h1>

                <p className="mt-2 text-sm text-stone-500">
                    Manage your GLOWELLE beauty business from one place.
                </p>
            </header>

            <section className="relative overflow-hidden rounded-[28px] border border-[#e7c9c1] bg-gradient-to-r from-[#f2d8d2] via-[#f8e9e3] to-[#f4e7d9] px-6 py-9 shadow-beauty sm:px-10 sm:py-11">
                <div className="pointer-events-none absolute -right-8 -top-16 h-64 w-64 rounded-full border border-white/50" />

                <div className="pointer-events-none absolute right-5 top-8 h-40 w-40 rounded-full border border-white/60" />

                <div className="relative z-10 max-w-2xl">
                    <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#a46d62]">
                        ✧ YOUR BEAUTY BUSINESS ✧
                    </p>

                    <h2 className="mt-4 font-display text-3xl font-semibold leading-tight text-[#543b34] sm:text-5xl">
                        Beauty begins with the details.
                    </h2>

                    <p className="mt-4 max-w-lg text-sm leading-7 text-[#80635a]">
                        Welcome to your GLOWELLE management studio.
                        Organize your products, customers, inventory,
                        orders, and business operations in one elegant space.
                    </p>

                    <button
                        type="button"
                        onClick={() => navigate('/admin/products')}
                        className="mt-6 rounded-full bg-[#a96d63] px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:-translate-y-0.5 hover:bg-[#92594f]"
                    >
                        Explore Products →
                    </button>
                </div>

                <div className="pointer-events-none absolute bottom-3 right-10 hidden text-8xl text-white/60 lg:block">
                    ✿
                </div>
            </section>

            <section>
                <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <p className="beauty-eyebrow">
                            Your workspace
                        </p>

                        <h2 className="mt-1 font-display text-2xl font-semibold text-[#49332d] sm:text-3xl">
                            Management Collections
                        </h2>

                        <p className="mt-1 text-sm text-stone-500">
                            Access and manage your business modules.
                        </p>
                    </div>

                    <span className="rounded-full border border-[#ead8d1] bg-white px-4 py-2 text-xs font-semibold text-[#a66b60]">
                        {adminSections.length} Sections
                    </span>
                </div>

                <div className="space-y-9">
                    {categories.map((category) => {
                        const sections = adminSections.filter(
                            (section) => section.category === category,
                        )

                        return (
                            <section key={category}>
                                <div className="mb-4 flex items-center gap-3">
                                    <h3 className="whitespace-nowrap text-xs font-bold tracking-[0.2em] text-[#b18479]">
                                        {category}
                                    </h3>

                                    <div className="h-px flex-1 bg-[#ead8d1]" />

                                    <span className="text-xs text-stone-400">
                                        {sections.length} modules
                                    </span>
                                </div>

                                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                                    {sections.map((section, index) => (
                                        <button
                                            key={section.path}
                                            type="button"
                                            onClick={() => navigate(section.path)}
                                            className="group relative overflow-hidden rounded-[22px] border border-[#ead8d1] bg-white p-5 text-left shadow-[0_5px_22px_rgba(91,57,48,0.045)] transition duration-300 hover:-translate-y-1 hover:border-[#d9aaa1] hover:shadow-[0_14px_32px_rgba(91,57,48,0.10)] sm:p-6"
                                        >
                                            <div className="mb-5 flex items-center justify-between">
                                                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#f0dcd7] bg-gradient-to-br from-[#fff6f3] to-[#f4dfda] text-2xl text-[#ad796e] transition group-hover:scale-105">
                                                    {section.symbol}
                                                </span>

                                                <span className="font-display text-2xl italic text-[#e4c4bc]">
                                                    {String(index + 1).padStart(2, '0')}
                                                </span>
                                            </div>

                                            <h4 className="font-display text-2xl font-semibold text-[#49332d] transition group-hover:text-[#a66b60]">
                                                {section.title}
                                            </h4>

                                            <p className="mt-2 min-h-[42px] text-sm leading-6 text-[#92766d]">
                                                {section.description}
                                            </p>

                                            <div className="mt-5 flex items-center justify-between border-t border-[#f1e5e0] pt-4">
                                                <span className="text-xs font-bold tracking-wide text-[#a66b60]">
                                                    OPEN SECTION
                                                </span>

                                                <span className="text-lg text-[#b77b6f] transition group-hover:translate-x-1">
                                                    →
                                                </span>
                                            </div>

                                            <div className="pointer-events-none absolute -bottom-8 -right-5 text-7xl text-[#f9eeeb] transition group-hover:text-[#f5e3df]">
                                                ✧
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </section>
                        )
                    })}
                </div>
            </section>

            <footer className="border-t border-[#e8d7d0] py-7 text-center">
                <p className="font-display text-xl italic text-[#a77a70]">
                    Your Glow, Your Beauty, Your Confidence.
                </p>

                <p className="mt-2 text-[10px] tracking-[0.2em] text-[#ad9289]">
                    GLOWELLE BEAUTY & CARE
                </p>
            </footer>
        </div>
    )
}
