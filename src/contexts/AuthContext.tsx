
import {
    createContext,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { getSupabaseClient } from '../lib/supabase'

type UserRole = 'admin' | 'staff' | 'customer'

type UserProfile = {
    id: string
    role: UserRole
    full_name: string
    phone: string | null
    is_active: boolean
}

type AuthContextType = {
    user: User | null
    session: Session | null
    profile: UserProfile | null
    loading: boolean
    signIn: (email: string, password: string) => Promise<void>
    signUp: (
        fullName: string,
        phone: string,
        email: string,
        password: string,
    ) => Promise<void>
    signOut: () => Promise<void>
    refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null)
    const [session, setSession] = useState<Session | null>(null)
    const [profile, setProfile] = useState<UserProfile | null>(null)
    const [loading, setLoading] = useState(true)

    async function loadProfile(currentUser: User | null) {
        if (!currentUser) {
            setProfile(null)
            return
        }

        const { data, error } = await getSupabaseClient()
            .from('profiles')
            .select('id, role, full_name, phone, is_active')
            .eq('id', currentUser.id)
            .maybeSingle()

        if (error) {
            console.error('Unable to load user profile:', error.message)
            setProfile(null)
            return
        }

        setProfile(data as UserProfile | null)
    }

    async function refreshProfile() {
        await loadProfile(user)
    }

    useEffect(() => {
        const supabase = getSupabaseClient()
        let mounted = true

        async function initializeAuth() {
            const { data, error } = await supabase.auth.getSession()

            if (error) {
                console.error('Unable to get session:', error.message)
            }

            if (!mounted) return

            const currentSession = data.session
            setSession(currentSession)
            setUser(currentSession?.user ?? null)

            if (currentSession?.user) {
                await loadProfile(currentSession.user)
            }

            if (mounted) setLoading(false)
        }

        void initializeAuth()

        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, newSession) => {
            if (!mounted) return

            setSession(newSession)
            setUser(newSession?.user ?? null)

            if (newSession?.user) {
                setLoading(true)

                void loadProfile(newSession.user).finally(() => {
                    if (mounted) {
                        setLoading(false)
                    }
                })
            } else {
                setProfile(null)
                setLoading(false)
            }
        })

        return () => {
            mounted = false
            subscription.unsubscribe()
        }
    }, [])

    async function signIn(email: string, password: string) {
        const { error } = await getSupabaseClient().auth.signInWithPassword({
            email,
            password,
        })

        if (error) throw error
    }

    async function signUp(
        fullName: string,
        phone: string,
        email: string,
        password: string,
    ) {
        const { error } = await getSupabaseClient().auth.signUp({
            email,
            password,
            options: {
                data: {
                    full_name: fullName,
                    phone,
                },
            },
        })

        if (error) throw error
    }

    async function signOut() {
        const { error } = await getSupabaseClient().auth.signOut()

        if (error) throw error

        setUser(null)
        setSession(null)
        setProfile(null)
    }

    return (
        <AuthContext.Provider
            value={{
                user,
                session,
                profile,
                loading,
                signIn,
                signUp,
                signOut,
                refreshProfile,
            }}
        >
            {children}
        </AuthContext.Provider>
    )
}

export function useAuth() {
    const context = useContext(AuthContext)

    if (!context) {
        throw new Error('useAuth must be used inside an AuthProvider')
    }

    return context
}
