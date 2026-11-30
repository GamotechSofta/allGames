import { useEffect, useMemo, useState } from 'react'
import { resolveAssetUrl } from '../api'
import './GamesGrid.css'

const FAV_KEY = 'allgames_favs'

export function isTournamentGame(game) {
  if (!game) return false
  const cats = Array.isArray(game.categories) ? game.categories.join(' ') : game.category || ''
  const haystack = `${game.name || ''} ${game.code || ''} ${game.id || ''} ${game.slug || ''} ${cats}`
  if (/pool\s*rummy|poolrummy/i.test(haystack)) return false
  return /poker|hold\s*'?em|holdem|omaha|razz|pineapple|fivecard|5\s*card|ludo|rummy|teen\s*patti|teenpatti|ak\s*47|ak47|muflis|flipper|zandu|jhandu/i.test(
    haystack,
  )
}

export function TournamentBadge() {
  return (
    <span className="tournament-badge" aria-label="Tournaments">
      <svg
        className="tournament-badge-svg"
        viewBox="0 0 180 31"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="tournRoyalRed" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#580910" />
            <stop offset="22%" stopColor="#991b1b" />
            <stop offset="52%" stopColor="#c81e2b" />
            <stop offset="82%" stopColor="#88131d" />
            <stop offset="100%" stopColor="#3b0509" />
          </linearGradient>
          <linearGradient id="tournTailRed" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6b0f16" />
            <stop offset="100%" stopColor="#3b070b" />
          </linearGradient>
          <linearGradient id="tournGoldTrim" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#b45309" />
            <stop offset="25%" stopColor="#fbbf24" />
            <stop offset="50%" stopColor="#fef08a" />
            <stop offset="78%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
        </defs>
        <polygon points="18,6 2,9 8,19 2,28 22,26" fill="url(#tournTailRed)" stroke="url(#tournGoldTrim)" strokeWidth="1.2" />
        <polygon points="18,6 22,26 15,26" fill="#230306" opacity="0.8" />
        <path
          d="M 16,1 L 169,1 C 175,1 178,6 178,14 C 178,22 175,27 169,27 L 16,27 C 14,27 14,1 16,1 Z"
          fill="url(#tournRoyalRed)"
          stroke="url(#tournGoldTrim)"
          strokeWidth="1.5"
        />
        <line x1="20" y1="4" x2="170" y2="4" stroke="#fef08a" strokeOpacity="0.4" strokeWidth="0.7" />
        <line x1="20" y1="24" x2="170" y2="24" stroke="#f59e0b" strokeOpacity="0.35" strokeWidth="0.7" />
      </svg>
      <span className="tournament-badge-text">
        <span className="tournament-badge-star" aria-hidden="true">★</span>
        <span>TOURNAMENTS</span>
        <span className="tournament-badge-star" aria-hidden="true">★</span>
      </span>
      <span className="tournament-badge-sheen" aria-hidden="true" />
    </span>
  )
}

function loadFavs() {
  try {
    const raw = localStorage.getItem(FAV_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function inferFallbackCategory(game) {
  const haystack = `${game?.id || ''} ${game?.code || ''} ${game?.name || ''}`.toLowerCase()
  if (/teen\s*patti|teenpatti|ak47|muflis|flipper|jhandu/.test(haystack)) {
    return 'Teen Patti'
  }
  if (/rummy/.test(haystack)) {
    return 'Rummy'
  }
  if (/poker|holdem|omaha|razz|pineapple|fivecard/.test(haystack)) {
    return 'Poker'
  }
  if (/crash|aviator|jetx|riksha|bullet|maari|rocket|spaceman|balloon/.test(haystack)) {
    return 'Crash'
  }
  if (/ludo|snake|chess|carrom|dice|board/.test(haystack)) {
    return 'Board'
  }
  return 'Other'
}

function getGameCategories(game) {
  if (Array.isArray(game?.categories) && game.categories.length) {
    const clean = game.categories.map((c) => String(c || '').trim()).filter(Boolean)
    if (clean.length) return clean
  }
  const single = String(game?.category || '').trim()
  if (single) {
    const split = single
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean)
    if (split.length) return split
  }
  return [inferFallbackCategory(game)]
}

function gameKey(game) {
  return String(game?.id || game?.slug || game?.code || game?.name || '')
}

function IconSearch() {
  return (
    <svg className="games-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7.5" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  )
}

function IconClear() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  )
}

function IconStar({ filled }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  )
}

function IconPlayTriangle() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <polygon points="6 4 20 12 6 20 6 4" />
    </svg>
  )
}

function CategoryIcon({ id }) {
  const key = String(id || '').toLowerCase()
  if (key === 'all') {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    )
  }
  if (key === '__favs__') {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
      </svg>
    )
  }
  if (key.includes('crash')) {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z" />
      </svg>
    )
  }
  if (key.includes('poker') || key.includes('rummy') || key.includes('teen')) {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="5" y="3" width="14" height="18" rx="2.5" />
        <path d="M12 9c-1.5 1.5-2.5 2.6-2.5 3.8a2.5 2.5 0 0 0 5 0C14.5 11.6 13.5 10.5 12 9Z" />
      </svg>
    )
  }
  if (key.includes('board')) {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <circle cx="8.5" cy="8.5" r="1" fill="currentColor" />
        <circle cx="15.5" cy="15.5" r="1" fill="currentColor" />
        <circle cx="12" cy="12" r="1" fill="currentColor" />
      </svg>
    )
  }
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

export default function GamesGrid({
  games = [],
  loading = false,
  error = '',
  onRetry,
  onPlay,
  activeCategory: controlledCategory,
  onCategoryChange,
  hideCategoryBar = false,
}) {
  const [internalCategory, setInternalCategory] = useState('all')
  const activeCategory = controlledCategory !== undefined ? controlledCategory : internalCategory
  const setActiveCategory = onCategoryChange || setInternalCategory
  const [query, setQuery] = useState('')
  const [favs, setFavs] = useState(loadFavs)

  useEffect(() => {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favs))
    } catch {
      /* ignore storage errors */
    }
  }, [favs])

  function toggleFav(e, key) {
    e.preventDefault()
    e.stopPropagation()
    if (!key) return
    setFavs((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    )
  }

  const items = useMemo(
    () =>
      (Array.isArray(games) ? games.filter(Boolean) : []).map((game) => {
        const cats = getGameCategories(game)
        return {
          ...game,
          _key: gameKey(game),
          _categoryKeys: cats.map((c) => c.toLowerCase()),
          _categoryLabels: cats,
        }
      }),
    [games],
  )

  const categories = useMemo(() => {
    const map = new Map()
    for (const game of items) {
      const seenForGame = new Set()
      for (const label of game._categoryLabels) {
        const key = label.toLowerCase()
        if (seenForGame.has(key)) continue
        seenForGame.add(key)
        const existing = map.get(key)
        if (existing) {
          existing.count += 1
        } else {
          map.set(key, {
            id: key,
            label,
            count: 1,
          })
        }
      }
    }
    if (!map.size) return []
    const favCount = items.filter((g) => favs.includes(g._key)).length
    return [
      { id: 'all', label: 'All Games', count: items.length },
      ...(favCount > 0 ? [{ id: '__favs__', label: 'Favorites', count: favCount }] : []),
      ...map.values(),
    ]
  }, [items, favs])

  const selectedCategory = useMemo(() => {
    if (activeCategory === 'all') return 'all'
    return categories.some((c) => c.id === activeCategory) ? activeCategory : 'all'
  }, [activeCategory, categories])

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((game) => {
      if (selectedCategory === '__favs__' && !favs.includes(game._key)) {
        return false
      }
      if (
        selectedCategory !== 'all' &&
        selectedCategory !== '__favs__' &&
        !game._categoryKeys.includes(selectedCategory)
      ) {
        return false
      }
      if (!q) return true
      const hay = `${game.name || ''} ${game.code || ''} ${game._categoryLabels.join(' ')}`.toLowerCase()
      return hay.includes(q)
    })
  }, [items, selectedCategory, query, favs])

  return (
    <section className="games-section" aria-label="Games">
      {!loading && !error && categories.length > 0 ? (
        <div className={`games-toolbar ${hideCategoryBar ? 'justify-end border-b-0' : ''}`}>
          {!hideCategoryBar ? (
            <div className="games-category-bar" role="tablist" aria-label="Game categories">
              {categories.map((cat) => {
                const isActive = selectedCategory === cat.id
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`games-cat-pill ${isActive ? 'is-active' : ''}`}
                    onClick={() => setActiveCategory(cat.id)}
                  >
                    <CategoryIcon id={cat.id} />
                    <span>{cat.label}</span>
                  </button>
                )
              })}
            </div>
          ) : null}

          <div className="games-search-wrap">
            <IconSearch />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search games…"
              aria-label="Search games"
              className="games-search-input"
            />
            {query ? (
              <button
                type="button"
                className="games-search-clear"
                aria-label="Clear search"
                onClick={() => setQuery('')}
              >
                <IconClear />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="games-state-box games-state-error" role="alert">
          <p>{error}</p>
          {typeof onRetry === 'function' ? (
            <button type="button" className="btn-game btn-purple games-retry-btn" onClick={onRetry}>
              Retry
            </button>
          ) : null}
        </div>
      ) : loading ? (
        <div className="games-grid" aria-busy="true" aria-label="Loading games">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="games-card games-card-skeleton">
              <div className="games-thumb-wrap games-skeleton-block" />
            </div>
          ))}
        </div>
      ) : !filteredItems.length ? (
        <div className="games-state-box">
          <p>{query ? `No games matching "${query}".` : 'No games are currently enabled.'}</p>
          {query ? (
            <button
              type="button"
              className="btn-game btn-purple games-retry-btn"
              onClick={() => setQuery('')}
            >
              Clear Search
            </button>
          ) : null}
        </div>
      ) : (
        <div className="games-grid">
          {filteredItems.map((game) => {
            const isMaintenance = Boolean(game.maintenanceMode)
            const targetUrl = !isMaintenance ? game.launchUrl || game.demoUrl : ''
            const canLaunch =
              !isMaintenance && Boolean(game.id || game.code || targetUrl)
            const thumbUrl = resolveAssetUrl(game.thumbnail)
            const cardBody = (
              <div className="games-thumb-wrap">
                {thumbUrl ? (
                  <img
                    src={thumbUrl}
                    alt={game.name}
                    className="games-thumb"
                    loading="lazy"
                    onError={(e) => {
                      if (game.defaultThumbnail && e.currentTarget.src !== game.defaultThumbnail) {
                        e.currentTarget.src = game.defaultThumbnail
                      }
                    }}
                  />
                ) : (
                  <div className="games-thumb-fallback">
                    <span className="games-thumb-fallback-name">{game.name || 'Game'}</span>
                  </div>
                )}

                {isMaintenance ? (
                  <span className="games-status-badge is-maintenance">Maintenance</span>
                ) : null}
              </div>
            )

            return (
              <article
                key={game._key}
                className={`games-card ${isMaintenance ? 'is-disabled' : ''}`}
              >
                {canLaunch && typeof onPlay === 'function' ? (
                  <button
                    type="button"
                    className="games-card-link"
                    aria-label={`Play ${game.name}`}
                    title={game.name}
                    onClick={() => onPlay(game)}
                  >
                    {cardBody}
                  </button>
                ) : targetUrl ? (
                  <a
                    href={targetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="games-card-link"
                    aria-label={`Play ${game.name}`}
                    title={game.name}
                  >
                    {cardBody}
                  </a>
                ) : (
                  <div className="games-card-link" aria-disabled="true" title={game.name}>
                    {cardBody}
                  </div>
                )}
                {isTournamentGame(game) ? <TournamentBadge /> : null}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
