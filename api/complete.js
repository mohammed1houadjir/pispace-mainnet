// Server-side payment verification before completion.
// Uses the existing PI_NETWORK_API_KEY env var only; no new secrets.

const PLAN_PRICES = {
    nano: { monthly: 10, yearly: 96 },
    dev: { monthly: 20, yearly: 192 },
    pro: { monthly: 35, yearly: 336 },
    cluster: { monthly: 80, yearly: 768 }
};
const MICRO_TEST_AMOUNT = 0.01;

export function expectedAmount(metadata) {
    if (!metadata || typeof metadata !== 'object') return null;
    if (metadata.type === 'mainnet_probe') return MICRO_TEST_AMOUNT;
    const plan = PLAN_PRICES[metadata.planId];
    if (!plan) return null;
    const cycle = metadata.billingCycle === 'yearly' ? 'yearly' : 'monthly';
    return plan[cycle];
}

export function validatePayment(payment, txid) {
    if (!payment || typeof payment !== 'object') return 'Payment not found';
    const metadata = payment.metadata || {};
    if (metadata.project && metadata.project !== 'pispace') {
        return 'Payment does not belong to pispace';
    }
    if (payment.direction && payment.direction !== 'user_to_app') {
        return 'Unexpected payment direction';
    }
    const expected = expectedAmount(metadata);
    if (expected === null) return 'Unknown plan or payment type';
    if (Math.abs(Number(payment.amount) - expected) > 1e-9) {
        return 'Payment amount does not match plan';
    }
    const knownTxid = payment.transaction && payment.transaction.txid;
    if (knownTxid && txid && knownTxid !== txid) {
        return 'Transaction id does not match payment';
    }
    return null;
}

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
        const headers = {
            Authorization: `Key ${apiKey}`,
            'Content-Type': 'application/json'
        };

        const getRes = await fetch(
            `https://api.minepi.com/v2/payments/${encodeURIComponent(paymentId)}`,
            { method: 'GET', headers });
        const payment = await getRes.json().catch(() => null);
        if (!getRes.ok || !payment) {
            return res.status(404).json({ error: 'Payment not found' });
        }
        const invalid = validatePayment(payment, txid);
        if (invalid) {
            return res.status(422).json({ error: invalid });
        }

        const completeRes = await fetch(
            `https://api.minepi.com/v2/payments/${encodeURIComponent(paymentId)}/complete`,
            { method: 'POST', headers, body: JSON.stringify({ txid }) });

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
