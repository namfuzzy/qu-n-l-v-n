
import React, { useState } from 'react';
import { HashRouter, Routes, Route, Link, useLocation, Navigate } from 'react-router-dom';
import { StoreProvider } from './store';
import Dashboard from './components/Dashboard';
import Calculator from './components/Calculator';
import Analysis from './components/Analysis';
import History from './components/History';
import Settings from './components/Settings';
import ExpertChat from './components/ExpertChat';
import { LayoutDashboard, Calculator as CalcIcon, BrainCircuit, History as HistoryIcon, Settings as SettingsIcon, Menu, X, MessageSquareText } from 'lucide-react';

// Sidebar Component
const Sidebar = ({ mobileOpen, setMobileOpen }: { mobileOpen: boolean, setMobileOpen: (o: boolean) => void }) => {
  const location = useLocation();
  const isActive = (path: string) => location.pathname === path;

  const navItems = [
    { path: '/', label: 'Tổng Quan', icon: LayoutDashboard },
    { path: '/analysis', label: 'Phân Tích AI', icon: BrainCircuit },
    { path: '/chat', label: 'Trợ Lý Chuyên Gia', icon: MessageSquareText },
    { path: '/calculator', label: 'Tính Cược Kelly', icon: CalcIcon },
    { path: '/history', label: 'Lịch Sử', icon: HistoryIcon },
    { path: '/settings', label: 'Cài Đặt', icon: SettingsIcon },
  ];

  return (
    <>
      {/* Mobile Overlay */}
      {mobileOpen && (
        <div 
            className="fixed inset-0 bg-black/50 z-40 lg:hidden"
            onClick={() => setMobileOpen(false)}
        ></div>
      )}
      
      {/* Sidebar */}
      <aside className={`
        fixed top-0 left-0 z-50 h-screen w-64 bg-slate-900 border-r border-slate-800 transition-transform duration-300 ease-in-out
        ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-gradient-to-tr from-cyan-500 to-blue-600 rounded-lg flex items-center justify-center">
                    <BrainCircuit className="text-white w-5 h-5" />
                </div>
                <span className="text-lg font-bold text-white tracking-tight">Quản Lý Vốn AI</span>
            </div>
            <button onClick={() => setMobileOpen(false)} className="lg:hidden text-slate-400">
                <X className="w-6 h-6" />
            </button>
        </div>

        <nav className="p-4 space-y-2">
            {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                    <Link
                        key={item.path}
                        to={item.path}
                        onClick={() => setMobileOpen(false)}
                        className={`
                            flex items-center gap-3 px-4 py-3 rounded-lg transition-all
                            ${active 
                                ? 'bg-cyan-500/10 text-cyan-400 font-semibold border-l-2 border-cyan-500' 
                                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                            }
                        `}
                    >
                        <Icon className="w-5 h-5" />
                        {item.label}
                    </Link>
                );
            })}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 p-6 border-t border-slate-800">
             <div className="text-xs text-slate-600 text-center">
                &copy; 2024 Quản Lý Vốn AI
             </div>
        </div>
      </aside>
    </>
  );
};

// Layout Wrapper
const Layout = ({ children }: { children?: React.ReactNode }) => {
    const [mobileOpen, setMobileOpen] = useState(false);

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100">
            <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
            
            {/* Mobile Header */}
            <div className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-slate-900 border-b border-slate-800 z-30 flex items-center px-4">
                <button onClick={() => setMobileOpen(true)} className="text-white p-2">
                    <Menu className="w-6 h-6" />
                </button>
                <span className="ml-4 font-bold text-lg">Quản Lý Vốn AI</span>
            </div>

            {/* Main Content */}
            <main className="lg:pl-64 pt-20 lg:pt-6 min-h-screen">
                <div className="max-w-7xl mx-auto p-4 md:p-8">
                    {children}
                </div>
            </main>
        </div>
    );
};

const AppContent = () => {
    return (
        <Layout>
            <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/analysis" element={<Analysis />} />
                <Route path="/chat" element={<ExpertChat />} />
                <Route path="/calculator" element={<Calculator />} />
                <Route path="/history" element={<History />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </Layout>
    );
};

const App = () => {
  return (
    <StoreProvider>
      <HashRouter>
        <AppContent />
      </HashRouter>
    </StoreProvider>
  );
};

export default App;
