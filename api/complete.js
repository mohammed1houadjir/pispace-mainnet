export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const { paymentId, txid } = req.body || {};
    if (!paymentId || !txid) {
        return res.status(400).json({ error: 'Missing paymentId or txid' });
    }

    try {
        const apiKey = process.env.PI_NETWORK_API_KEY;
        if (!apiKey) {
            return res.status(500).json({ error: 'Missing PI_NETWORK_API_KEY' });
        }

        const completeRes = await fetch(`https://api.minepi.com/v2/payments/${paymentId}/complete`, {
            method: 'POST',
            headers: {
                Authorization: `Key ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ txid })
        });

        const data = await completeRes.json().catch(() => ({}));
        if (!completeRes.ok) {
            console.error('Pi complete error:', completeRes.status, data);
            return res.status(completeRes.status).json({
                error: data.message || 'Failed to complete payment'
            });
        }

        return res.status(200).json({ message: 'Completed successfully', payment: data });
    } catch (error) {
        console.error('Complete handler exception:', error);
        return res.status(500).json({ error: error.message || 'Internal server error' });
    }
}
