// Automatic visitor registry: who entered pispace, and when.
// Client sends its Pi accessToken after Pi.authenticate; the token is
// verified server-side against Pi Platform API and never stored.
// Only username + visit timestamps/count are recorded, in Supabase
// table pispace_visitors. Env names only: SUPABASE_URL,
// SUPABASE_SERVICE_ROLE_KEY. Missing env -> clear 503, app unaffected.

export function isValidUsername(username) {
    return typeof username === 'string'
        && /^[A-Za-z0-9_.-]{1,64}$/.test(username);
}

export function buildVisitRow(existing, username, nowIso) {
    if (existing && existing.username === username) {
        return {
            username,
            first_visit_at: existing.first_visit_at || nowIso,
            last_visit_at: nowIso,
            visit_count: (Number(existing.visit_count) || 0) + 1
        };
    }
    return {
        username,
        first_visit_at: nowIso,
        last_visit_at: nowIso,
        visit_count: 1
    };
}

function supabaseHeaders(key) {
    return {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json'
    };
}

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }
    const { accessToken } = req.body || {};
    if (!accessToken || typeof accessToken !== 'string') {
        return res.status(400).json({ recorded: false, error: 'Missing accessToken' });
    }

    const supabaseUrl = process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
        return res.status(503).json({
            recorded: false,
            error: 'Visitor registry not configured'
        });
    }

    try {
        const meRes = await fetch('https://api.minepi.com/v2/me', {
            method: 'GET',
            headers: { Authorization: `Bearer ${accessToken}` }
        });
        const me = await meRes.json().catch(() => null);
        if (!meRes.ok || !me || !isValidUsername(me.username)) {
            return res.status(401).json({ recorded: false, error: 'Invalid Pi access token' });
        }
        const username = me.username;
        const base = supabaseUrl.replace(/\/+$/, '');
        const headers = supabaseHeaders(serviceKey);

        const getRes = await fetch(
            `${base}/rest/v1/pispace_visitors?username=eq.${encodeURIComponent(username)}&select=username,first_visit_at,last_visit_at,visit_count`,
            { method: 'GET', headers });
        const rows = await getRes.json().catch(() => null);
        if (!getRes.ok || !Array.isArray(rows)) {
            return res.status(502).json({ recorded: false, error: 'Visitor registry unavailable' });
        }

        const row = buildVisitRow(rows[0] || null, username, new Date().toISOString());
        const upsertRes = await fetch(`${base}/rest/v1/pispace_visitors`, {
            method: 'POST',
            headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=representation' },
            body: JSON.stringify(row)
        });
        if (!upsertRes.ok) {
            return res.status(502).json({ recorded: false, error: 'Visitor registry unavailable' });
        }
        return res.status(200).json({
            recorded: true,
            username,
            visit_count: row.visit_count,
            first_visit_at: row.first_visit_at,
            last_visit_at: row.last_visit_at
        });
    } catch (error) {
        console.error('Visit handler exception:', error);
        return res.status(500).json({ recorded: false, error: 'Internal server error' });
    }
}
