export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const { paymentId } = req.body || {};
    if (!paymentId) {
        return res.status(400).json({ error: 'Missing paymentId' });
    }

    try {
        const apiKey = process.env.PI_NETWORK_API_KEY;
        if (!apiKey) {
            return res.status(500).json({ error: 'Missing PI_NETWORK_API_KEY' });
        }

        const approveRes = await fetch(`https://api.minepi.com/v2/payments/${paymentId}/approve`, {
            method: 'POST',
            headers: {
                Authorization: `Key ${apiKey}`,
                'Content-Type': 'application/json'
            }
        });

        const data = await approveRes.json().catch(() => ({}));
        if (!approveRes.ok) {
            console.error('Pi approve error:', approveRes.status, data);
            return res.status(approveRes.status).json({
                error: data.message || 'Failed to approve payment'
            });
        }

        return res.status(200).json({ message: 'Approved successfully', payment: data });
    } catch (error) {
        console.error('Approve handler exception:', error);
        return res.status(500).json({ error: error.message || 'Internal server error' });
    }
}
