import { useMemo, useState } from 'react'
import './GamesGrid.css'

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

export default function GamesGrid({ games = [], loading = false, error = '', onRetry, onPlay }) {
  const [activeCategory, setActiveCategory] = useState('all')

  const items = useMemo(
    () =>
      (Array.isArray(games) ? games.filter(Boolean) : []).map((game) => {
        const cats = getGameCategories(game)
        return {
          ...game,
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
          if (!existing.thumbnail && game.thumbnail) {
            existing.thumbnail = game.thumbnail
          }
        } else {
          map.set(key, {
            id: key,
            label,
            count: 1,
            thumbnail: game.thumbnail || '',
          })
        }
      }
    }
    if (!map.size) return []
    const firstThumb = items.find((g) => g.thumbnail)?.thumbnail || ''
    return [
      { id: 'all', label: 'All Games', count: items.length, thumbnail: firstThumb },
      ...map.values(),
    ]
  }, [items])

  const selectedCategory = useMemo(() => {
    if (activeCategory === 'all') return 'all'
    return categories.some((c) => c.id === activeCategory) ? activeCategory : 'all'
  }, [activeCategory, categories])

  const filteredItems = useMemo(() => {
    if (selectedCategory === 'all') return items
    return items.filter((game) => game._categoryKeys.includes(selectedCategory))
  }, [items, selectedCategory])

  return (
    <section className="games-section" aria-label="Games">
      {!loading && !error && categories.length > 0 ? (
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
                {cat.label}
              </button>
            )
          })}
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
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="games-card games-card-skeleton">
              <div className="games-thumb-wrap games-skeleton-block" />
            </div>
          ))}
        </div>
      ) : !filteredItems.length ? (
        <div className="games-state-box">
          <p>No games are currently enabled.</p>
        </div>
      ) : (
        <div className="games-grid">
          {filteredItems.map((game) => {
            const isMaintenance = Boolean(game.maintenanceMode)
            const targetUrl = !isMaintenance ? game.launchUrl || game.demoUrl : ''
            const canLaunch =
              !isMaintenance && Boolean(game.id || game.code || targetUrl)
            const thumb = (
              <div className="games-thumb-wrap">
                {game.thumbnail ? (
                  <img
                    src={game.thumbnail}
                    alt={game.name}
                    className="games-thumb"
                    loading="lazy"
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
                key={game.id || game.slug || game.code}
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
                    {thumb}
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
                    {thumb}
                  </a>
                ) : (
                  <div className="games-card-link" aria-disabled="true" title={game.name}>
                    {thumb}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
