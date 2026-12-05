import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from './supabaseClient';

// Test steepers for local development. In a production build this map is empty, so no
// test address ships to visitors and no shortcut can grant an access tier.
// Real tiers always come from steeper_profiles in Supabase.
const MOCK_KEY = 'mock_steeping_session';
const DEV_STEEPERS = import.meta.env.DEV
    ? { 'test@noemail.steep': { id: 'test-2', email: 'test@noemail.steep', access_tier: 'engaged' } }
    : {};

// Reads a stored test session, and trusts only addresses in DEV_STEEPERS. The profile
// (and so the tier) always comes from the map, never from what was stored.
function readDevSession() {
    try {
        const s = JSON.parse(localStorage.getItem(MOCK_KEY) || 'null');
        const profile = s?.user?.email && DEV_STEEPERS[s.user.email];
        return profile ? { session: s, profile } : null;
    } catch { return null; }
}

const AuthContext = createContext({
    session: null,
    user: null,
    profile: null,
    signInWithMagicLink: () => { },
    signOut: () => { },
    loading: true
});

export const AuthProvider = ({ children }) => {
    const [session, setSession] = useState(null);
    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // A test session (development builds only) lets the team walk the signed-in
        // experience without waiting for email. Production builds never read it, and clear
        // any test session left behind by earlier releases.
        if (!import.meta.env.DEV) {
            try { localStorage.removeItem(MOCK_KEY); } catch { /* private browsing */ }
        } else {
            const mock = readDevSession();
            if (mock) {
                setSession(mock.session);
                setUser(mock.session.user);
                setProfile(mock.profile);
                setLoading(false);
                return;
            }
        }

        // Get initial session
        supabase.auth.getSession().then(({ data: { session } }) => {
            setSession(session);
            setUser(session?.user ?? null);
            if (session?.user) fetchProfile(session.user.id);
            else setLoading(false);
        });

        // Listen for auth changes
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            if (import.meta.env.DEV && readDevSession()) return; // a development test session is active

            setSession(session);
            setUser(session?.user ?? null);
            if (session?.user) fetchProfile(session.user.id);
            else {
                setProfile(null);
                setLoading(false);
            }
        });

        return () => subscription.unsubscribe();
    }, []);

    const fetchProfile = async (userId) => {
        try {
            const { data, error } = await supabase
                .from('steeper_profiles')
                .select('*')
                .eq('id', userId)
                .single();

            if (!error && data) {
                setProfile(data);
            }
        } catch (err) {
            console.error("Error fetching steeper profile", err);
        } finally {
            setLoading(false);
        }
    };

    const signInWithMagicLink = async (email) => {
        // Development builds only: a test address signs in at once, without email.
        const devProfile = DEV_STEEPERS[email.trim().toLowerCase()];
        if (devProfile) {
            const s = { user: { id: devProfile.id, email: devProfile.email }, access_token: 'mock-token' };
            localStorage.setItem(MOCK_KEY, JSON.stringify(s));
            setSession(s);
            setUser(s.user);
            setProfile(devProfile);
            return;
        }

        const { error } = await supabase.auth.signInWithOtp({
            email,
            options: {
                emailRedirectTo: window.location.origin
            }
        });
        if (error) throw error;
    };

    const signOut = async () => {
        if (session && session.access_token === 'mock-token') {
            localStorage.removeItem(MOCK_KEY);
            setUser(null);
            setProfile(null);
            setSession(null);
            return;
        }
        await supabase.auth.signOut();
    };

    return (
        <AuthContext.Provider value={{ session, user, profile, signInWithMagicLink, signOut, loading }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    return useContext(AuthContext);
};
