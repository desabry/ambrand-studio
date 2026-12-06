/**
 * Auth Guard for Ambrand Studio
 * Sends visitors without a session back to the public site, and keeps
 * non-admin (non "provider") users out of the dashboard.
 *
 * Note: this is a client-side convenience only. Real protection of data
 * must come from Supabase Row Level Security policies, because a user's
 * role in user_metadata can be chosen by the user at sign-up.
 */
(async function () {
    const path = window.location.pathname.replace(/\/+$/, '');
    const page = path.split('/').pop() || 'index.html';
    const isDashboard = page === 'dashboard' || page === 'dashboard.html';

    if (!supabaseClient) {
        console.error('Supabase client not available; cannot verify session.');
        if (isDashboard) window.location.replace('auth.html');
        return;
    }

    const { data: { session } } = await supabaseClient.auth.getSession();

    if (!session) {
        if (isDashboard) window.location.replace('auth.html');
        return;
    }

    const role = session.user.user_metadata?.role || 'user';
    if (isDashboard && role !== 'provider') {
        console.warn('Unauthorized access to dashboard.');
        window.location.replace('index.html');
    }
})();
