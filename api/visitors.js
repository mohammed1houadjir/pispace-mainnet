// Visitor list for the app owner only.
// Protected by ADMIN_TOKEN env var, compared in constant time against
// the x-admin-token request header. No secret is ever returned.

import { timingSafeEqual } from 'node:crypto';

export function isAuthorized(provided, expected) {
    if (!provided || !expected
        || typeof provided !== 'string' || typeof expected !== 'string') {
        return false;
    }
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
}

export default async function handler(req, res) {
    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
    }
    const adminToken = process.env.ADMIN_TOKEN;
    const supabaseUrl = process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!adminToken || !supabaseUrl || !serviceKey) {
        return res.status(503).json({ error: 'Visitor registry not configured' });
    }
    if (!isAuthorized(req.headers['x-admin-token'], adminToken)) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
        const base = supabaseUrl.replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
        const listRes = await fetch(
            `${base}/rest/v1/pispace_visitors?select=username,first_visit,last_visit,visits&order=last_visit.desc&limit=500`,
            {
                method: 'GET',
                headers: {
                    apikey: serviceKey,
                    Authorization: `Bearer ${serviceKey}`
                }
            });
        const rows = await listRes.json().catch(() => null);
        if (!listRes.ok || !Array.isArray(rows)) {
            return res.status(502).json({ error: 'Visitor registry unavailable' });
        }
        return res.status(200).json({ count: rows.length, visitors: rows });
    } catch (error) {
        console.error('Visitors handler exception:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}
