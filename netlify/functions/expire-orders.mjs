import { getStore } from '@netlify/blobs'

// Successful tickets are removed as soon as Resend accepts the email.
// Sweep abandoned tickets and expired anonymous approval markers daily.
export const config = { schedule: '@daily' }

export default async function expireOrders() {
  const store = getStore({ name: 'clover-orders', consistency: 'strong' })
  const now = Date.now()
  for await (const { blobs } of store.list({ paginate: true })) {
    for (let i = 0; i < blobs.length; i += 12) {
      await Promise.all(blobs.slice(i, i + 12).map(async ({ key }) => {
        if (!/^(ticket|paid|print)\/[a-f0-9]{64}$/.test(key)) return
        const entry = await store.getMetadata(key)
        if (entry?.metadata?.expires <= now) await store.delete(key)
      }))
    }
  }
}
