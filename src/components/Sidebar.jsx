import { NavLink } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const links = [
  { to: '/',         icon: '📊', label: 'Totales'         },
  { to: '/ventas',   icon: '🧾', label: 'Registrar venta' },
  { to: '/decants',  icon: '🧪', label: 'Decants'         },
  { to: '/perfumes',    icon: '💎', label: 'Perfumes'     },
  { to: '/categorias',  icon: '🏷️', label: 'Categorías'   },
  { to: '/proveedores', icon: '🚚', label: 'Proveedores'  },
  { to: '/clientes',    icon: '👤', label: 'Clientes'     },
  { to: '/movimientos', icon: '📋', label: 'Movimientos'  },
  { to: '/reportes',    icon: '📈', label: 'Reportes'     },
]

export function Logo({ size = 42 }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      border: `2px solid #c9a84c`, display: 'flex',
      alignItems: 'center', justifyContent: 'center', flexShrink: 0
    }}>
      <span style={{
        fontFamily: 'Georgia, serif', fontSize: size * 0.33,
        fontWeight: 700, color: '#c9a84c', letterSpacing: '-1px'
      }}>F&D</span>
    </div>
  )
}

export default function Sidebar({ session }) {
  const nombre = session?.user?.user_metadata?.nombre || session?.user?.email

  return (
    <aside className="w-64 min-h-screen bg-gray-900 border-r border-gray-800 flex flex-col">
      <div className="px-6 py-6 border-b border-gray-800">
        <div className="flex items-center gap-3">
          <Logo size={42} />
          <div>
            <p style={{fontFamily:'Georgia,serif',letterSpacing:'2px'}} className="font-bold text-white text-sm">F&D PERFUMES</p>
            <p className="text-xs text-gray-500 tracking-widest">SISTEMA DE VENTAS</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {links.map(l => (
          <NavLink key={l.to} to={l.to} end={l.to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm transition-colors ${
                isActive ? 'bg-brand-600 text-white font-medium'
                         : 'text-gray-400 hover:text-gray-100 hover:bg-gray-800'
              }`}>
            <span className="text-base">{l.icon}</span>
            {l.label}
          </NavLink>
        ))}
      </nav>

      <div className="px-3 py-4 border-t border-gray-800">
        <div className="flex items-center gap-3 px-3 py-2 rounded-xl">
          <div className="w-8 h-8 bg-brand-700 rounded-full flex items-center justify-center text-xs font-bold text-white">
            {nombre?.charAt(0)?.toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm text-gray-200 truncate font-medium">{nombre}</p>
            <p className="text-xs text-gray-500 truncate">{session?.user?.email}</p>
          </div>
        </div>
        <button onClick={() => supabase.auth.signOut()}
          className="w-full mt-2 text-left px-4 py-2 text-sm text-gray-500 hover:text-red-400 hover:bg-gray-800 rounded-xl transition-colors">
          Cerrar sesión
        </button>
      </div>
    </aside>
  )
}
