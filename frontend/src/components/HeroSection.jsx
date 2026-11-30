import { useCallback, useEffect, useMemo, useState } from 'react'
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

function IconPause() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  )
}

function IconPlaySmall() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <polygon points="7 5 19 12 7 19 7 5" />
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

function resolveSlideImage(slide, currentDevice) {
  if (!slide) return ''
  const rawUrl =
    currentDevice === 'mobile'
      ? slide.mobileImage || slide.image || ''
      : slide.image || slide.mobileImage || ''
  const localFallback = currentDevice === 'mobile' ? fallbackMobileBanner : fallbackDesktopBanner
  const isBundledBanner =
    slide.isLocalFallback ||
    rawUrl.endsWith('/royal-ludo-tournament-banner.webp') ||
    rawUrl.endsWith('/royal-ludo-tournament-banner-mobile.webp')
  return isBundledBanner ? localFallback : resolveAssetUrl(rawUrl)
}

export default function HeroSection({
  banners = [],
  loading = false,
  onPlayFeatured,
  onActiveBannerChange,
}) {
  const isMobile = useIsMobileViewport()
  const currentDevice = isMobile ? 'mobile' : 'desktop'
  const [index, setIndex] = useState(0)
  const [pointerPaused, setPointerPaused] = useState(false)
  const [manualPaused, setManualPaused] = useState(false)
  const isPaused = pointerPaused || manualPaused

  const slides = useMemo(() => {
    const list = Array.isArray(banners) ? banners.filter(Boolean) : []
    if (list.length) return list
    return [
      {
        _id: 'default-royal-ludo',
        title: 'Royal Ludo Tournament',
        image: fallbackDesktopBanner,
        mobileImage: fallbackMobileBanner,
        isLocalFallback: true,
      },
    ]
  }, [banners])

  const slideCount = slides.length

  const goTo = useCallback(
    (nextIndex) => {
      if (slideCount <= 1) return
      setIndex((nextIndex + slideCount) % slideCount)
    },
    [slideCount],
  )

  useEffect(() => {
    setIndex(0)
  }, [slideCount])

  useEffect(() => {
    if (slideCount <= 1 || isPaused) return undefined
    const timer = setTimeout(() => {
      goTo(index + 1)
    }, 5000)
    return () => clearTimeout(timer)
  }, [slideCount, index, isPaused, goTo])

  useEffect(() => {
    if (typeof onActiveBannerChange !== 'function') return
    const activeSlide = slides[index] || slides[0]
    onActiveBannerChange(resolveSlideImage(activeSlide, currentDevice))
  }, [slides, index, currentDevice, onActiveBannerChange])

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
      onPointerDown={() => setPointerPaused(true)}
      onPointerUp={() => setPointerPaused(false)}
      onPointerCancel={() => setPointerPaused(false)}
    >
      {slideCount > 1 ? (
        <div className="hero-bottom-controls" role="group" aria-label="Banner controls">
          <button
            type="button"
            className="hero-ctrl-btn"
            aria-label="Previous banner"
            title="Previous banner"
            onClick={() => goTo(index - 1)}
          >
            <IconChevronLeft />
          </button>
          <button
            type="button"
            className={`hero-ctrl-btn hero-ctrl-btn-center ${manualPaused ? 'is-paused' : ''}`}
            aria-label={manualPaused ? 'Resume slideshow' : 'Pause slideshow'}
            title={manualPaused ? 'Resume slideshow' : 'Pause slideshow'}
            onClick={() => setManualPaused((v) => !v)}
          >
            {manualPaused ? <IconPlaySmall /> : <IconPause />}
          </button>
          <button
            type="button"
            className="hero-ctrl-btn"
            aria-label="Next banner"
            title="Next banner"
            onClick={() => goTo(index + 1)}
          >
            <IconChevronRight />
          </button>
        </div>
      ) : null}

      <div className="hero-track" role="group" aria-label="Banner slides">
        {slides.map((slide, i) => {
          const localFallback = currentDevice === 'mobile' ? fallbackMobileBanner : fallbackDesktopBanner
          const imageUrl = resolveSlideImage(slide, currentDevice)
          const altText = slide.title || `Promotional banner ${i + 1}`
          const isActive = i === index
          const isFirstBanner = i === 0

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
              className={`hero-slide ${isActive ? 'is-active' : ''} ${
                isFirstBanner ? 'hero-slide-first' : ''
              }`}
              aria-hidden={!isActive}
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
                ) : !isFirstBanner && typeof onPlayFeatured === 'function' ? (
                  <button
                    type="button"
                    className="hero-link border-0 bg-transparent p-0 cursor-pointer"
                    aria-label={`Play ${slide.gameName || altText}`}
                    onClick={() => onPlayFeatured(slide)}
                  >
                    {mediaContent}
                  </button>
                ) : (
                  mediaContent
                )}
                {isFirstBanner ? (
                  <div className="hero-atmosphere" aria-hidden="true">
                    <div className="hero-cloud-layer hero-cloud-layer-1" />
                    <div className="hero-cloud-layer hero-cloud-layer-2" />
                    <div className="hero-sparkles" />
                  </div>
                ) : null}
                <div className="hero-bottom-fade" aria-hidden="true" />
                {isFirstBanner && (slide.ctaUrl || typeof onPlayFeatured === 'function') ? (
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
    </section>
  )
}
