
import { useNavigate } from 'react-router-dom'
import {
    LayoutDashboard,
    ClipboardList,
    Package,
    ShoppingCart,
    LogOut,
    UserRound,
} from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'

const staffSections = [
    {
        title: 'Dashboard',
        description: 'View your staff workspace',
        icon: LayoutDashboard,
        path: '/staff',
    },
    {
        title: 'Orders',
        description: 'View and process customer orders',
        icon: ClipboardList,
        path: '/staff/orders',
    },
    {
        title: 'Inventory',
        description: 'Check available product stock',
        icon: Package,
        path: '/staff/inventory',
    },
    {
        title: 'Point of Sale',
        description: 'Process in-store transactions',
        icon: ShoppingCart,
        path: '/staff/pos',
    },
    {
        title: 'My Account',
        description: 'View your staff account',
        icon: UserRound,
        path: '/staff/account',
    },
]

export function StaffDashboard() {
    const { profile, signOut } = useAuth()
    const navigate = useNavigate()

    async function handleSignOut() {
        try {
            await signOut()
            navigate('/login', { replace: true })
        } catch (error) {
            console.error('Sign out failed:', error)
        }
    }

    return (
        <div className="min-h-screen bg-[#fff8f5]">
            <header className="flex items-center justify-between border-b border-[#f0ded8] bg-white px-6 py-5">
                <div>
                    <h1 className="text-2xl font-bold tracking-wide text-[#9b6868]">
                        GLOWELLE
                    </h1>
                    <p className="text-xs tracking-widest text-[#a98b80]">
                        STAFF PORTAL
                    </p>
                </div>

                <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex items-center gap-2 rounded-lg border border-[#a97878] px-4 py-2 text-sm text-[#a97878] hover:bg-[#fff1ed]"
                >
                    <LogOut size={17} />
                    Sign Out
                </button>
            </header>

            <main className="mx-auto max-w-7xl px-6 py-10">
                <div className="mb-8">
                    <p className="text-sm font-medium tracking-widest text-[#a97878]">
                        STAFF MEMBER
                    </p>
                    <h2 className="mt-2 text-3xl font-semibold text-[#513d38]">
                        Welcome, {profile?.full_name || 'Staff Member'}!
                    </h2>
                    <p className="mt-2 text-[#8b7770]">
                        Access your authorized daily business operations.
                    </p>
                </div>

                <div className="mb-8 rounded-2xl bg-[#a97878] p-8 text-white shadow-sm">
                    <h3 className="text-2xl font-semibold">
                        Your Glow, Your Beauty, Your Confidence.
                    </h3>
                    <p className="mt-3 max-w-2xl text-sm text-white/90">
                        Welcome to the GLOWELLE staff workspace. Use your assigned access
                        to assist with daily store operations.
                    </p>
                </div>

                <h3 className="mb-5 text-xl font-semibold text-[#513d38]">
                    Staff Workspace
                </h3>

                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {staffSections.map((section) => {
                        const Icon = section.icon

                        return (
                            <button
                                key={section.title}
                                type="button"
                                onClick={() => navigate(section.path)}
                                className="cursor-pointer rounded-xl border border-[#f0ded8] bg-white p-6 text-left shadow-sm transition hover:border-[#a97878] hover:shadow-md"
                            >
                                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#fff1ed] text-[#a97878]">
                                    <Icon size={24} />
                                </div>

                                <h4 className="font-semibold text-[#513d38]">
                                    {section.title}
                                </h4>
                                <p className="mt-2 text-sm text-[#8b7770]">
                                    {section.description}
                                </p>
                                <p className="mt-4 text-xs font-medium text-[#a97878]">
                                    Open section →
                                </p>
                            </button>
                        )
                    })}
                </div>
            </main>
        </div>
    )
}
