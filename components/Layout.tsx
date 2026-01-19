
import React from 'react';
import { View, User } from '../types';

interface LayoutProps {
  children: React.ReactNode;
  activeView: View;
  setView: (view: View) => void;
  onboarded: boolean;
  currentUser: User | null;
}

const Layout: React.FC<LayoutProps> = ({ children, activeView, setView, onboarded, currentUser }) => {
  if (!onboarded) return <div className="min-h-screen bg-slate-50">{children}</div>;

  const menuItems = [
    { id: 'dashboard', icon: 'fa-house', label: 'Inicio' },
    { id: 'plan', icon: 'fa-calendar-check', label: 'Plan Diario' },
    { id: 'coach', icon: 'fa-comments', label: 'Entrenador' },
    { id: 'edu', icon: 'fa-book-open', label: 'Educación' },
    { id: 'tracking', icon: 'fa-chart-line', label: 'Progreso' },
    { id: 'support', icon: 'fa-heart', label: 'Apoyo' },
  ] as const;

  const isMaster = currentUser?.role === 'master';

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-slate-50">
      {/* Sidebar - Desktop */}
      <aside className="hidden md:flex flex-col w-64 bg-white border-r border-slate-200">
        <div className="p-6">
          <h1 className="text-xl font-bold text-teal-600 flex items-center gap-2">
            <i className="fa-solid fa-hands-holding-child"></i>
            Vínculo Fuerte
          </h1>
        </div>
        <nav className="flex-1 px-4 space-y-1">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setView(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                activeView === item.id 
                  ? 'bg-teal-50 text-teal-700' 
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <i className={`fa-solid ${item.icon} w-5`}></i>
              {item.label}
            </button>
          ))}
          
          {isMaster && (
            <button
              onClick={() => setView('admin')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-bold transition-colors mt-4 border border-dashed border-indigo-200 ${
                activeView === 'admin' 
                  ? 'bg-indigo-600 text-white shadow-md' 
                  : 'text-indigo-600 hover:bg-indigo-50'
              }`}
            >
              <i className="fa-solid fa-crown w-5"></i>
              Panel Maestro
            </button>
          )}
        </nav>
        <div className="p-4 border-t border-slate-200">
           <button 
             onClick={() => setView('profile')}
             className="w-full flex items-center gap-3 px-4 py-3 text-sm text-slate-500 hover:text-teal-600"
           >
             <i className="fa-solid fa-gear"></i>
             Configuración
           </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="md:hidden bg-white border-b border-slate-200 p-4 flex justify-between items-center">
          <h1 className="text-lg font-bold text-teal-600">Vínculo Fuerte</h1>
          <div className="flex items-center gap-2">
            {isMaster && <i className="fa-solid fa-crown text-indigo-500 text-sm"></i>}
            <button className="text-slate-500"><i className="fa-solid fa-bars text-xl"></i></button>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto p-4 md:p-8">
          <div className="max-w-4xl mx-auto">
            {children}
          </div>
        </div>
      </main>

      {/* Bottom Nav - Mobile */}
      <nav className="md:hidden bg-white border-t border-slate-200 flex justify-around py-2 sticky bottom-0 z-10 overflow-x-auto">
        {menuItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setView(item.id)}
            className={`flex flex-col items-center gap-1 p-2 flex-shrink-0 min-w-[60px] ${
              activeView === item.id ? 'text-teal-600' : 'text-slate-400'
            }`}
          >
            <i className={`fa-solid ${item.icon} text-lg`}></i>
            <span className="text-[10px] font-medium">{item.label}</span>
          </button>
        ))}
        {isMaster && (
          <button
            onClick={() => setView('admin')}
            className={`flex flex-col items-center gap-1 p-2 flex-shrink-0 min-w-[60px] ${
              activeView === 'admin' ? 'text-indigo-600' : 'text-slate-400'
            }`}
          >
            <i className="fa-solid fa-crown text-lg"></i>
            <span className="text-[10px] font-bold">Maestro</span>
          </button>
        )}
      </nav>
    </div>
  );
};

export default Layout;
