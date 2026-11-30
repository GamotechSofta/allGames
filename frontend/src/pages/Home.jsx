import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { fetchHistory, fetchHeroBanners, fetchGames, resolveAssetUrl } from '../api'
import HeroSection from '../components/HeroSection'
import GamesGrid, { isTournamentGame, TournamentBadge } from '../components/GamesGrid'
import siteLogo from '../assets/logo-123games.png'

function shortId(id) {
  const s = String(id || '')
  if (s.length <= 10) return s
  return `${s.slice(0, 6)}…${s.slice(-4)}`
}

function formatWhen(value) {
  if (!value) return '—'
  try {
    return new Date(value).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return '—'
  }
}

function userInitials(name) {
  const parts = String(name || 'Player')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return String(name || 'PL').slice(0, 2).toUpperCase()
}

function historyKind(row) {
  return String(row?.type || row?.kind || '').toUpperCase()
}

function inferFallbackCategory(game) {
  const haystack = `${game?.id || ''} ${game?.code || ''} ${game?.name || ''}`.toLowerCase()
  if (/teen\s*patti|teenpatti|ak47|muflis|flipper|jhandu/.test(haystack)) return 'Teen Patti'
  if (/rummy/.test(haystack)) return 'Rummy'
  if (/poker|holdem|omaha|razz|pineapple|fivecard/.test(haystack)) return 'Poker'
  if (/crash|aviator|jetx|riksha|bullet|maari|rocket|spaceman|balloon/.test(haystack)) return 'Crash'
  if (/ludo|snake|chess|carrom|dice|board/.test(haystack)) return 'Board'
  return 'Other'
}

function getGameCategoriesList(game) {
  if (Array.isArray(game?.categories) && game.categories.length) {
    const clean = game.categories.map((c) => String(c || '').trim()).filter(Boolean)
    if (clean.length) return clean
  }
  const single = String(game?.category || '').trim()
  if (single) {
    const split = single.split(',').map((c) => c.trim()).filter(Boolean)
    if (split.length) return split
  }
  return [inferFallbackCategory(game)]
}

function computeVipTier(txCount) {
  if (txCount >= 100) return { name: 'Platinum VIP', next: 'Max Tier', pct: 100 }
  if (txCount >= 40) return { name: 'Gold VIP', next: `${100 - txCount} bets to Platinum`, pct: Math.min(100, Math.round(((txCount - 40) / 60) * 100)) }
  if (txCount >= 10) return { name: 'Silver VIP', next: `${40 - txCount} bets to Gold`, pct: Math.min(100, Math.round(((txCount - 10) / 30) * 100)) }
  return { name: 'Bronze Member', next: `${10 - txCount} bets to Silver`, pct: Math.max(10, Math.round((txCount / 10) * 100)) }
}

function makePlayerAvatar({ bg1, bg2, skin, hair, shirt, variant = 0 }) {
  const hairPath =
    variant % 3 === 0
      ? 'M12 18c0-6 5-10 10-10s10 4 10 10v2H12v-2z'
      : variant % 3 === 1
        ? 'M11 21c0-8 4.5-13 11-13s11 5 11 13c-2-3-5-4-11-4s-9 1-11 4z'
        : 'M12 20c0-7 4-11 10-11 5 0 9 3 10 8-2-2-5-3-9-3-5 0-8 2-11 6z'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs><rect width="44" height="44" rx="22" fill="url(#g)"/><path d="M9 44c1.5-8 6.5-12 13-12s11.5 4 13 12z" fill="${shirt}"/><circle cx="22" cy="20" r="8" fill="${skin}"/><path d="${hairPath}" fill="${hair}"/></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

const LIVE_WINNER_SEEDS = [
  { id: 'w1', player: 'Arjun***', game: 'Point Rummy', mult: '14.8x', amount: 14800, avatar: makePlayerAvatar({ bg1: '#1e293b', bg2: '#0f172a', skin: '#e8b89a', hair: '#1c1917', shirt: '#d97706', variant: 0 }) },
  { id: 'w2', player: 'Rohan***', game: 'Teen Patti AK47', mult: '4.2x', amount: 9250, avatar: makePlayerAvatar({ bg1: '#312e81', bg2: '#1e1b4b', skin: '#d49e7a', hair: '#292524', shirt: '#0ea5e9', variant: 2 }) },
  { id: 'w3', player: 'Karan***', game: 'Omaha Poker', mult: '22.4x', amount: 22400, avatar: makePlayerAvatar({ bg1: '#064e3b', bg2: '#022c22', skin: '#f1c7aa', hair: '#0f172a', shirt: '#10b981', variant: 0 }) },
  { id: 'w4', player: 'Priya***', game: 'Pineapple Poker', mult: '3.5x', amount: 6750, avatar: makePlayerAvatar({ bg1: '#4c1d95', bg2: '#2e1065', skin: '#e6b292', hair: '#1e1b4b', shirt: '#ec4899', variant: 1 }) },
  { id: 'w5', player: 'Vikram***', game: 'Bullet Rani', mult: '18.5x', amount: 18500, avatar: makePlayerAvatar({ bg1: '#7c2d12', bg2: '#431407', skin: '#c98e6b', hair: '#18181b', shirt: '#f59e0b', variant: 2 }) },
  { id: 'w6', player: 'Neha***', game: 'Indian Diva', mult: '2.7x', amount: 5400, avatar: makePlayerAvatar({ bg1: '#831843', bg2: '#500724', skin: '#f3ccb2', hair: '#27272a', shirt: '#f43f5e', variant: 1 }) },
  { id: 'w7', player: 'Siddharth***', game: 'Texas Poker', mult: '9.6x', amount: 12400, avatar: makePlayerAvatar({ bg1: '#164e63', bg2: '#083344', skin: '#dba583', hair: '#111827', shirt: '#06b6d4', variant: 0 }) },
  { id: 'w8', player: 'Ananya***', game: 'Maari', mult: '6.4x', amount: 8800, avatar: makePlayerAvatar({ bg1: '#3f6212', bg2: '#1a2e05', skin: '#ecc0a3', hair: '#3f2e21', shirt: '#84cc16', variant: 1 }) },
  { id: 'w9', player: 'Dev***', game: '5 Card Draw', mult: '16.2x', amount: 16200, avatar: makePlayerAvatar({ bg1: '#7f1d1d', bg2: '#450a0a', skin: '#cfa07e', hair: '#09090b', shirt: '#ef4444', variant: 2 }) },
  { id: 'w10', player: 'Meera***', game: 'Runaway', mult: '5.1x', amount: 7300, avatar: makePlayerAvatar({ bg1: '#581c87', bg2: '#3b0764', skin: '#f0c4a6', hair: '#1f2937', shirt: '#a855f7', variant: 1 }) },
  { id: 'w11', player: 'Kabir***', game: 'Royal Ludo', mult: '11.3x', amount: 15900, avatar: makePlayerAvatar({ bg1: '#1e3a8a', bg2: '#172554', skin: '#d89f7c', hair: '#171717', shirt: '#3b82f6', variant: 0 }) },
  { id: 'w12', player: 'Ishaan***', game: 'Teen Patti', mult: '3.9x', amount: 6150, avatar: makePlayerAvatar({ bg1: '#134e4a', bg2: '#042f2e', skin: '#e3b08f', hair: '#262626', shirt: '#14b8a6', variant: 2 }) },
]

function IconHome() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z" />
    </svg>
  )
}

function IconHistory() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12a8 8 0 1 0 2.3-5.7" />
      <path d="M4 5v4h4" />
      <path d="M12 8v5l3 2" />
    </svg>
  )
}

function IconProfile() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 19.5c1.5-3.2 4-4.5 7-4.5s5.5 1.3 7 4.5" />
    </svg>
  )
}

function IconLogout() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 7V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-2" />
      <path d="M15 12H3m0 0 3-3m-3 3 3 3" />
    </svg>
  )
}

function IconRefresh({ spinning, className = 'w-4 h-4' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1.15rem"
      height="1.15rem"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${className} ${spinning ? 'animate-spin' : ''} shrink-0`}
      aria-hidden="true"
    >
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M3 21v-5h5" />
    </svg>
  )
}

function IconCopy() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

function IconCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  )
}

function IconClose() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  )
}

function IconMenu() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  )
}

function IconSearch({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  )
}

function IconGem() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3h12l4 6-10 12L2 9Z" />
      <path d="M2 9h20" />
    </svg>
  )
}

function IconFlame() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2c.5 4-3 6-3 10a4 4 0 0 0 8 0c0-2.5-1.5-4.5-2-6 2.5 1.5 4 4 4 7a7 7 0 1 1-14 0c0-4 3-7.5 7-11Z" />
    </svg>
  )
}

function IconCards() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="5" width="12" height="16" rx="2" />
      <path d="M16 7h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2" />
    </svg>
  )
}

function IconChevronDown() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  )
}

function IconChevronLeft() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  )
}

function IconRoyalArrow({ direction = 'right' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`w-3.5 h-3.5 ${direction === 'left' ? 'rotate-180' : ''}`}
      aria-hidden="true"
    >
      <path
        d="M5 12h12.5m0 0-4.5-4.5M17.5 12 13 16.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="4.5" cy="12" r="1.3" fill="currentColor" />
    </svg>
  )
}

function IconSettings() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  )
}

function IconRoulette() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3.5" />
    </svg>
  )
}

function IconChevronRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  )
}

const NAV = [
  { id: 'lobby', label: 'Lobby', Icon: IconHome },
  { id: 'history', label: 'Bet History', Icon: IconHistory },
  { id: 'wallet', label: 'VIP & Profile', Icon: IconProfile },
]

export default function Home() {
  const { user, loading, logout, refreshBalance } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()

  const [tab, setTab] = useState(() => {
    const fromState = location.state?.tab
    const fromQuery = new URLSearchParams(window.location.search).get('tab')
    const fromStore = sessionStorage.getItem('allgames_tab')
    const allowed = ['lobby', 'games', 'history', 'wallet']
    if (allowed.includes(fromState)) return fromState
    if (allowed.includes(fromQuery)) return fromQuery
    if (allowed.includes(fromStore)) return fromStore
    return 'lobby'
  })

  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarExpanded, setSidebarExpanded] = useState(false)
  const [openCategoryKey, setOpenCategoryKey] = useState('')
  const [history, setHistory] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [banners, setBanners] = useState([])
  const [bannersLoading, setBannersLoading] = useState(false)
  const [activeBannerUrl, setActiveBannerUrl] = useState('')
  const [games, setGames] = useState([])
  const [gamesLoading, setGamesLoading] = useState(false)
  const [gamesError, setGamesError] = useState('')
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [toastMessage, setToastMessage] = useState('')
  const [copiedId, setCopiedId] = useState('')
  const [historyFilter, setHistoryFilter] = useState('all')
  const [activeCategory, setActiveCategory] = useState('all')
  const [allGamesQuery, setAllGamesQuery] = useState('')
  const recTrackRef = useRef(null)
  const [recScrollState, setRecScrollState] = useState({ canLeft: false, canRight: false })
  const gamesGridRef = useRef(null)

  const userId = user?.id || user?.playerId

  useEffect(() => {
    sessionStorage.setItem('allgames_tab', tab)
  }, [tab])

  useEffect(() => {
    const fromState = location.state?.tab
    const fromQuery = searchParams.get('tab')
    const allowed = ['lobby', 'games', 'history', 'wallet']
    if (allowed.includes(fromState)) {
      setTab(fromState)
      navigate(location.pathname, { replace: true, state: {} })
      return
    }
    if (allowed.includes(fromQuery)) {
      setTab(fromQuery)
      const next = new URLSearchParams(searchParams)
      next.delete('tab')
      setSearchParams(next, { replace: true })
    }
  }, [location.state, location.pathname, searchParams, navigate, setSearchParams])

  function showToast(msg) {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(''), 3500)
  }

  function copyText(text, label = 'Copied') {
    if (!text) return
    navigator.clipboard?.writeText(String(text)).then(() => {
      setCopiedId(text)
      showToast(`${label} copied to clipboard!`)
      setTimeout(() => setCopiedId(''), 2000)
    })
  }

  const moneyHistory = useMemo(() => history, [history])
  const vip = useMemo(() => computeVipTier(history.length), [history.length])

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'credits') {
      return moneyHistory.filter((r) => ['CREDIT', 'WIN'].includes(historyKind(r)))
    }
    if (historyFilter === 'debits') {
      return moneyHistory.filter((r) => ['DEBIT', 'BET'].includes(historyKind(r)))
    }
    return moneyHistory
  }, [moneyHistory, historyFilter])

  const liveWinners = useMemo(() => {
    const findThumb = (gameLabel) => {
      const needle = String(gameLabel || '').toLowerCase()
      if (!needle || !Array.isArray(games)) return ''
      const matched = games.find((g) => {
        if (!g) return false
        const hay = `${g.name || ''} ${g.code || ''} ${g.id || ''} ${g.slug || ''}`.toLowerCase()
        return hay.includes(needle)
      })
      return matched?.thumbnail ? resolveAssetUrl(matched.thumbnail) : ''
    }

    const realWins = moneyHistory
      .filter((r) => ['CREDIT', 'WIN'].includes(historyKind(r)) && Number(r.amount) > 0)
      .slice(0, 6)
      .map((r, idx) => ({
        id: `real-${r.id || r.transactionId || idx}`,
        player: user?.username ? `${String(user.username).slice(0, 3)}***` : 'You',
        game: r.gameId || 'Casino Win',
        mult: 'WIN',
        amount: Math.abs(Number(r.amount) || 0),
      }))

    const base = [...realWins, ...LIVE_WINNER_SEEDS].map((w) => ({
      ...w,
      thumb: w.avatar || findThumb(w.game),
    }))
    return [...base, ...base]
  }, [moneyHistory, user?.username, games])

  function loadGames() {
    setGamesLoading(true)
    setGamesError('')
    return fetchGames()
      .then((res) => setGames(res.data || []))
      .catch((err) => {
        setGames([])
        setGamesError(err.message || 'Failed to load games')
      })
      .finally(() => setGamesLoading(false))
  }

  useEffect(() => {
    if (!userId) return
    refreshBalance().catch(() => { })
    fetchHistory(40)
      .then((res) => setHistory(res.data?.feed || res.data?.transactions || []))
      .catch(() => { })
    setBannersLoading(true)
    fetchHeroBanners()
      .then((res) => setBanners(res.data || []))
      .catch(() => setBanners([]))
      .finally(() => setBannersLoading(false))
    loadGames()
  }, [userId, refreshBalance])

  useEffect(() => {
    if (!userId || tab !== 'history') return
    let cancelled = false
    setHistoryLoading(true)
    fetchHistory(60)
      .then((res) => {
        if (!cancelled) setHistory(res.data?.feed || res.data?.transactions || [])
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Failed to load history')
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [userId, tab])

  useEffect(() => {
    if (!userId) return undefined
    const onFocus = () => {
      refreshBalance().catch(() => { })
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') onFocus()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId, refreshBalance])

  useEffect(() => {
    if (!menuOpen) return undefined
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [menuOpen])

  const recommendedGames = useMemo(() => {
    const active = (Array.isArray(games) ? games : []).filter((g) => g && !g.maintenanceMode)
    if (active.length <= 1) return active

    const matchers = [
      /runaway|run\s*away|runway/i,
      /point[s]?\s*rummy|rummy\s*point/i,
      /omaha/i,
      /ludo/i,
      /5\s*card[s]?|five\s*card[s]?|fivecard/i,
      /indian\s*diva|indiandiva/i,
      /pineapple/i,
      /ak\s*47|ak47/i,
      /teen\s*patti\s*classic|teenpatti\s*classic|classic\s*teen\s*patti/i,
      /bullet\s*rani|bulletrani/i,
      /maari/i,
    ]

    const picked = []
    const usedIds = new Set()
    for (const pattern of matchers) {
      const match = active.find((g) => {
        const key = String(g.id || g.code || g.slug || g.name || '')
        if (usedIds.has(key)) return false
        const haystack = `${g.name || ''} ${g.code || ''} ${g.id || ''} ${g.slug || ''}`
        return pattern.test(haystack)
      })
      if (match) {
        usedIds.add(String(match.id || match.code || match.slug || match.name || ''))
        picked.push(match)
      }
    }

    return picked.length > 0 ? picked : active.slice(0, 8)
  }, [games])

  const ludoGame = useMemo(() => {
    const active = (Array.isArray(games) ? games : []).filter((g) => g && !g.maintenanceMode)
    return active.find((g) => /ludo/i.test(`${g.name || ''} ${g.code || ''} ${g.id || ''} ${g.slug || ''}`)) || null
  }, [games])

  const lobbyCategories = useMemo(() => {
    const map = new Map()
    for (const game of Array.isArray(games) ? games : []) {
      if (!game) continue
      for (const label of getGameCategoriesList(game)) {
        const key = label.toLowerCase()
        if (!map.has(key)) map.set(key, { id: key, label })
      }
    }
    if (!map.size) return []
    return [{ id: 'all', label: 'All Games' }, ...map.values()]
  }, [games])

  const groupedGamesByCategory = useMemo(() => {
    const map = new Map()
    for (const game of Array.isArray(games) ? games : []) {
      if (!game) continue
      const cats = getGameCategoriesList(game)
      const primary = cats[0] || 'Other'
      const key = primary.toLowerCase()
      if (!map.has(key)) {
        map.set(key, { id: key, label: primary, games: [] })
      }
      map.get(key).games.push(game)
    }
    return Array.from(map.values())
  }, [games])

  const updateRecScrollState = useCallback(() => {
    const el = recTrackRef.current
    if (!el) return
    const canLeft = el.scrollLeft > 4
    const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
    setRecScrollState((prev) =>
      prev.canLeft === canLeft && prev.canRight === canRight ? prev : { canLeft, canRight },
    )
  }, [])

  useEffect(() => {
    if (loading || !user || tab !== 'lobby') return undefined
    const raf = requestAnimationFrame(updateRecScrollState)
    window.addEventListener('resize', updateRecScrollState)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', updateRecScrollState)
    }
  }, [loading, user, tab, recommendedGames, updateRecScrollState])

  if (loading) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-[var(--bg)]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-[var(--gold)] border-t-transparent rounded-full animate-spin" />
          <p className="font-display text-sm tracking-[0.2em] text-[var(--gold)]">LOADING…</p>
        </div>
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  async function onRefresh() {
    setRefreshing(true)
    setError('')
    try {
      await refreshBalance()
      const [historyRes, bannersRes, gamesRes] = await Promise.all([
        fetchHistory(60),
        fetchHeroBanners().catch(() => ({ data: banners })),
        fetchGames().catch(() => ({ data: games })),
      ])
      setHistory(historyRes.data?.feed || historyRes.data?.transactions || [])
      setBanners(bannersRes.data || [])
      setGames(gamesRes.data || [])
      showToast('Wallet balance refreshed!')
    } catch (err) {
      setError(err.message || 'Refresh failed')
    } finally {
      setRefreshing(false)
    }
  }

  function selectTab(id) {
    setError('')
    setTab(id)
    setMenuOpen(false)
  }

  const showLobby = tab === 'lobby'
  const showGamesPage = tab === 'games'
  const showHistory = tab === 'history'
  const showWallet = tab === 'wallet'

  function launchSelectedGame(game) {
    if (!game) return
    const gid = game.id || game.code || game.slug || 'game'
    navigate(`/play/${encodeURIComponent(gid)}`, {
      state: { game },
    })
  }

  function scrollRecommended(dir) {
    const el = recTrackRef.current
    if (!el) return
    el.scrollBy({ left: dir * 320, behavior: 'smooth' })
  }

  function jumpToGamesSection() {
    selectTab('lobby')
    requestAnimationFrame(() => {
      gamesGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  return (
    <div
      className={`dash text-[var(--text)] ${menuOpen ? 'menu-open' : ''} ${sidebarExpanded ? 'sidebar-expanded' : ''
        }`}
    >
      {toastMessage ? (
        <div className="toast-bubble" role="status">
          <span>{toastMessage}</span>
        </div>
      ) : null}

      <button
        type="button"
        className="nav-backdrop"
        aria-label="Close menu"
        onClick={() => setMenuOpen(false)}
      />

      <aside
        className="dash-sidebar"
        onMouseEnter={() => {
          if (window.innerWidth > 768) setSidebarExpanded(true)
        }}
        onMouseLeave={() => {
          if (window.innerWidth > 768) setSidebarExpanded(false)
        }}
      >
        <div className="dash-brand">
          <button
            type="button"
            aria-label="Open All Games"
            title="All Games"
            onClick={() => {
              selectTab('games')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="inline-flex items-center gap-2.5 bg-transparent border-0 p-0 cursor-pointer"
          >
            <span
              className={`font-display text-sm font-extrabold tracking-widest text-white ${sidebarExpanded ? 'inline' : 'inline md:hidden'
                }`}
            >
              123GAMES
            </span>
            <span className="rail-logo-badge">PLAY</span>
          </button>

          <button
            type="button"
            className="menu-close-btn"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          >
            <IconClose />
          </button>

          <button
            type="button"
            className="rail-expand-btn hidden md:grid place-items-center w-7 h-7 rounded-lg border border-white/10 bg-white/5 text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            title={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            onClick={() => setSidebarExpanded((v) => !v)}
          >
            {sidebarExpanded ? <IconChevronLeft /> : <IconChevronRight />}
          </button>
        </div>

        <nav className="nav-list" aria-label="Main">
          <button
            type="button"
            title="Home"
            className={`nav-item ${tab === 'lobby' ? 'is-active' : ''}`}
            onClick={() => selectTab('lobby')}
          >
            <IconGem />
            <span className="nav-item-label">Home</span>
          </button>

          <button
            type="button"
            title="Search"
            className="nav-item"
            onClick={jumpToGamesSection}
          >
            <IconSearch />
            <span className="nav-item-label">Search</span>
          </button>

          <div className="nav-section-label">Categories</div>

          {groupedGamesByCategory.map((group) => {
            const isOpen = openCategoryKey === group.id
            const CatIcon =
              group.id.includes('crash')
                ? IconFlame
                : group.id.includes('poker') || group.id.includes('rummy') || group.id.includes('teen')
                  ? IconCards
                  : IconRoulette

            return (
              <div key={group.id} className="nav-group">
                <button
                  type="button"
                  title={group.label}
                  className={`nav-item ${isOpen ? 'is-active' : ''}`}
                  aria-expanded={isOpen}
                  onClick={() => {
                    setActiveCategory(group.id)
                    if (!sidebarExpanded && !menuOpen) {
                      setSidebarExpanded(true)
                      setOpenCategoryKey(group.id)
                    } else {
                      setOpenCategoryKey((prev) => (prev === group.id ? '' : group.id))
                    }
                  }}
                >
                  <CatIcon />
                  <span className="nav-item-label">{group.label}</span>
                  <span className={`nav-chevron ${isOpen ? 'is-open' : ''}`}>
                    <IconChevronDown />
                  </span>
                </button>

                {isOpen ? (
                  <div className="nav-sublist" role="region" aria-label={`${group.label} games`}>
                    {group.games.map((g) => (
                      <button
                        key={g.id || g.code || g.slug || g.name}
                        type="button"
                        className="nav-subitem"
                        title={g.name || g.code}
                        onClick={() => {
                          setMenuOpen(false)
                          launchSelectedGame(g)
                        }}
                      >
                        {g.name || g.code || 'Game'}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            )
          })}

          <div className="my-2 h-px w-full bg-white/10" />

          <button
            type="button"
            title="Bet History"
            className={`nav-item ${tab === 'history' ? 'is-active' : ''}`}
            onClick={() => selectTab('history')}
          >
            <IconHistory />
            <span className={`nav-item-label ${sidebarExpanded || menuOpen ? 'flex-1 text-left' : ''}`}>Bet History</span>
            {sidebarExpanded || menuOpen ? (
              <span className="text-orange-400">
                <IconChevronRight />
              </span>
            ) : null}
          </button>

          <button
            type="button"
            title="Settings &amp; Profile"
            className={`nav-item ${tab === 'wallet' ? 'is-active' : ''}`}
            onClick={() => selectTab('wallet')}
          >
            <IconSettings />
            <span className="nav-item-label">Settings</span>
          </button>
        </nav>

        <div className="sidebar-footer w-full flex flex-col items-center gap-2">
          <button
            type="button"
            title="Sign Out"
            className="nav-item text-rose-300 hover:bg-rose-500/15 hover:text-rose-200"
            onClick={() => {
              setMenuOpen(false)
              logout()
            }}
          >
            <IconLogout />
            <span className="nav-item-label">Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="dash-content">
        <div className="mobile-topbar">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              to="/"
              aria-label="123Games Home"
              onClick={() => {
                selectTab('lobby')
                window.scrollTo({ top: 0 })
              }}
              className="inline-flex items-center"
            >
              <img src={siteLogo} alt="123Games" className="site-logo site-logo-sm" />
            </Link>
          </div>
          <div className="mobile-topbar-right">
            <div className="mobile-wallet-pill">
              <button
                type="button"
                onClick={() => selectTab('wallet')}
                className="font-display text-xs font-extrabold tracking-wide text-amber-300"
              >
                ₹ {Number(user.balance ?? 0).toLocaleString('en-IN')}
              </button>
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="Refresh Balance"
                className="text-white/70 hover:text-white p-0.5"
              >
                <IconRefresh spinning={refreshing} className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              className="hamburger-btn"
              aria-label="Open menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <IconMenu />
            </button>
          </div>
        </div>

        <div className="floating-topbar">
          <div className="floating-wallet-pill">
            <button
              type="button"
              onClick={() => selectTab('wallet')}
              className="flex items-center gap-2 pr-1 text-xs font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer"
              title="View Profile"
            >
              <span className="floating-avatar-badge">
                {userInitials(user.username)}
              </span>
              <span className="max-w-[7rem] truncate">{user.username || 'Player'}</span>
            </button>

            <span className="floating-pill-divider" aria-hidden="true" />

            <button
              type="button"
              onClick={() => selectTab('wallet')}
              className="flex items-center gap-1.5 font-display text-sm font-bold tracking-wide text-white hover:text-slate-200 transition-colors cursor-pointer tabular-nums"
              title="Wallet Balance"
            >
              <span>₹{Number(user.balance ?? 0).toLocaleString('en-IN')}</span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              title="Refresh Balance"
              aria-label="Refresh Balance"
              className="floating-refresh-btn"
            >
              <IconRefresh spinning={refreshing} className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className={`dash-body dash-body-single ${showLobby ? 'dash-body-lobby' : ''}`}>
          <section className="min-w-0 space-y-4">
            {error ? (
              <div className={showLobby ? 'lobby-inner pt-3' : ''}>
                <p className="rounded-xl border border-[var(--danger)]/35 bg-[var(--danger)]/10 px-4 py-3 text-sm font-semibold text-[#fecdd3]">
                  {error}
                </p>
              </div>
            ) : null}

            {showLobby ? (
              <div className="relative overflow-x-clip">
                {activeBannerUrl ? (
                  <div
                    className="hero-ambient-backdrop"
                    style={{ backgroundImage: `url(${activeBannerUrl})` }}
                    aria-hidden="true"
                  />
                ) : null}
                <HeroSection
                  banners={banners}
                  loading={bannersLoading}
                  onActiveBannerChange={setActiveBannerUrl}
                  onPlayFeatured={(slide) => {
                    const targetId = String(slide?.gameId || '').toLowerCase()
                    const targetName = String(slide?.gameName || '').toLowerCase()
                    const linkedGame =
                      (targetId || targetName) &&
                      games.find((g) => {
                        if (!g || g.maintenanceMode) return false
                        const gid = String(g.id || g.code || g.slug || '').toLowerCase()
                        const gname = String(g.name || '').toLowerCase()
                        return (targetId && gid === targetId) || (targetName && gname.includes(targetName))
                      })
                    if (linkedGame) launchSelectedGame(linkedGame)
                    else if (ludoGame) launchSelectedGame(ludoGame)
                    else if (recommendedGames[0]) launchSelectedGame(recommendedGames[0])
                    else jumpToGamesSection()
                  }}
                />

                <div className="lobby-inner relative z-10 space-y-6">
                  {recommendedGames.length > 0 ? (
                    <section className="relative z-10 -mt-10 sm:-mt-14" aria-label="Recommended Games">
                      <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-4 mb-3.5">
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span
                            className="w-[3px] h-7 rounded-full bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 shadow-[0_0_12px_rgba(251,191,36,0.45)]"
                            aria-hidden="true"
                          />
                          <div className="flex flex-col leading-none">
                            <span className="text-[0.6rem] font-bold uppercase tracking-[0.22em] text-amber-300/85 mb-1">
                              Curated Picks
                            </span>
                            <h2 className="font-display text-base sm:text-xl font-extrabold uppercase tracking-[0.06em] bg-gradient-to-r from-white via-slate-100 to-amber-100 bg-clip-text text-transparent m-0">
                              Recommended Games
                            </h2>
                          </div>
                        </div>

                        {lobbyCategories.length > 0 ? (
                          <div
                            className="games-category-bar lg:justify-end ml-auto min-w-0 max-w-full"
                            role="tablist"
                            aria-label="Game categories"
                          >
                            {lobbyCategories.map((cat) => {
                              const isActive = activeCategory === cat.id
                              return (
                                <button
                                  key={cat.id}
                                  type="button"
                                  role="tab"
                                  aria-selected={isActive}
                                  className={`games-cat-pill ${isActive ? 'is-active' : ''}`}
                                  onClick={() => {
                                    setActiveCategory(cat.id)
                                    gamesGridRef.current?.scrollIntoView({
                                      behavior: 'smooth',
                                      block: 'nearest',
                                    })
                                  }}
                                >
                                  <span>{cat.label}</span>
                                </button>
                              )
                            })}
                          </div>
                        ) : null}
                      </div>

                      <div className="relative group">
                        {recScrollState.canLeft ? (
                          <button
                            type="button"
                            onClick={() => scrollRecommended(-1)}
                            aria-label="Scroll recommended left"
                            className="hidden sm:grid place-items-center absolute -left-3.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-[9px] rotate-45 border border-amber-400/45 bg-gradient-to-br from-[#1c2538] via-[#101624] to-[#080b12] text-amber-200 shadow-[inset_0_1px_0_rgba(254,240,138,0.28),0_6px_18px_rgba(0,0,0,0.8)] hover:border-amber-300/85 hover:text-amber-100 hover:shadow-[inset_0_1px_0_rgba(254,240,138,0.45),0_0_20px_rgba(251,191,36,0.32)] transition-all duration-200 cursor-pointer"
                          >
                            <span className="-rotate-45 grid place-items-center">
                              <IconRoyalArrow direction="left" />
                            </span>
                          </button>
                        ) : null}

                        <div
                          ref={recTrackRef}
                          onScroll={updateRecScrollState}
                          className="flex gap-3 overflow-x-auto pb-2 pr-2 scroll-smooth"
                          style={{ scrollbarWidth: 'none' }}
                        >
                          {recommendedGames.map((game) => (
                            <button
                              key={`rec-${game.id || game.code || game.slug}`}
                              type="button"
                              aria-label={game.name}
                              title={game.name}
                              onClick={() => launchSelectedGame(game)}
                              className="group/card games-card relative flex-none w-[10.5rem] sm:w-[13.5rem] aspect-[16/10] rounded-xl overflow-visible border border-white/12 bg-[var(--panel)] shadow-lg text-left cursor-pointer"
                            >
                              <div className="games-thumb-wrap w-full h-full rounded-xl overflow-hidden">
                                {game.thumbnail ? (
                                  <img
                                    src={resolveAssetUrl(game.thumbnail)}
                                    alt={game.name}
                                    className="games-thumb w-full h-full object-cover"
                                    loading="lazy"
                                    onError={(e) => {
                                      if (game.defaultThumbnail && e.currentTarget.src !== game.defaultThumbnail) {
                                        e.currentTarget.src = game.defaultThumbnail
                                      }
                                    }}
                                  />
                                ) : (
                                  <div className="w-full h-full grid place-items-center bg-gradient-to-br from-slate-800 to-slate-950 p-2 text-center font-display text-sm font-bold text-white">
                                    {game.name}
                                  </div>
                                )}
                              </div>
                              {isTournamentGame(game) ? <TournamentBadge /> : null}
                            </button>
                          ))}
                        </div>

                        {recScrollState.canRight ? (
                          <button
                            type="button"
                            onClick={() => scrollRecommended(1)}
                            aria-label="Scroll recommended right"
                            className="hidden sm:grid place-items-center absolute -right-3.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-[9px] rotate-45 border border-amber-400/45 bg-gradient-to-br from-[#1c2538] via-[#101624] to-[#080b12] text-amber-200 shadow-[inset_0_1px_0_rgba(254,240,138,0.28),0_6px_18px_rgba(0,0,0,0.8)] hover:border-amber-300/85 hover:text-amber-100 hover:shadow-[inset_0_1px_0_rgba(254,240,138,0.45),0_0_20px_rgba(251,191,36,0.32)] transition-all duration-200 cursor-pointer"
                          >
                            <span className="-rotate-45 grid place-items-center">
                              <IconRoyalArrow direction="right" />
                            </span>
                          </button>
                        ) : null}
                      </div>
                    </section>
                  ) : null}

                  <section className="winners-bar" aria-label="Live Winners">
                    <div className="winners-bar-anchor">
                      <span className="winners-live-dot" aria-hidden="true" />
                      <div className="winners-anchor-copy">
                        <span className="winners-kicker">Real-Time</span>
                        <h3 className="winners-title">Live Wins</h3>
                      </div>
                    </div>
                    <div className="winners-marquee-wrap">
                      <div className="winners-track">
                        {liveWinners.map((win, idx) => {
                          const isJackpot = win.amount >= 15000
                          return (
                            <div
                              key={`${win.id}-${idx}`}
                              className={`winner-card ${isJackpot ? 'is-jackpot-card' : ''}`}
                            >
                              <div className="winner-thumb-wrap">
                                {win.thumb ? (
                                  <img src={win.thumb} alt="" className="winner-thumb" loading="lazy" />
                                ) : (
                                  <span className="winner-thumb-fallback" aria-hidden="true">
                                    {userInitials(win.game)}
                                  </span>
                                )}
                              </div>
                              <div className="winner-meta">
                                <span className="winner-player">{win.player}</span>
                                <span className="winner-game">
                                  {win.game} <span aria-hidden="true">·</span> {win.mult}
                                </span>
                              </div>
                              <span className={`winner-payout ${isJackpot ? 'is-jackpot' : ''}`}>
                                +₹{Number(win.amount).toLocaleString('en-IN')}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </section>

                  <div ref={gamesGridRef}>
                    <GamesGrid
                      games={games}
                      loading={gamesLoading}
                      error={gamesError}
                      onRetry={loadGames}
                      onPlay={launchSelectedGame}
                      activeCategory={activeCategory}
                      onCategoryChange={setActiveCategory}
                      hideCategoryBar={recommendedGames.length > 0}
                    />
                  </div>
                </div>
              </div>
            ) : null}

            {showGamesPage ? (
              <div className="space-y-6 pt-2 md:pt-14">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-2xl font-bold tracking-wide text-white m-0">
                      All Games
                    </h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">
                      Browse all {games.length} games organized by category
                    </p>
                  </div>
                  <div className="games-search-wrap" style={{ marginBottom: 0 }}>
                    <IconSearch className="games-search-icon" />
                    <input
                      type="search"
                      value={allGamesQuery}
                      onChange={(e) => setAllGamesQuery(e.target.value)}
                      placeholder="Search any game…"
                      aria-label="Search all games"
                      className="games-search-input"
                    />
                  </div>
                </div>

                {lobbyCategories.length > 0 ? (
                  <div className="games-category-bar border-b border-white/10" role="tablist" aria-label="Filter all games by category">
                    {lobbyCategories.map((cat) => {
                      const isActive = activeCategory === cat.id
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          className={`games-cat-pill ${isActive ? 'is-active' : ''}`}
                          onClick={() => setActiveCategory(cat.id)}
                        >
                          <span>{cat.label}</span>
                        </button>
                      )
                    })}
                  </div>
                ) : null}

                {groupedGamesByCategory
                  .filter((group) => activeCategory === 'all' || group.id === activeCategory)
                  .map((group) => {
                    const q = allGamesQuery.trim().toLowerCase()
                    const visibleGames = q
                      ? group.games.filter((g) =>
                        `${g.name || ''} ${g.code || ''}`.toLowerCase().includes(q),
                      )
                      : group.games
                    if (!visibleGames.length) return null
                    return (
                      <section key={group.id} className="space-y-3" aria-label={group.label}>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-lg font-bold tracking-wide text-white m-0">
                            {group.label}
                          </h3>
                          <span className="text-xs font-semibold text-amber-300/90">
                            {visibleGames.length} {visibleGames.length === 1 ? 'Game' : 'Games'}
                          </span>
                        </div>
                        <div className="games-grid">
                          {visibleGames.map((g) => {
                            const thumbUrl = resolveAssetUrl(g.thumbnail)
                            return (
                              <article key={g.id || g.code || g.slug || g.name} className="games-card">
                                <button
                                  type="button"
                                  className="games-card-link"
                                  aria-label={`Play ${g.name}`}
                                  title={g.name}
                                  onClick={() => launchSelectedGame(g)}
                                >
                                  <div className="games-thumb-wrap">
                                    {thumbUrl ? (
                                      <img
                                        src={thumbUrl}
                                        alt={g.name}
                                        className="games-thumb"
                                        loading="lazy"
                                        onError={(e) => {
                                          if (g.defaultThumbnail && e.currentTarget.src !== g.defaultThumbnail) {
                                            e.currentTarget.src = g.defaultThumbnail
                                          }
                                        }}
                                      />
                                    ) : (
                                      <div className="games-thumb-fallback">
                                        <span className="games-thumb-fallback-name">{g.name || 'Game'}</span>
                                      </div>
                                    )}
                                  </div>
                                </button>
                                {isTournamentGame(g) ? <TournamentBadge /> : null}
                              </article>
                            )
                          })}
                        </div>
                      </section>
                    )
                  })}
              </div>
            ) : null}

            {showHistory ? (
              <div>
                <div className="mb-4">
                  <h2 className="font-display text-2xl font-bold tracking-[0.06em]">
                    Wallet History
                  </h2>
                  <p className="mt-1 text-sm font-semibold text-[var(--muted)]">
                    Credits, debits, and balance changes
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                  <div className="p-4 rounded-xl border border-white/10 bg-[var(--panel)]">
                    <p className="text-[0.65rem] font-bold uppercase tracking-wider text-[var(--muted)]">
                      Total Credits
                    </p>
                    <p className="font-display text-xl font-bold text-emerald-400 mt-1">
                      ₹
                      {moneyHistory
                        .filter((r) => ['CREDIT', 'WIN'].includes(historyKind(r)))
                        .reduce((acc, r) => acc + (Number(r.amount) || 0), 0)
                        .toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl border border-white/10 bg-[var(--panel)]">
                    <p className="text-[0.65rem] font-bold uppercase tracking-wider text-[var(--muted)]">
                      Total Debits
                    </p>
                    <p className="font-display text-xl font-bold text-rose-400 mt-1">
                      ₹
                      {moneyHistory
                        .filter((r) => ['DEBIT', 'BET'].includes(historyKind(r)))
                        .reduce((acc, r) => acc + Math.abs(Number(r.amount) || 0), 0)
                        .toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl border border-white/10 bg-[var(--panel)]">
                    <p className="text-[0.65rem] font-bold uppercase tracking-wider text-[var(--muted)]">
                      Wallet Balance
                    </p>
                    <p className="font-display text-xl font-bold text-amber-400 mt-1">
                      ₹{Number(user.balance ?? 0).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                <div className="history-tabs" role="tablist" aria-label="Filter wallet history">
                  {[
                    { id: 'all', label: 'All Activity', count: moneyHistory.length },
                    {
                      id: 'credits',
                      label: 'Credits / Wins',
                      count: moneyHistory.filter((r) => ['CREDIT', 'WIN'].includes(historyKind(r))).length,
                    },
                    {
                      id: 'debits',
                      label: 'Debits / Bets',
                      count: moneyHistory.filter((r) => ['DEBIT', 'BET'].includes(historyKind(r))).length,
                    },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={historyFilter === item.id}
                      className={`history-tab ${historyFilter === item.id ? 'is-active' : ''}`}
                      onClick={() => setHistoryFilter(item.id)}
                    >
                      <span>{item.label}</span>
                      <span className="history-tab-count">{item.count}</span>
                    </button>
                  ))}
                </div>

                <div className="history-panel">
                  {historyLoading ? (
                    <div className="py-16 text-center">
                      <div className="w-8 h-8 border-3 border-amber-400 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                      <p className="font-display text-xs tracking-widest text-[var(--muted)]">
                        LOADING HISTORY…
                      </p>
                    </div>
                  ) : !filteredHistory.length ? (
                    <div className="px-5 py-14 text-center">
                      <p className="font-display text-sm tracking-[0.2em] text-[var(--muted)]">
                        NO WALLET ACTIVITY YET
                      </p>
                    </div>
                  ) : (
                    filteredHistory.map((row) => {
                      const type = historyKind(row)
                      const isDebit = type === 'DEBIT' || type === 'BET'
                      const isCredit = type === 'CREDIT' || type === 'WIN'
                      const label = isDebit ? 'DEBIT' : isCredit ? 'CREDIT' : type || 'TX'
                      const amount = Math.abs(Number(row.amount) || 0)
                      const targetId = row.transactionId || row.roundId

                      return (
                        <div key={`${label}-${row.id || row.transactionId}`} className="history-row">
                          <span
                            className={`history-badge ${isDebit ? 'bet' : isCredit ? 'win' : 'tx'}`}
                          >
                            {label}
                          </span>
                          <div className="min-w-0">
                            <p className="font-display truncate text-sm font-bold tracking-wide">
                              {row.gameId || 'Wallet Transfer'}
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="truncate text-xs font-semibold text-[var(--muted)]">
                                {shortId(row.transactionId || row.roundId)}
                                {row.status ? ` · ${row.status}` : ''}
                              </span>
                              {targetId ? (
                                <button
                                  type="button"
                                  title="Copy ID"
                                  className="text-[var(--muted)] hover:text-white p-0.5"
                                  onClick={() => copyText(targetId, 'Transaction ID')}
                                >
                                  {copiedId === targetId ? <IconCheck /> : <IconCopy />}
                                </button>
                              ) : null}
                            </div>
                          </div>
                          <div className="history-meta text-right">
                            <p
                              className={`font-display text-sm font-bold ${isDebit ? 'text-[#fda4af]' : 'text-[var(--lime)]'
                                }`}
                            >
                              {isDebit ? '−' : '+'}₹{amount.toLocaleString('en-IN')}
                            </p>
                            <p className="mt-0.5 text-xs text-[var(--muted)]">
                              {formatWhen(row.createdAt)}
                            </p>
                            {typeof row.balanceAfter === 'number' ? (
                              <p className="text-[0.65rem] text-[var(--muted)]">
                                Balance: ₹{Number(row.balanceAfter).toLocaleString('en-IN')}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            ) : null}

            {showWallet ? (
              <div className="profile-page">
                <div className="profile-header-card">
                  <div className="profile-header-main">
                    <div className="profile-avatar-wrap" aria-hidden="true">
                      <span className="profile-avatar-fallback bg-gradient-to-tr from-amber-600 to-yellow-400 text-black font-extrabold text-2xl">
                        {userInitials(user.username)}
                      </span>
                    </div>
                    <div className="profile-header-text min-w-0">
                      <p className="profile-eyebrow text-amber-400">Member</p>
                      <h2 className="profile-name">{user.username || 'Player'}</h2>
                      <p className="profile-phone">
                        {user.phone ? `+91 ${user.phone}` : 'Verified Phone'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onRefresh}
                    disabled={refreshing}
                    className="btn-game btn-purple profile-refresh-btn"
                  >
                    {refreshing ? 'Refreshing…' : 'Refresh Balance'}
                  </button>
                </div>

                <div className="profile-metrics">
                  <div className="profile-metric">
                    <p className="profile-metric-label">Available Balance</p>
                    <p className="profile-metric-value accent">
                      ₹{Number(user.balance ?? 0).toLocaleString('en-IN')}
                    </p>
                    <p className="profile-metric-hint">Current wallet balance</p>
                  </div>
                  <div className="profile-metric">
                    <p className="profile-metric-label">Total Transactions</p>
                    <p className="profile-metric-value">{history.length}</p>
                    <p className="profile-metric-hint">Wallet credits and debits</p>
                  </div>
                </div>

                <div className="profile-layout">
                  <section className="profile-card">
                    <div className="profile-card-head">
                      <h3 className="profile-card-title">Account Details</h3>
                      <p className="profile-card-subtitle">Registered identity and wallet info</p>
                    </div>
                    <dl className="profile-info-list">
                      <div className="profile-info-row">
                        <dt>Display Name</dt>
                        <dd>{user.username || '—'}</dd>
                      </div>
                      <div className="profile-info-row">
                        <dt>Phone Number</dt>
                        <dd>{user.phone ? `+91 ${user.phone}` : '—'}</dd>
                      </div>
                      <div className="profile-info-row">
                        <dt>Player ID</dt>
                        <dd className="profile-mono flex items-center justify-end gap-1.5" title={userId}>
                          <span>{shortId(userId)}</span>
                          <button
                            type="button"
                            className="text-amber-400 hover:text-amber-300 p-0.5"
                            onClick={() => copyText(userId, 'Player ID')}
                            title="Copy Player ID"
                          >
                            {copiedId === userId ? <IconCheck /> : <IconCopy />}
                          </button>
                        </dd>
                      </div>
                      <div className="profile-info-row">
                        <dt>Currency</dt>
                        <dd>INR (₹)</dd>
                      </div>
                    </dl>
                  </section>

                  <section className="profile-card">
                    <div className="profile-card-head">
                      <h3 className="profile-card-title">Quick Actions</h3>
                      <p className="profile-card-subtitle">Navigation and account options</p>
                    </div>
                    <div className="profile-actions">
                      <button
                        type="button"
                        className="btn-game btn-purple profile-action-btn"
                        onClick={() => selectTab('history')}
                      >
                        View Statements
                      </button>
                      <button
                        type="button"
                        className="btn-game btn-danger profile-action-btn"
                        onClick={logout}
                      >
                        <IconLogout />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </section>
                </div>
              </div>
            ) : null}
          </section>
        </div>

        <nav className="mobile-bottom-dock" aria-label="Mobile Navigation">
          <button
            type="button"
            className={`dock-item ${tab === 'lobby' ? 'is-active' : ''}`}
            onClick={() => {
              selectTab('lobby')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          >
            <IconHome />
            <span>Lobby</span>
          </button>

          <button
            type="button"
            className={`dock-item ${tab === 'games' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveCategory('all')
              selectTab('games')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          >
            <IconRoulette />
            <span>All Games</span>
          </button>

          <button
            type="button"
            className={`dock-item ${tab === 'history' ? 'is-active' : ''}`}
            onClick={() => selectTab('history')}
          >
            <IconHistory />
            <span>History</span>
          </button>

          <button
            type="button"
            className={`dock-item ${tab === 'wallet' ? 'is-active' : ''}`}
            onClick={() => selectTab('wallet')}
          >
            <IconProfile />
            <span>Profile</span>
          </button>
        </nav>
      </div>
    </div>
  )
}
