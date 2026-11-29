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

function IconStarAccent() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id="ludoStarSilver" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#94a3b8" />
        </linearGradient>
      </defs>
      <polygon
        fill="url(#ludoStarSilver)"
        points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
      />
    </svg>
  )
}

function RibbonPlayContent() {
  return (
    <>
      <svg
        className="hero-ribbon-svg"
        viewBox="0 0 260 56"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ribbonNavy" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#06122b" />
            <stop offset="22%" stopColor="#0f2b61" />
            <stop offset="50%" stopColor="#1b4691" />
            <stop offset="78%" stopColor="#0f2b61" />
            <stop offset="100%" stopColor="#06122b" />
          </linearGradient>
          <linearGradient id="ribbonTail" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#071530" />
            <stop offset="100%" stopColor="#030a18" />
          </linearGradient>
          <linearGradient id="ribbonGold" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#b45309" />
            <stop offset="25%" stopColor="#fbbf24" />
            <stop offset="50%" stopColor="#fef08a" />
            <stop offset="75%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
        </defs>
        {/* Left & Right Folded Ribbon Tails */}
        <polygon points="24,14 2,18 10,33 2,48 28,45" fill="url(#ribbonTail)" stroke="url(#ribbonGold)" strokeWidth="1.4" />
        <polygon points="236,14 258,18 250,33 258,48 232,45" fill="url(#ribbonTail)" stroke="url(#ribbonGold)" strokeWidth="1.4" />
        {/* Fold Shadows */}
        <polygon points="24,14 30,45 20,45" fill="#020610" opacity="0.75" />
        <polygon points="236,14 230,45 240,45" fill="#020610" opacity="0.75" />
        {/* Main Curved Ribbon Body */}
        <path
          d="M 22,11 Q 130,3 238,11 L 234,46 Q 130,38 26,46 Z"
          fill="url(#ribbonNavy)"
          stroke="url(#ribbonGold)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Subtle Top Inner Specular Line */}
        <path
          d="M 27,14 Q 130,6.5 233,14"
          fill="none"
          stroke="#fef08a"
          strokeWidth="0.75"
          opacity="0.55"
        />
      </svg>
      <span className="hero-ribbon-label">
        <IconStarAccent />
        <span>Play Now</span>
        <IconStarAccent />
      </span>
    </>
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
          const localFallback = currentDevice === 'mobile' ? fallbackMobileBanner : fallbackDesktopBanner
          const isBundledBanner =
            slide.isLocalFallback ||
            rawUrl.endsWith('/royal-ludo-tournament-banner.webp') ||
            rawUrl.endsWith('/royal-ludo-tournament-banner-mobile.webp')
          const imageUrl = isBundledBanner ? localFallback : resolveAssetUrl(rawUrl)
          const altText = slide.title || `Promotional banner ${i + 1}`

          const mediaContent = imageUrl ? (
            <img
              src={imageUrl}
              alt={altText}
              className="hero-image"
              fetchPriority={i === 0 ? 'high' : 'low'}
              loading={i === 0 ? undefined : 'lazy'}
              decoding="async"
              onError={(e) => {
                if (e.currentTarget.src !== localFallback) {
                  e.currentTarget.src = localFallback
                }
              }}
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
                        <RibbonPlayContent />
                      </a>
                    ) : (
                      <button
                        type="button"
                        className="hero-play-btn"
                        onClick={() => onPlayFeatured(slide)}
                      >
                        <RibbonPlayContent />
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
