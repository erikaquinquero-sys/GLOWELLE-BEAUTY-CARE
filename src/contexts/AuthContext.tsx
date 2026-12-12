import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import {
    formatAuthError,
    getPortalLabel,
    isSessionExpiredError,
    type PortalScope,
    type UserRole,
} from '../lib/authErrors'
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase'

export type { UserRole }

export type UserProfile = {
    id: string
    role: UserRole
    full_name: string
    phone: string | null
    is_active: boolean
}

export type StaffAccountSummary = {
    id: string
    employee_code: string
    job_title: string
    employment_status: 'active' | 'suspended' | 'terminated' | string
}

export type SignInResult = {
    user: User
    profile: UserProfile
    staffAccount: StaffAccountSummary | null
}

type AuthContextType = {
    user: User | null
    session: Session | null
    profile: UserProfile | null
    staffAccount: StaffAccountSummary | null
    loading: boolean
    profileError: string | null
    sessionMessage: string | null
    clearSessionMessage: () => void
    signIn: (
        email: string,
        password: string,
        portalScope?: PortalScope,
    ) => Promise<SignInResult>
    signUp: (
        fullName: string,
        phone: string,
        email: string,
        password: string,
    ) => Promise<void>
    signOut: () => Promise<void>
    refreshProfile: () => Promise<void>
    handleSessionError: (error: unknown) => Promise<boolean>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

async function fetchAccountState(currentUser: User): Promise<{
    profile: UserProfile | null
    staffAccount: StaffAccountSummary | null
}> {
    const supabase = getSupabaseClient()

    const { data: profileData, error: profileErr } = await supabase
        .from('profiles')
        .select('id, role, full_name, phone, is_active')
        .eq('id', currentUser.id)
        .maybeSingle()

    if (profileErr) {
        throw profileErr
    }

    const loadedProfile = (profileData as UserProfile | null) ?? null

    if (!loadedProfile) {
        return { profile: null, staffAccount: null }
    }

    if (loadedProfile.role !== 'staff') {
        return { profile: loadedProfile, staffAccount: null }
    }

    const { data: staffData, error: staffErr } = await supabase
        .from('staff_accounts')
        .select('id, employee_code, job_title, employment_status')
        .eq('profile_id', currentUser.id)
        .maybeSingle()

    if (staffErr) {
        console.warn('Unable to load staff employment status:', staffErr.message)
        return { profile: loadedProfile, staffAccount: null }
    }

    return {
        profile: loadedProfile,
        staffAccount: (staffData as StaffAccountSummary | null) ?? null,
    }
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null)
    const [session, setSession] = useState<Session | null>(null)
    const [profile, setProfile] = useState<UserProfile | null>(null)
    const [staffAccount, setStaffAccount] =
        useState<StaffAccountSummary | null>(null)
    const [loading, setLoading] = useState(true)
    const [profileError, setProfileError] = useState<string | null>(null)
    const [sessionMessage, setSessionMessage] = useState<string | null>(null)

    const mountedRef = useRef(true)
    const activeUserIdRef = useRef<string | null>(null)
    const profileRef = useRef<UserProfile | null>(null)
    const manualSignOutRef = useRef(false)
    const signInInFlightRef = useRef(false)

    useEffect(() => {
        profileRef.current = profile
    }, [profile])

    const clearLocalAuthState = useCallback(() => {
        activeUserIdRef.current = null
        profileRef.current = null
        setUser(null)
        setSession(null)
        setProfile(null)
        setStaffAccount(null)
        setProfileError(null)
    }, [])

    const clearSessionMessage = useCallback(() => {
        setSessionMessage(null)
    }, [])

    const expireLocalSession = useCallback(
        async (message = 'Your session has expired. Please sign in again.') => {
            manualSignOutRef.current = true
            try {
                if (isSupabaseConfigured) {
                    await getSupabaseClient().auth.signOut({ scope: 'local' })
                }
            } catch {
                // Ignore cleanup errors when local session is already invalid.
            } finally {
                if (mountedRef.current) {
                    clearLocalAuthState()
                    setSessionMessage(message)
                    setLoading(false)
                }
                manualSignOutRef.current = false
            }
        },
        [clearLocalAuthState],
    )

    const loadProfile = useCallback(
        async (
            currentUser: User | null,
            options?: { silent?: boolean },
        ): Promise<UserProfile | null> => {
            if (!currentUser) {
                if (mountedRef.current) {
                    setProfile(null)
                    setStaffAccount(null)
                    setProfileError(null)
                }
                return null
            }

            try {
                const { profile: loadedProfile, staffAccount: loadedStaff } =
                    await fetchAccountState(currentUser)

                if (!mountedRef.current) return loadedProfile
                if (activeUserIdRef.current !== currentUser.id) {
                    return loadedProfile
                }

                setProfile(loadedProfile)
                setStaffAccount(loadedStaff)
                setProfileError(null)
                return loadedProfile
            } catch (err) {
                if (!mountedRef.current) return null

                if (isSessionExpiredError(err)) {
                    await expireLocalSession()
                    return null
                }

                console.error(
                    'Unable to load user profile:',
                    formatAuthError(err),
                )

                // Preserve existing profile during background token refresh if
                // a transient network error occurred so active work is not wiped.
                if (!options?.silent || profileRef.current?.id !== currentUser.id) {
                    setProfile(null)
                    setStaffAccount(null)
                    setProfileError(
                        formatAuthError(
                            err,
                            'Unable to load your account profile.',
                        ),
                    )
                }

                return profileRef.current
            }
        },
        [expireLocalSession],
    )

    const refreshProfile = useCallback(async () => {
        if (!user) return
        setProfileError(null)
        await loadProfile(user, { silent: false })
    }, [loadProfile, user])

    const handleSessionError = useCallback(
        async (error: unknown): Promise<boolean> => {
            if (!isSessionExpiredError(error)) {
                return false
            }
            await expireLocalSession()
            return true
        },
        [expireLocalSession],
    )

    useEffect(() => {
        mountedRef.current = true

        if (!isSupabaseConfigured) {
            setLoading(false)
            return () => {
                mountedRef.current = false
            }
        }

        const supabase = getSupabaseClient()

        async function initializeAuth() {
            try {
                const { data, error } = await supabase.auth.getSession()

                if (!mountedRef.current) return

                if (error) {
                    console.error('Unable to restore session:', error.message)
                    if (isSessionExpiredError(error)) {
                        await expireLocalSession()
                        return
                    }
                }

                const currentSession = data.session
                const currentUser = currentSession?.user ?? null

                activeUserIdRef.current = currentUser?.id ?? null
                setSession(currentSession)
                setUser(currentUser)

                if (currentUser) {
                    await loadProfile(currentUser, { silent: false })
                } else {
                    setProfile(null)
                    setStaffAccount(null)
                }
            } catch (err) {
                if (!mountedRef.current) return
                console.error('Session initialization error:', err)
                if (isSessionExpiredError(err)) {
                    await expireLocalSession()
                    return
                }
            } finally {
                if (mountedRef.current) {
                    setLoading(false)
                }
            }
        }

        void initializeAuth()

        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((event, newSession) => {
            if (!mountedRef.current) return

            // signIn() manages its own validation and state transition atomically
            // so portal role checks can reject mismatched logins cleanly without
            // flashing ProtectedRoute or leaking partial state.
            if (signInInFlightRef.current && event === 'SIGNED_IN') {
                return
            }

            const previousUserId = activeUserIdRef.current
            const nextUser = newSession?.user ?? null
            const nextUserId = nextUser?.id ?? null

            activeUserIdRef.current = nextUserId
            setSession(newSession)
            setUser(nextUser)

            if (!nextUser) {
                const hadAuthenticatedUser = Boolean(previousUserId)
                clearLocalAuthState()
                setLoading(false)

                if (
                    event === 'SIGNED_OUT' &&
                    hadAuthenticatedUser &&
                    !manualSignOutRef.current
                ) {
                    setSessionMessage(
                        'Your session ended or expired. Please sign in again.',
                    )
                }
                return
            }

            setSessionMessage(null)

            const isSameUserWithProfile =
                previousUserId === nextUserId &&
                profileRef.current?.id === nextUserId

            if (event === 'TOKEN_REFRESHED' || isSameUserWithProfile) {
                // Silent background refresh: never unmount active pages or flash loading.
                if (event !== 'TOKEN_REFRESHED') {
                    void loadProfile(nextUser, { silent: true })
                }
                setLoading(false)
                return
            }

            setLoading(true)
            void loadProfile(nextUser, { silent: false }).finally(() => {
                if (mountedRef.current) {
                    setLoading(false)
                }
            })
        })

        return () => {
            mountedRef.current = false
            subscription.unsubscribe()
        }
    }, [clearLocalAuthState, expireLocalSession, loadProfile])

    const signIn = useCallback(
        async (
            email: string,
            password: string,
            portalScope: PortalScope = 'any',
        ): Promise<SignInResult> => {
            const supabase = getSupabaseClient()
            signInInFlightRef.current = true
            setSessionMessage(null)
            setProfileError(null)

            try {
                const { data, error } = await supabase.auth.signInWithPassword({
                    email: email.trim(),
                    password,
                })

                if (error) {
                    throw new Error(formatAuthError(error))
                }

                const signedInUser = data.user ?? data.session?.user
                if (!signedInUser) {
                    throw new Error('Unable to verify your account.')
                }

                activeUserIdRef.current = signedInUser.id

                const { profile: loadedProfile, staffAccount: loadedStaff } =
                    await fetchAccountState(signedInUser)

                if (!loadedProfile) {
                    manualSignOutRef.current = true
                    await supabase.auth.signOut({ scope: 'local' })
                    clearLocalAuthState()
                    manualSignOutRef.current = false
                    throw new Error(
                        'Your account profile could not be loaded. Please contact the administrator.',
                    )
                }

                if (!loadedProfile.is_active) {
                    manualSignOutRef.current = true
                    await supabase.auth.signOut({ scope: 'local' })
                    clearLocalAuthState()
                    manualSignOutRef.current = false
                    throw new Error(
                        'Your account is inactive. Please contact the administrator.',
                    )
                }

                if (
                    loadedProfile.role === 'staff' &&
                    loadedStaff &&
                    loadedStaff.employment_status !== 'active'
                ) {
                    manualSignOutRef.current = true
                    await supabase.auth.signOut({ scope: 'local' })
                    clearLocalAuthState()
                    manualSignOutRef.current = false
                    throw new Error(
                        `Your staff account is currently ${loadedStaff.employment_status}. Please contact the administrator.`,
                    )
                }

                if (portalScope !== 'any' && loadedProfile.role !== portalScope) {
                    manualSignOutRef.current = true
                    await supabase.auth.signOut({ scope: 'local' })
                    clearLocalAuthState()
                    manualSignOutRef.current = false
                    throw new Error(
                        `This sign-in page is for ${getPortalLabel(portalScope)} accounts only. Your account is registered as ${getPortalLabel(loadedProfile.role)}.`,
                    )
                }

                setSession(data.session)
                setUser(signedInUser)
                setProfile(loadedProfile)
                setStaffAccount(loadedStaff)
                setLoading(false)

                return {
                    user: signedInUser,
                    profile: loadedProfile,
                    staffAccount: loadedStaff,
                }
            } finally {
                signInInFlightRef.current = false
            }
        },
        [clearLocalAuthState],
    )

    const signUp = useCallback(
        async (
            fullName: string,
            phone: string,
            email: string,
            password: string,
        ) => {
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

            if (error) {
                throw new Error(formatAuthError(error))
            }
        },
        [],
    )

    const signOut = useCallback(async () => {
        manualSignOutRef.current = true
        try {
            const { error } = await getSupabaseClient().auth.signOut({
                scope: 'local',
            })

            if (error && !isSessionExpiredError(error)) {
                throw new Error(formatAuthError(error, 'Unable to sign out.'))
            }
        } finally {
            clearLocalAuthState()
            setSessionMessage(null)
            manualSignOutRef.current = false
        }
    }, [clearLocalAuthState])

    return (
        <AuthContext.Provider
            value={{
                user,
                session,
                profile,
                staffAccount,
                loading,
                profileError,
                sessionMessage,
                clearSessionMessage,
                signIn,
                signUp,
                signOut,
                refreshProfile,
                handleSessionError,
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
