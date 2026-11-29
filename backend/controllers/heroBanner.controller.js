import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { nanoid } from 'nanoid'
import sharp from 'sharp'
import { HeroBanner } from '../models/heroBanner.model.js'
import { GameBanner } from '../models/gameBanner.model.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const UPLOADS_ROOT = path.resolve(__dirname, '..', 'uploads')

let cachedS3 = null
function getS3Client() {
  const bucket = String(process.env.AWS_BUCKET_NAME || '').trim()
  const region = String(process.env.AWS_REGION || '').trim()
  const accessKeyId = String(process.env.AWS_ACCESS_KEY_ID || '').trim()
  const secretAccessKey = String(process.env.AWS_SECRET_ACCESS_KEY || '').trim()
  if (!bucket || !region || !accessKeyId || !secretAccessKey) return null
  if (!cachedS3) {
    cachedS3 = new S3Client({
      region,
      credentials: { accessKeyId, secretAccessKey },
    })
  }
  return { client: cachedS3, bucket, region }
}

async function storeWebpAsset(buffer, folder, filename) {
  const s3 = getS3Client()
  if (s3) {
    const key = `games/${folder}/${filename}`
    await s3.client.send(
      new PutObjectCommand({
        Bucket: s3.bucket,
        Key: key,
        Body: buffer,
        ContentType: 'image/webp',
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    )
    const cdnBase = String(process.env.AWS_CLOUDFRONT_URL || '')
      .trim()
      .replace(/\/+$/, '')
    if (cdnBase) return `${cdnBase}/${key}`
    return `https://${s3.bucket}.s3.${s3.region}.amazonaws.com/${key}`
  }

  const dir = path.join(UPLOADS_ROOT, folder)
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, filename), buffer)
  return `/uploads/${folder}/${filename}`
}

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
    gameId: String(body.gameId || '').trim(),
    gameName: String(body.gameName || '').trim(),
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

    const filename = `banner-${nanoid(12)}.webp`

    const { data, info } = await sharp(req.file.buffer)
      .rotate()
      .resize({ width: maxWidth, withoutEnlargement: true })
      .webp({ quality, effort: 6 })
      .toBuffer({ resolveWithObject: true })

    const url = await storeWebpAsset(data, 'banners', filename)

    return res.status(201).json({
      success: true,
      data: {
        url,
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

/** PUT /api/admin/game-banners/:gameId — upload/replace a game card banner as WebP */
export async function upsertGameBanner(req, res) {
  try {
    const gameId = String(req.params.gameId || '').trim().toUpperCase()
    if (!gameId) {
      return res.status(400).json({ success: false, message: 'gameId is required' })
    }

    let thumbnailUrl = normalizeUrl(req.body?.thumbnail)
    let sizeBytes = 0

    if (req.file && req.file.buffer) {
      const safeId = gameId.replace(/[^A-Z0-9_-]/g, '').toLowerCase() || 'game'
      const filename = `${safeId}-${nanoid(8)}.webp`

      const { data, info } = await sharp(req.file.buffer)
        .rotate()
        .resize({ width: 720, withoutEnlargement: true })
        .webp({ quality: 78, effort: 6 })
        .toBuffer({ resolveWithObject: true })

      thumbnailUrl = await storeWebpAsset(data, 'thumbnail', filename)
      sizeBytes = info.size
    }

    if (!thumbnailUrl) {
      return res.status(400).json({
        success: false,
        message: 'Image file or valid thumbnail URL is required',
      })
    }

    const gameName = String(req.body?.gameName || '').trim()
    const doc = await GameBanner.findOneAndUpdate(
      { gameId },
      { $set: { gameId, gameName, thumbnail: thumbnailUrl } },
      { upsert: true, new: true },
    )

    return res.json({
      success: true,
      data: doc,
      sizeBytes,
      message: `Updated banner for ${gameName || gameId}`,
    })
  } catch (error) {
    console.error('[GAME BANNER] upsert error', error)
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to update game banner',
    })
  }
}

/** DELETE /api/admin/game-banners/:gameId — reset game banner to default */
export async function resetGameBanner(req, res) {
  try {
    const gameId = String(req.params.gameId || '').trim().toUpperCase()
    if (!gameId) {
      return res.status(400).json({ success: false, message: 'gameId is required' })
    }
    await GameBanner.deleteOne({ gameId })
    return res.json({ success: true, message: 'Game banner reset to default' })
  } catch (error) {
    console.error('[GAME BANNER] reset error', error)
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to reset game banner',
    })
  }
}
