import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { resolveAssetUrl } from '../api'
import './HeroSection.css'
import fallbackDesktopBanner from '../assets/royal-ludo-tournament-banner.webp'
import fallbackMobileBanner from '../assets/royal-ludo-tournament-banner-mobile.webp'

function IconChevronLeft() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  )
}

function IconChevronRight() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  )
}

const MOBILE_QUERY = '(max-width: 768px)'

function useIsMobileViewport() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(MOBILE_QUERY).matches : false,
  )

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const mql = window.matchMedia(MOBILE_QUERY)
    const onChange = (e) => setIsMobile(e.matches)
    setIsMobile(mql.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  return isMobile
}

function IconLudoDice() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="4" fill="rgba(251, 191, 36, 0.16)" stroke="#fbbf24" />
      <circle cx="8.5" cy="8.5" r="1.25" fill="#fef08a" stroke="none" />
      <circle cx="15.5" cy="8.5" r="1.25" fill="#fef08a" stroke="none" />
      <circle cx="12" cy="12" r="1.25" fill="#fef08a" stroke="none" />
      <circle cx="8.5" cy="15.5" r="1.25" fill="#fef08a" stroke="none" />
      <circle cx="15.5" cy="15.5" r="1.25" fill="#fef08a" stroke="none" />
    </svg>
  )
}

export default function HeroSection({ banners = [], loading = false, onPlayFeatured }) {
  const isMobile = useIsMobileViewport()
  const currentDevice = isMobile ? 'mobile' : 'desktop'
  const trackRef = useRef(null)
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  const slides = useMemo(() => {
    const list = Array.isArray(banners) ? banners.filter(Boolean) : []
    const deviceMatched = list.filter((banner) => {
      const deviceType = banner.deviceType === 'mobile' ? 'mobile' : 'desktop'
      return deviceType === currentDevice
    })
    const active = deviceMatched.length ? deviceMatched : list
    if (active.length) return active
    return [
      {
        _id: 'default-royal-ludo',
        title: 'Royal Ludo Tournament',
        image: fallbackDesktopBanner,
        mobileImage: fallbackMobileBanner,
        isLocalFallback: true,
      },
    ]
  }, [banners, currentDevice])

  const slideCount = slides.length

  const goTo = useCallback(
    (nextIndex) => {
      const track = trackRef.current
      if (!track || slideCount <= 1) return
      const wrapped = (nextIndex + slideCount) % slideCount
      const targetEl = track.children[wrapped]
      if (!targetEl) return
      setIndex(wrapped)
      track.scrollTo({
        left: targetEl.offsetLeft,
        behavior: 'smooth',
      })
    },
    [slideCount],
  )

  useEffect(() => {
    setIndex(0)
    if (trackRef.current) {
      trackRef.current.scrollLeft = 0
    }
  }, [slideCount, currentDevice])

  useEffect(() => {
    if (slideCount <= 1 || paused) return undefined
    const timer = setTimeout(() => {
      goTo(index + 1)
    }, 5000)
    return () => clearTimeout(timer)
  }, [slideCount, index, paused, goTo])

  if (loading && (!Array.isArray(banners) || banners.length === 0)) {
    return (
      <section className="hero-section" aria-busy="true" aria-label="Loading promotions">
        <div className="hero-slide hero-slide-skeleton" />
      </section>
    )
  }

  return (
    <section
      className="hero-section"
      aria-roledescription="carousel"
      aria-label="Promotions"
      onPointerDown={() => setPaused(true)}
      onPointerUp={() => setPaused(false)}
      onPointerCancel={() => setPaused(false)}
    >
      {slideCount > 1 ? (
        <div className="hero-controls">
          <button
            type="button"
            className="hero-nav hero-nav-prev"
            aria-label="Previous banner"
            onClick={() => goTo(index - 1)}
          >
            <IconChevronLeft />
          </button>
          <button
            type="button"
            className="hero-nav hero-nav-next"
            aria-label="Next banner"
            onClick={() => goTo(index + 1)}
          >
            <IconChevronRight />
          </button>
        </div>
      ) : null}

      <div ref={trackRef} className="hero-track" role="group" aria-label="Banner slides">
        {slides.map((slide, i) => {
          const rawUrl =
            currentDevice === 'mobile'
              ? slide.mobileImage || slide.image || ''
              : slide.image || slide.mobileImage || ''
          const imageUrl = slide.isLocalFallback ? rawUrl : resolveAssetUrl(rawUrl)
          const altText = slide.title || `Promotional banner ${i + 1}`

          const mediaContent = imageUrl ? (
            <img
              src={imageUrl}
              alt={altText}
              className="hero-image"
              fetchPriority={i === 0 ? 'high' : 'low'}
              loading={i === 0 ? undefined : 'lazy'}
              decoding="async"
            />
          ) : (
            <div className="hero-image hero-image-fallback" role="img" aria-label={altText} />
          )

          return (
            <article
              key={slide._id || slide.id || i}
              className="hero-slide"
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${slideCount}`}
            >
              <div className="hero-media">
                {slide.ctaUrl ? (
                  <a
                    href={slide.ctaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hero-link"
                    aria-label={altText}
                  >
                    {mediaContent}
                  </a>
                ) : (
                  mediaContent
                )}
                <div className="hero-bottom-fade" aria-hidden="true" />
                {slide.ctaUrl || typeof onPlayFeatured === 'function' ? (
                  <div className="hero-trophy-cta">
                    {slide.ctaUrl ? (
                      <a
                        href={slide.ctaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hero-play-btn"
                      >
                        <IconLudoDice />
                        <span>Play Now</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        className="hero-play-btn"
                        onClick={() => onPlayFeatured(slide)}
                      >
                        <IconLudoDice />
                        <span>Play Now</span>
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            </article>
          )
        })}
      </div>

      {slideCount > 1 ? (
        <nav className="hero-dots" aria-label="Choose a banner">
          {slides.map((slide, i) => (
            <button
              key={slide._id || slide.id || i}
              type="button"
              aria-current={i === index ? 'true' : undefined}
              aria-label={`Show banner ${i + 1} of ${slideCount}`}
              className={`hero-dot ${i === index ? 'is-active' : ''}`}
              onClick={() => goTo(i)}
            />
          ))}
        </nav>
      ) : null}
    </section>
  )
}
