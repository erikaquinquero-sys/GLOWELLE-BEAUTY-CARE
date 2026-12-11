import { AlertTriangle } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { supabaseConfigError } from '../../lib/supabase'
import { Container } from '../ui/Container'
import { Footer } from './Footer'
import { Navbar } from './Navbar'

export function MainLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-ivory text-dark-brown">
      <Navbar />
      {supabaseConfigError && (
        <div
          role="alert"
          className="border-b border-rose-gold/40 bg-blush-soft px-4 py-3 text-dark-brown"
        >
          <Container className="flex items-start gap-3 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-gold-deep" />
            <p className="leading-snug">{supabaseConfigError}</p>
          </Container>
        </div>
      )}
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
