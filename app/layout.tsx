import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/manrope/index.css'
import './globals.css'
export const metadata = {
  title: 'IPO Sentinel · Indian IPO intelligence',
  description: 'Track public issues, compare demand and manage IPO alerts in India.',
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  )
}
