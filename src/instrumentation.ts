/**
 * Starts the in-process reservation-expiry scheduler when the Node.js server
 * boots (Next.js calls register() once per server start). It runs once
 * immediately (so orders that expired while the server was down are released on
 * restart) and then every 60 seconds, independent of any browser or page.
 *
 * For deployments with several instances or serverless hosting, ALSO call
 * POST /api/orders/expire from a real cron with the CRON_SECRET.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startOrderExpiryScheduler } = await import("./lib/order-scheduler");
    startOrderExpiryScheduler();
  }
}
