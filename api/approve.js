export default async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const { paymentId } = req.body;
    if (!paymentId) return res.status(400).json({ error: 'Missing paymentId' });

    try {
        const apiKey = process.env.PI_NETWORK_API_KEY;
        if (!apiKey) throw new Error('Missing API Key');

        const approveRes = await fetch(`https://api.minepi.com/v2/payments/${paymentId}/approve`, {
            method: 'POST',
            headers: { Authorization: `Key ${apiKey}` }
        });

        if (!approveRes.ok) throw new Error('Failed to approve payment');
        return res.status(200).json({ message: 'Approved successfully' });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: error.message });
    }
}
