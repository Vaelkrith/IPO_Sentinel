export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.SENTRY_DSN) {
    const S = await import('@sentry/node')
    S.init({
      dsn: process.env.SENTRY_DSN,
      beforeSend(e) {
        delete e.request
        delete e.breadcrumbs
        return e
      },
    })
  }
}
