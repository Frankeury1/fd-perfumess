import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Logo } from '../components/Sidebar'

export default function Register() {
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [nombre, setNombre]     = useState('')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')
  const [success, setSuccess]   = useState(false)

  async function handleRegister(e) {
    e.preventDefault()
    setLoading(true); setError('')
    const { error } = await supabase.auth.signUp({
      email, password,
      options: { data: { nombre } }
    })
    if (error) setError(error.message)
    else setSuccess(true)
    setLoading(false)
  }

  if (success) return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md card text-center">
        <div className="text-4xl mb-4">✅</div>
        <h2 className="text-lg font-semibold mb-2">¡Cuenta creada!</h2>
        <p className="text-gray-400 text-sm mb-5">Revisa tu correo para confirmar tu cuenta.</p>
        <Link to="/login" className="btn-primary inline-block">Ir al login</Link>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <Logo size={64} />
          </div>
          <h1 style={{fontFamily:'Georgia,serif',letterSpacing:'3px'}} className="text-2xl font-bold text-white">F&D PERFUMES</h1>
          <p className="text-gray-500 text-xs tracking-widest mt-1">SISTEMA DE VENTAS</p>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold mb-6">Crear cuenta</h2>
          {error && (
            <div className="bg-red-900/30 border border-red-800 text-red-400 text-sm px-4 py-3 rounded-xl mb-4">
              {error}
            </div>
          )}
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Tu nombre</label>
              <input className="input" type="text" placeholder="ej. María López"
                value={nombre} onChange={e => setNombre(e.target.value)} required />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Correo electrónico</label>
              <input className="input" type="email" placeholder="tu@correo.com"
                value={email} onChange={e => setEmail(e.target.value)} required />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Contraseña</label>
              <input className="input" type="password" placeholder="Mínimo 6 caracteres"
                value={password} onChange={e => setPassword(e.target.value)} required minLength={6} />
            </div>
            <button className="btn-primary w-full" disabled={loading}>
              {loading ? 'Creando cuenta...' : 'Registrarse'}
            </button>
          </form>
          <p className="text-center text-sm text-gray-500 mt-5">
            ¿Ya tienes cuenta?{' '}
            <Link to="/login" className="text-brand-400 hover:text-brand-300 font-medium">Inicia sesión</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
