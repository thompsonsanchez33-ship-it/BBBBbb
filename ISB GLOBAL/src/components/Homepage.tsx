import { useState } from 'react';
import {
  ArrowRight,
  ArrowLeftRight,
  Globe,
  ShieldCheck,
  Mail,
  Phone,
  MapPin,
  CreditCard,
  Landmark,
  CheckCircle2,
  X,
} from 'lucide-react';
import { CARD_TIERS, CardTierId, CryptoAssetRate, LOAN_OPTIONS } from '../types';
import { LANGUAGES, LanguageCode, useTranslation } from '../i18n/translations';
import { BankLogo } from './BankLogo';
import { ThreeVaultHero } from './ThreeVaultHero';
import { ThreeCardPreview } from './ThreeCardPreview';

interface HomepageProps {
  rates: CryptoAssetRate[];
  onOpenAuth: (mode: 'register' | 'login' | 'forgot') => void;
}

const TESTIMONIALS = [
  {
    name: 'Katarzyna Zielinska',
    role: 'Chief Financial Officer',
    org: 'Baltic Logistics Group · Warsaw, Poland',
    quote:
      'Before moving our treasury to Isbank Global, cross-border EUR and USD supplier settlements took three business days. We now clear international wires from our Warsaw desk in under twenty minutes with itemized PDF receipts.',
  },
  {
    name: 'Stefan Lindemann',
    role: 'Managing Partner',
    org: 'RheinMetallurgic GmbH · Frankfurt am Main, Germany',
    quote:
      'Having both our corporate reserve and digital asset custody visible on one ledger transformed quarterly auditing. Our Frankfurt office relies on the Sovereign Gold card for zero-FX executive travel.',
  },
  {
    name: 'Camille Thibodeaux',
    role: 'Founder & Principal',
    org: 'Crescent Maritime Partners · New Orleans, USA',
    quote:
      'After opening our Premier Multi-Currency account at the New Orleans branch, we funded a 12-month treasury vault at 8.5% APY and cut wire overhead by 42% within six months.',
  },
  {
    name: 'Emre Yildiz',
    role: 'Director of Operations',
    org: 'Anatolia MedTech · Istanbul, Turkey',
    quote:
      'The instant chat desk resolved a SWIFT intermediary routing question in four minutes directly with compliance. Every utility and vendor disbursement carries exact transaction narrations.',
  },
  {
    name: 'Lukas Meyer',
    role: 'Private Wealth Client',
    org: 'Helvetia Precision Instruments · Zurich, Switzerland',
    quote:
      'Inspecting the Obsidian Metal card in 3D before ordering was only the surface—its $100,000 limit and instant freeze controls in the dashboard give complete operational security.',
  },
  {
    name: 'Nadia Al-Mansoor',
    role: 'Venture Partner',
    org: 'Gulf Horizon Capital · Dubai, UAE',
    quote:
      'Swapping USDT into USD working capital and settling partner distributions from a single 12-digit account number eliminated two external brokerage steps for our fund.',
  },
  {
    name: 'Kenji Takahashi',
    role: 'Head of Treasury',
    org: 'Kansai Robotics K.K. · Tokyo, Japan',
    quote:
      'The Crypto-Collateralized Credit Line let us access $250,000 in expansion liquidity at 5.1% APR without liquidating our long-term Bitcoin reserves.',
  },
  {
    name: 'Elena Morales',
    role: 'Export Director',
    org: 'Iberia Solar Systems · Madrid, Spain',
    quote:
      'Full-page Spanish translation made onboarding our Madrid finance team effortless, and downloadable monthly PDF statements plug straight into our statutory filings.',
  },
  {
    name: 'Olivier Laurent',
    role: 'Managing Director',
    org: 'Seine Commercial Advisory · Paris, France',
    quote:
      'Approval took one compliance review cycle and our 12-digit credentials arrived straight in our inbox. The Emerald Virtual card was active the same afternoon for software procurement.',
  },
  {
    name: 'Grace Okafor',
    role: 'Principal Architect',
    org: 'Atlantic Urban Studio · Toronto, Canada',
    quote:
      'Using the Business Expansion Credit facility alongside Flexible Liquid Savings Vaults helped us bridge three international civic contracts with predictable monthly payments.',
  },
];

const BRANCHES = [
  {
    city: 'Warsaw, Poland',
    address: 'ul. Marszałkowska 7/15, 00-380 Warsaw, POLAND',
    role: 'Central & Eastern European Hub',
    image: '/src/assets/images/branch_warsaw_office_1796864731772.jpg',
  },
  {
    city: 'Frankfurt am Main, Germany',
    address: 'Junghofstraße, Frankfurt am Main, Germany',
    role: 'Eurozone Treasury & Clearing Desk',
    image: '/src/assets/images/branch_frankfurt_office_1796864731743.jpg',
  },
  {
    city: 'New Orleans, USA',
    address: 'New Orleans, Louisiana, USA',
    role: 'Americas Private Banking Office',
    image: '/src/assets/images/branch_neworleans_office_1796864731947.jpg',
  },
];

export function Homepage({ rates, onOpenAuth }: HomepageProps) {
  const { lang, setLang, t } = useTranslation();

  // Homepage Crypto Swap Calculator State
  const [swapFrom, setSwapFrom] = useState<'USD' | 'BTC' | 'ETH' | 'SOL' | 'USDT' | 'BNB'>('USD');
  const [swapTo, setSwapTo] = useState<'USD' | 'BTC' | 'ETH' | 'SOL' | 'USDT' | 'BNB'>('BTC');
  const [swapAmount, setSwapAmount] = useState('5000');

  // 3D Card Showcase & Apply State
  const [selectedCardTier, setSelectedCardTier] = useState<CardTierId>('Obsidian Metal');
  const [cardApplyModal, setCardApplyModal] = useState<CardTierId | null>(null);
  const [cardAppName, setCardAppName] = useState('');
  const [cardAppEmail, setCardAppEmail] = useState('');
  const [cardAppAddress, setCardAppAddress] = useState('');
  const [cardAppBusy, setCardAppBusy] = useState(false);
  const [cardAppSuccess, setCardAppSuccess] = useState('');
  const [cardAppError, setCardAppError] = useState('');

  // Loan Calculator & Apply State
  const [selectedLoanId, setSelectedLoanId] = useState(LOAN_OPTIONS[0].id);
  const [loanCalcAmount, setLoanCalcAmount] = useState(50000);
  const [loanCalcMonths, setLoanCalcMonths] = useState(36);
  const [loanApplyOpen, setLoanApplyOpen] = useState(false);
  const [loanAppName, setLoanAppName] = useState('');
  const [loanAppEmail, setLoanAppEmail] = useState('');
  const [loanAppPurpose, setLoanAppPurpose] = useState('');
  const [loanAppBusy, setLoanAppBusy] = useState(false);
  const [loanAppSuccess, setLoanAppSuccess] = useState('');
  const [loanAppError, setLoanAppError] = useState('');

  const priceOf = (sym: string) => {
    if (sym === 'USD') return 1;
    return rates.find((r) => r.symbol === sym)?.priceUsd || 1;
  };

  const parsedSwapAmount = Number(swapAmount) || 0;
  const swapEstimatedOut =
    parsedSwapAmount > 0 ? (parsedSwapAmount * priceOf(swapFrom)) / priceOf(swapTo) : 0;

  const activeLoan = LOAN_OPTIONS.find((l) => l.id === selectedLoanId) || LOAN_OPTIONS[0];
  const monthlyRate = activeLoan.rate / 100 / 12;
  const estimatedEmi =
    (loanCalcAmount * monthlyRate * Math.pow(1 + monthlyRate, loanCalcMonths)) /
    (Math.pow(1 + monthlyRate, loanCalcMonths) - 1);

  const activeCardObj = CARD_TIERS.find((c) => c.id === selectedCardTier) || CARD_TIERS[0];

  const handleCardApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardApplyModal) return;
    setCardAppBusy(true);
    setCardAppError('');
    try {
      const res = await fetch('/api/public/card-apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: cardAppName,
          email: cardAppEmail,
          cardTier: cardApplyModal,
          deliveryAddress: cardAppAddress,
        }),
      });
      const text = await res.text();
      let data: { message?: string; error?: string } = {};
      try {
        data = JSON.parse(text);
      } catch {
        data = { error: `Server returned status ${res.status}.` };
      }
      if (res.ok) {
        setCardAppSuccess(data.message || 'Card application submitted.');
      } else {
        setCardAppError(data.error || 'Could not submit card request.');
      }
    } catch {
      setCardAppError('Connection error submitting card request. Please retry.');
    } finally {
      setCardAppBusy(false);
    }
  };

  const handleLoanApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoanAppBusy(true);
    setLoanAppError('');
    try {
      const res = await fetch('/api/public/loan-apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: loanAppName,
          email: loanAppEmail,
          loanOption: activeLoan.id,
          amount: loanCalcAmount,
          tenureMonths: loanCalcMonths,
          interestRate: activeLoan.rate,
          purpose: loanAppPurpose,
        }),
      });
      const text = await res.text();
      let data: { message?: string; error?: string } = {};
      try {
        data = JSON.parse(text);
      } catch {
        data = { error: `Server returned status ${res.status}.` };
      }
      if (res.ok) {
        setLoanAppSuccess(data.message || 'Loan application submitted.');
      } else {
        setLoanAppError(data.error || 'Could not submit loan application.');
      }
    } catch {
      setLoanAppError('Connection error submitting loan application. Please retry.');
    } finally {
      setLoanAppBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080B10] text-slate-100">
      {/* Three-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#080B10]/95">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="inline-flex items-center gap-2.5 text-lg font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            <BankLogo size={26} />
            <span>{t('brand')}</span>
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a href="#crypto" className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0">
              {t('navServices')}
            </a>
            <a href="#cards" className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0">
              {t('navCards')}
            </a>
            <a href="#loans" className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0">
              {t('navLoans')}
            </a>
            <a href="#offices" className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0">
              {t('navOffices')}
            </a>
            <a href="#testimonials" className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0">
              {t('navTestimonials')}
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <label className="sr-only" htmlFor="lang-select">
              Language
            </label>
            <div className="inline-flex items-center gap-1.5 border border-slate-700 rounded-lg px-2.5 py-1.5 bg-slate-900">
              <Globe className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <select
                id="lang-select"
                value={lang}
                onChange={(e) => setLang(e.target.value as LanguageCode)}
                className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none cursor-pointer"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-slate-900 text-slate-100">
                    {l.native}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-3.5 py-2 text-xs font-medium text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t('signIn')}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              {t('openAccount')}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section with Interactive 3D Banking Scene */}
      <section id="top" className="border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs font-medium text-amber-400 tracking-wide">
              {t('heroKicker')}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.1] [text-wrap:balance]">
              {t('heroTitle')}
            </h1>
            <p className="text-base text-slate-300 leading-relaxed max-w-xl">
              {t('heroSubtitle')}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                {t('heroCtaPrimary')}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="px-5 py-3 rounded-lg border border-slate-700 text-sm font-medium text-slate-200 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                {t('heroCtaSecondary')}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-slate-800/90 text-sm">
              <div>
                <p className="font-mono-tabular text-lg font-semibold text-white">12-Digit</p>
                <p className="text-xs text-slate-400 mt-0.5">Instant IBAN &amp; Account ID</p>
              </div>
              <div>
                <p className="font-mono-tabular text-lg font-semibold text-white">10.4% APY</p>
                <p className="text-xs text-slate-400 mt-0.5">Private Savings Reserves</p>
              </div>
              <div>
                <p className="font-mono-tabular text-lg font-semibold text-white">3 Continents</p>
                <p className="text-xs text-slate-400 mt-0.5">Warsaw · Frankfurt · USA</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#0B1018] overflow-hidden relative">
            <ThreeVaultHero />
            <div className="px-5 py-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400 bg-slate-950/60">
              <span>Interactive 3D Multi-Currency Vault &amp; Metallic Cards</span>
              <span>Move pointer to inspect</span>
            </div>
          </div>
        </div>
      </section>

      {/* Current Crypto Price Adverts & Live Crypto Swap */}
      <section id="crypto" className="py-16 border-b border-slate-800/80 bg-[#0A0E15]">
        <div className="max-w-7xl mx-auto px-6 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-amber-400">01. Digital Asset Markets</p>
              <h2 className="font-display text-3xl font-bold text-white mt-1 [text-wrap:balance]">
                {t('cryptoSectionTitle')}
              </h2>
              <p className="text-sm text-slate-400 mt-2 max-w-2xl">{t('cryptoSectionSub')}</p>
            </div>
            <p className="text-xs text-slate-400 tabular-nums">
              Zero custody spread · Instant USD &amp; Crypto settlement
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Current Crypto Price Adverts Grid */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {rates.map((asset) => {
                const positive = asset.change24h >= 0;
                return (
                  <div
                    key={asset.symbol}
                    className="rounded-xl border border-slate-800 bg-[#0E141E] p-5 flex flex-col justify-between gap-4 hover:border-slate-700 transition-colors"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-xs text-slate-400">{asset.name}</p>
                        <h3 className="font-display text-lg font-semibold text-white mt-0.5">
                          {asset.symbol} / USD
                        </h3>
                      </div>
                      <span
                        className={`text-xs font-mono-tabular font-semibold ${
                          positive ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {positive ? '+' : ''}
                        {asset.change24h.toFixed(2)}% (24h)
                      </span>
                    </div>

                    <div className="flex items-end justify-between pt-2 border-t border-slate-800/80">
                      <div>
                        <p className="text-xs text-slate-500">Live Market Rate</p>
                        <p className="font-mono-tabular text-2xl font-bold text-white mt-0.5">
                          ${asset.priceUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSwapFrom('USD');
                          setSwapTo(asset.symbol === 'XRP' ? 'BTC' : asset.symbol);
                        }}
                        className="px-3.5 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:border-amber-500 hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
                      >
                        Trade {asset.symbol}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Live Crypto Swap Desk */}
            <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0E141E] p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <h3 className="font-display text-lg font-semibold text-white">{t('swapTitle')}</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Real-time conversion preview</p>
                </div>
                <ArrowLeftRight className="w-5 h-5 text-amber-400" />
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">{t('swapFrom')}</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={swapAmount}
                      onChange={(e) => setSwapAmount(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 font-mono-tabular text-base text-white focus:outline-none focus:border-amber-500"
                    />
                    <select
                      value={swapFrom}
                      onChange={(e) => setSwapFrom(e.target.value as typeof swapFrom)}
                      className="px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm font-semibold text-white focus:outline-none focus:border-amber-500"
                    >
                      {['USD', 'BTC', 'ETH', 'SOL', 'USDT', 'BNB'].map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      const prevFrom = swapFrom;
                      setSwapFrom(swapTo);
                      setSwapTo(prevFrom);
                    }}
                    className="p-2 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-amber-400 hover:border-amber-500/60 transition-colors"
                    aria-label="Invert swap assets"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">{t('swapTo')}</label>
                  <div className="flex gap-2">
                    <div className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-800 bg-slate-950 font-mono-tabular text-base text-amber-400 font-semibold">
                      {swapTo === 'USD'
                        ? swapEstimatedOut.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                        : swapEstimatedOut.toFixed(6)}
                    </div>
                    <select
                      value={swapTo}
                      onChange={(e) => setSwapTo(e.target.value as typeof swapTo)}
                      className="px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm font-semibold text-white focus:outline-none focus:border-amber-500"
                    >
                      {['BTC', 'ETH', 'SOL', 'USDT', 'BNB', 'USD'].map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="text-xs text-slate-400 flex items-center justify-between pt-2 border-t border-slate-800">
                  <span>Spot Valuation</span>
                  <span className="font-mono-tabular text-slate-200">
                    ${(parsedSwapAmount * priceOf(swapFrom)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="w-full py-3 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors"
                >
                  {t('swapLoginPrompt')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 3D Credit Cards Section */}
      <section id="cards" className="py-16 border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-6 space-y-10">
          <div>
            <p className="text-xs font-medium text-amber-400">02. Card Issuance Desk</p>
            <h2 className="font-display text-3xl font-bold text-white mt-1 [text-wrap:balance]">
              {t('cardsTitle')}
            </h2>
            <p className="text-sm text-slate-400 mt-2 max-w-2xl">{t('cardsSub')}</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-6 space-y-4">
              {CARD_TIERS.map((card) => {
                const active = card.id === selectedCardTier;
                return (
                  <div
                    key={card.id}
                    onClick={() => setSelectedCardTier(card.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setSelectedCardTier(card.id);
                    }}
                    className={`rounded-xl border p-5 cursor-pointer transition-colors ${
                      active
                        ? 'border-amber-500/80 bg-[#111824]'
                        : 'border-slate-800 bg-[#0C1119] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-display text-lg font-semibold text-white">{card.id}</h3>
                        <p className="text-xs text-slate-400 mt-0.5">{card.tagline}</p>
                      </div>
                      <span className="font-mono-tabular text-sm font-semibold text-amber-400 whitespace-nowrap">
                        Limit {card.limit}
                      </span>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
                      <span>{card.cashback}</span>
                      <span aria-hidden="true">·</span>
                      <span>Fee: {card.annualFee}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedCardTier(card.id);
                          setCardApplyModal(card.id);
                          setCardAppSuccess('');
                        }}
                        className="ml-auto px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                      >
                        {t('applyCardBtn')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-6 space-y-5">
              <ThreeCardPreview
                tier={selectedCardTier}
                holderName={cardAppName || 'ISBANK PRIVATE MEMBER'}
                heightClass="h-[340px]"
              />
              <div className="rounded-xl border border-slate-800 bg-[#0C1119] p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-400">Selected Finish &amp; Architecture</p>
                  <p className="font-display text-base font-semibold text-white mt-0.5">
                    {activeCardObj.id} — {activeCardObj.material}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCardApplyModal(activeCardObj.id);
                    setCardAppSuccess('');
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <CreditCard className="w-4 h-4" />
                  {t('applyCardBtn')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Loan Offers per Option */}
      <section id="loans" className="py-16 border-b border-slate-800/80 bg-[#0A0E15]">
        <div className="max-w-7xl mx-auto px-6 space-y-10">
          <div>
            <p className="text-xs font-medium text-amber-400">03. Structured Financing</p>
            <h2 className="font-display text-3xl font-bold text-white mt-1 [text-wrap:balance]">
              {t('loansTitle')}
            </h2>
            <p className="text-sm text-slate-400 mt-2 max-w-2xl">{t('loansSub')}</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {LOAN_OPTIONS.map((loan) => {
                const selected = loan.id === selectedLoanId;
                return (
                  <div
                    key={loan.id}
                    onClick={() => {
                      setSelectedLoanId(loan.id);
                      if (loanCalcAmount > loan.maxAmount) setLoanCalcAmount(loan.maxAmount);
                      setLoanCalcMonths(loan.termOptions[Math.min(2, loan.termOptions.length - 1)]);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setSelectedLoanId(loan.id);
                    }}
                    className={`rounded-xl border p-5 cursor-pointer transition-colors flex flex-col justify-between ${
                      selected
                        ? 'border-amber-500/80 bg-[#111824]'
                        : 'border-slate-800 bg-[#0E141E] hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-base font-semibold text-white">{loan.id}</h3>
                        <span className="font-mono-tabular text-sm font-bold text-amber-400 whitespace-nowrap">
                          {loan.rate}% APR
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-2 leading-relaxed">{loan.summary}</p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-300">
                      <span>Up to ${loan.maxAmount.toLocaleString()}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedLoanId(loan.id);
                          setLoanApplyOpen(true);
                          setLoanAppSuccess('');
                        }}
                        className="text-amber-400 font-semibold hover:underline"
                      >
                        Select &amp; Apply
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0E141E] p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <p className="text-xs text-amber-400">{activeLoan.id}</p>
                  <h3 className="font-display text-lg font-semibold text-white mt-0.5">
                    Repayment Estimator ({activeLoan.rate}% APR)
                  </h3>
                </div>
                <Landmark className="w-5 h-5 text-amber-400" />
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                    <span>Principal Amount</span>
                    <span className="font-mono-tabular font-semibold text-white">
                      ${loanCalcAmount.toLocaleString()}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5000}
                    max={activeLoan.maxAmount}
                    step={5000}
                    value={loanCalcAmount}
                    onChange={(e) => setLoanCalcAmount(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Repayment Term (Months)</label>
                  <div className="flex flex-wrap gap-2">
                    {activeLoan.termOptions.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setLoanCalcMonths(m)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono-tabular font-medium border transition-colors ${
                          loanCalcMonths === m
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {m} mo
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-950 p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-400">Estimated Monthly Payment</p>
                    <p className="font-mono-tabular text-2xl font-bold text-amber-400 mt-0.5">
                      ${estimatedEmi.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="text-right text-xs text-slate-400">
                    <p>Fixed APR</p>
                    <p className="font-mono-tabular text-slate-200 font-semibold mt-0.5">{activeLoan.rate}%</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setLoanApplyOpen(true);
                    setLoanAppSuccess('');
                  }}
                  className="w-full py-3 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors"
                >
                  {t('applyLoanBtn')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Global Private Salons & Architectural Offices */}
      <section id="offices" className="py-16 border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-6 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
              <div>
                <p className="text-xs font-medium text-amber-400">04. Institutional Footprint</p>
                <h2 className="font-display text-3xl font-bold text-white mt-1 [text-wrap:balance]">
                  {t('officesTitle')}
                </h2>
                <p className="text-sm text-slate-400 mt-2">{t('officesSub')}</p>
              </div>

              <div className="space-y-4 text-sm text-slate-300 border-t border-slate-800 pt-5">
                <div className="flex items-start gap-3">
                  <Phone className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium text-white">Direct Private Desk</p>
                    <p className="font-mono-tabular text-slate-300">+90 533 879 81 54</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium text-white">Institutional Support</p>
                    <p className="text-slate-300">support@isbglobal.online</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium text-white">SWIFT / BIC Clearing</p>
                    <p className="font-mono-tabular text-slate-300">ISBGPLPWXXX</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-xl border border-slate-800 overflow-hidden bg-slate-900">
              <img
                src="/src/assets/images/hero_private_vault_1796864730765.jpg"
                alt="Isbank Global private banking salon interior"
                referrerPolicy="no-referrer"
                className="w-full h-72 lg:h-full object-cover"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {BRANCHES.map((branch) => (
              <div key={branch.city} className="rounded-xl border border-slate-800 bg-[#0C1119] overflow-hidden">
                <div className="h-48 bg-slate-900 overflow-hidden">
                  <img
                    src={branch.image}
                    alt={`${branch.city} Isbank Global office`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5">
                  <p className="text-xs text-amber-400">{branch.role}</p>
                  <h3 className="font-display text-lg font-semibold text-white mt-1">{branch.city}</h3>
                  <p className="flex items-start gap-2 text-xs text-slate-400 mt-2">
                    <MapPin className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                    <span>{branch.address}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 10 Worldwide Testimonies */}
      <section id="testimonials" className="py-16 border-b border-slate-800/80 bg-[#0A0E15]">
        <div className="max-w-7xl mx-auto px-6 space-y-10">
          <div>
            <p className="text-xs font-medium text-amber-400">05. Global Client Proof</p>
            <h2 className="font-display text-3xl font-bold text-white mt-1 [text-wrap:balance]">
              {t('testimonialsTitle')}
            </h2>
            <p className="text-sm text-slate-400 mt-2 max-w-2xl">{t('testimonialsSub')}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {TESTIMONIALS.map((item, index) => (
              <blockquote
                key={item.name}
                className="rounded-xl border border-slate-800 bg-[#0E141E] p-6 flex flex-col justify-between gap-4"
              >
                <p className="text-sm text-slate-200 leading-relaxed">“{item.quote}”</p>
                <footer className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-white">{item.name}</p>
                    <p className="text-xs text-slate-400">
                      {item.role} · {item.org}
                    </p>
                  </div>
                  <span className="font-mono-tabular text-xs text-slate-500">
                    {String(index + 1).padStart(2, '0')}/10
                  </span>
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* Quiet Institutional Footer */}
      <footer className="py-12 bg-[#06080C]">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-white font-display font-semibold">
              <BankLogo size={22} />
              <span>Isbank Global</span>
            </div>
            <p className="text-xs text-slate-400">
              ul. Marszałkowska 7/15, 00-380 Warsaw, POLAND · Junghofstraße, Frankfurt am Main, Germany · New Orleans, Louisiana, USA
            </p>
            <p className="text-xs text-slate-500">
              +90 533 879 81 54 · support@isbglobal.online
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-400">
            <button type="button" onClick={() => onOpenAuth('login')} className="hover:text-white transition-colors">
              {t('signIn')}
            </button>
            <button type="button" onClick={() => onOpenAuth('register')} className="hover:text-white transition-colors">
              {t('openAccount')}
            </button>
          </div>
        </div>
      </footer>

      {/* Homepage Card Apply Modal */}
      {cardApplyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-display text-lg font-semibold text-white">Apply: {cardApplyModal}</h3>
              <button
                type="button"
                onClick={() => setCardApplyModal(null)}
                className="p-1.5 rounded text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {cardAppSuccess ? (
              <div className="py-4 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                <p className="text-sm text-slate-200">{cardAppSuccess}</p>
                <p className="text-xs text-slate-400">Check {cardAppEmail} for your confirmation alert.</p>
                <div className="flex justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setCardApplyModal(null)}
                    className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCardApplySubmit} className="space-y-3">
                {cardAppError && (
                  <div className="rounded-lg border border-red-900/70 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                    {cardAppError}
                  </div>
                )}
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Full Name on Card</label>
                  <input
                    type="text"
                    required
                    value={cardAppName}
                    onChange={(e) => setCardAppName(e.target.value)}
                    placeholder="Full legal name"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={cardAppEmail}
                    onChange={(e) => setCardAppEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Courier Delivery Address</label>
                  <input
                    type="text"
                    required
                    value={cardAppAddress}
                    onChange={(e) => setCardAppAddress(e.target.value)}
                    placeholder="Street, City, Country"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={cardAppBusy}
                  className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400"
                >
                  {cardAppBusy ? 'Submitting...' : `Submit ${cardApplyModal} Request`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Homepage Loan Apply Modal */}
      {loanApplyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#0D121B] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">{activeLoan.id}</h3>
                <p className="text-xs text-slate-400">
                  ${loanCalcAmount.toLocaleString()} · {loanCalcMonths} months · {activeLoan.rate}% APR
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLoanApplyOpen(false)}
                className="p-1.5 rounded text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {loanAppSuccess ? (
              <div className="py-4 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                <p className="text-sm text-slate-200">{loanAppSuccess}</p>
                <p className="text-xs text-slate-400">Check {loanAppEmail} for your confirmation alert.</p>
                <button
                  type="button"
                  onClick={() => setLoanApplyOpen(false)}
                  className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleLoanApplySubmit} className="space-y-3">
                {loanAppError && (
                  <div className="rounded-lg border border-red-900/70 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                    {loanAppError}
                  </div>
                )}
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Applicant Full Name</label>
                  <input
                    type="text"
                    required
                    value={loanAppName}
                    onChange={(e) => setLoanAppName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={loanAppEmail}
                    onChange={(e) => setLoanAppEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Loan Purpose / Narration</label>
                  <input
                    type="text"
                    required
                    value={loanAppPurpose}
                    onChange={(e) => setLoanAppPurpose(e.target.value)}
                    placeholder="e.g. Commercial equipment acquisition"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loanAppBusy}
                  className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400"
                >
                  {loanAppBusy ? 'Submitting...' : 'Submit Loan Application'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
