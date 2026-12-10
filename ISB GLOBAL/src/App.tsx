import { useState, useEffect } from 'react';
import { CryptoAssetRate, UserProfile } from './types';
import { LanguageProvider } from './i18n/translations';
import { Homepage } from './components/Homepage';
import { AuthModals } from './components/AuthModals';
import { UserDashboard } from './components/UserDashboard';
import { AdminPanel } from './components/AdminPanel';

const DEFAULT_RATES: CryptoAssetRate[] = [
  { symbol: 'BTC', name: 'Bitcoin', priceUsd: 96420.5, change24h: 2.84 },
  { symbol: 'ETH', name: 'Ethereum', priceUsd: 3485.2, change24h: 1.92 },
  { symbol: 'SOL', name: 'Solana', priceUsd: 214.65, change24h: 4.35 },
  { symbol: 'USDT', name: 'Tether USD', priceUsd: 1.0, change24h: 0.01 },
  { symbol: 'BNB', name: 'BNB', priceUsd: 694.4, change24h: 1.47 },
  { symbol: 'XRP', name: 'Ripple', priceUsd: 2.38, change24h: -0.64 },
];

function isStandaloneAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  return /^\/admin\/?$/i.test(window.location.pathname);
}

function MainApp() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => isStandaloneAdminPath());
  const [view, setView] = useState<'home' | 'dashboard'>('home');
  const [authModalMode, setAuthModalMode] = useState<'register' | 'login' | 'forgot' | null>(null);

  // Keep auth Bearer token strictly in React memory (never localStorage)
  const [token, setToken] = useState<string>('');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [rates, setRates] = useState<CryptoAssetRate[]>(DEFAULT_RATES);

  useEffect(() => {
    const onPopState = () => {
      setIsAdminRoute(isStandaloneAdminPath());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const fetchRates = async () => {
      try {
        const res = await fetch('/api/crypto/rates');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.rates) && data.rates.length > 0) {
            setRates(data.rates);
          }
        }
      } catch {
        // Keep fallback rates
      }
    };
    fetchRates();
    const id = setInterval(fetchRates, 60_000);
    return () => clearInterval(id);
  }, []);

  const handleLoginSuccess = (newToken: string, loggedUser: UserProfile) => {
    setToken(newToken);
    setUser(loggedUser);
    setView('dashboard');
  };

  const handleSignOut = async () => {
    if (token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setToken('');
    setUser(null);
    setView('home');
  };

  if (isAdminRoute) {
    return (
      <AdminPanel
        onBackHome={() => {
          window.history.pushState({}, '', '/');
          setIsAdminRoute(false);
          setView('home');
        }}
      />
    );
  }

  return (
    <>
      {view === 'dashboard' && token && user ? (
        <UserDashboard
          token={token}
          initialUser={user}
          rates={rates}
          onSignOut={handleSignOut}
        />
      ) : (
        <Homepage
          rates={rates}
          onOpenAuth={(mode) => setAuthModalMode(mode)}
        />
      )}

      <AuthModals
        mode={authModalMode}
        onChangeMode={setAuthModalMode}
        onLoginSuccess={handleLoginSuccess}
      />
    </>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <MainApp />
    </LanguageProvider>
  );
}
