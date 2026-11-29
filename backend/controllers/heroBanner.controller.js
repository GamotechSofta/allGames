import fs from 'node:fs/promises'
import path from 'node:path'
import { nanoid } from 'nanoid'
import sharp from 'sharp'
import { HeroBanner } from '../models/heroBanner.model.js'

const BANNERS_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'banners')

function normalizeUrl(value) {
  const raw = String(value || '').trim()
  if (!raw) return ''
  if (raw.startsWith('/uploads/')) return raw
  try {
    const url = new URL(raw)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return ''
    return url.toString()
  } catch {
    return ''
  }
}

function normalizeDeviceType(value) {
  return String(value || '').trim().toLowerCase() === 'mobile' ? 'mobile' : 'desktop'
}

function toBannerPayload(body = {}) {
  const title = String(body.title || '').trim()
  const deviceType = normalizeDeviceType(body.deviceType)
  const rawImage =
    normalizeUrl(body.image) ||
    String(body.image || '').trim() ||
    normalizeUrl(body.mobileImage) ||
    String(body.mobileImage || '').trim()
  const mobileImage =
    deviceType === 'mobile'
      ? rawImage
      : normalizeUrl(body.mobileImage) || String(body.mobileImage || '').trim()
  const ctaUrl = normalizeUrl(body.ctaUrl) || String(body.ctaUrl || '').trim()
  const status = body.status === 'inactive' ? 'inactive' : 'active'
  const sortOrder = Number.isFinite(Number(body.sortOrder))
    ? Number(body.sortOrder)
    : 0

  return {
    title,
    subtitle: String(body.subtitle || '').trim(),
    pill: String(body.pill || '').trim(),
    deviceType,
    image: rawImage,
    mobileImage,
    ctaLabel: String(body.ctaLabel || '').trim(),
    ctaUrl,
    sortOrder,
    status,
    isActive: status === 'active',
  }
}

/** GET /api/hero-banners — public active banners for the lobby */
export async function listActiveHeroBanners(req, res) {
  try {
    const requestedDevice = String(
      req.query?.device || req.query?.deviceType || '',
    )
      .trim()
      .toLowerCase()

    const filter = {
      $or: [{ status: 'active' }, { isActive: true }],
    }
    if (requestedDevice === 'desktop' || requestedDevice === 'mobile') {
      filter.deviceType = requestedDevice
    }

    const banners = await HeroBanner.find(filter)
      .sort({ sortOrder: 1, createdAt: -1 })
      .lean()

    return res.json({ success: true, data: banners })
  } catch (error) {
    console.error('[HERO] list active error', error)
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to list hero banners',
    })
  }
}

/** GET /api/admin/hero-banners — all banners for admin */
export async function listHeroBanners(_req, res) {
  try {
    const banners = await HeroBanner.find({})
      .sort({ sortOrder: 1, createdAt: -1 })
      .lean()
    return res.json({ success: true, data: banners })
  } catch (error) {
    console.error('[HERO] admin list error', error)
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to list hero banners',
    })
  }
}

/** POST /api/admin/hero-banners/upload — convert uploaded image to optimized WebP */
export async function uploadHeroBannerImage(req, res) {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({
        success: false,
        message: 'Image file is required',
      })
    }

    const deviceType = normalizeDeviceType(req.body?.deviceType)
    const maxWidth = deviceType === 'mobile' ? 800 : 1440
    const quality = deviceType === 'mobile' ? 72 : 76

    await fs.mkdir(BANNERS_UPLOAD_DIR, { recursive: true })

    const filename = `banner-${nanoid(12)}.webp`
    const outPath = path.join(BANNERS_UPLOAD_DIR, filename)

    const { data, info } = await sharp(req.file.buffer)
      .rotate()
      .resize({ width: maxWidth, withoutEnlargement: true })
      .webp({ quality, effort: 6 })
      .toBuffer({ resolveWithObject: true })

    await fs.writeFile(outPath, data)

    return res.status(201).json({
      success: true,
      data: {
        url: `/uploads/banners/${filename}`,
        sizeBytes: info.size,
        width: info.width,
        height: info.height,
        format: 'webp',
      },
      message: 'Banner converted to WebP',
    })
  } catch (error) {
    console.error('[HERO] upload error', error)
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to convert and upload banner',
    })
  }
}

/** POST /api/admin/hero-banners */
export async function addHeroBanner(req, res) {
  try {
    const payload = toBannerPayload(req.body)
    if (!payload.title || !payload.image) {
      return res.status(400).json({
        success: false,
        message: 'title and image are required',
      })
    }

    const banner = await HeroBanner.create(payload)
    return res.status(201).json({
      success: true,
      data: banner,
      message: 'Hero banner added',
    })
  } catch (error) {
    console.error('[HERO] add error', error)
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to add hero banner',
    })
  }
}

/** PUT /api/admin/hero-banners/:id */
export async function updateHeroBanner(req, res) {
  try {
    const id = String(req.params.id || '').trim()
    if (!id) {
      return res.status(400).json({ success: false, message: 'id is required' })
    }

    const banner = await HeroBanner.findById(id)
    if (!banner) {
      return res.status(404).json({ success: false, message: 'Banner not found' })
    }

    const payload = toBannerPayload({ ...banner.toObject(), ...req.body })
    if (!payload.title || !payload.image) {
      return res.status(400).json({
        success: false,
        message: 'title and image are required',
      })
    }

    Object.assign(banner, payload)
    await banner.save()

    return res.json({
      success: true,
      data: banner,
      message: 'Hero banner updated',
    })
  } catch (error) {
    console.error('[HERO] update error', error)
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to update hero banner',
    })
  }
}

/** PUT /api/admin/hero-banners/:id/toggle */
export async function toggleHeroBanner(req, res) {
  try {
    const id = String(req.params.id || req.body?.id || '').trim()
    if (!id) {
      return res.status(400).json({ success: false, message: 'id is required' })
    }

    const banner = await HeroBanner.findById(id)
    if (!banner) {
      return res.status(404).json({ success: false, message: 'Banner not found' })
    }

    if (req.body?.status === 'active' || req.body?.status === 'inactive') {
      banner.status = req.body.status
    } else {
      banner.status = banner.status === 'active' ? 'inactive' : 'active'
    }
    banner.isActive = banner.status === 'active'
    await banner.save()

    return res.json({ success: true, data: banner })
  } catch (error) {
    console.error('[HERO] toggle error', error)
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to toggle hero banner',
    })
  }
}

/** DELETE /api/admin/hero-banners/:id */
export async function deleteHeroBanner(req, res) {
  try {
    const id = String(req.params.id || req.body?.id || '').trim()
    if (!id) {
      return res.status(400).json({ success: false, message: 'id is required' })
    }

    const banner = await HeroBanner.findByIdAndDelete(id)
    if (!banner) {
      return res.status(404).json({ success: false, message: 'Banner not found' })
    }

    return res.json({
      success: true,
      data: banner,
      message: 'Hero banner deleted',
    })
  } catch (error) {
    console.error('[HERO] delete error', error)
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to delete hero banner',
    })
  }
}
