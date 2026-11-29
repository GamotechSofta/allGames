const API_ROOT = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3010').replace(/\/$/, '')
const ADMIN_KEY = 'allgames_admin'

export function getAdmin() {
  try {
    return JSON.parse(localStorage.getItem(ADMIN_KEY) || 'null')
  } catch {
    return null
  }
}

export function setAdmin(admin) {
  if (!admin) localStorage.removeItem(ADMIN_KEY)
  else localStorage.setItem(ADMIN_KEY, JSON.stringify(admin))
}

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  const auth = token || getAdmin()?.token
  if (auth) headers.Authorization = `Bearer ${auth}`
  const res = await fetch(`${API_ROOT}/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.success === false) {
    const err = new Error(data.message || `Request failed (${res.status})`)
    err.status = res.status
    err.hasApiBody = typeof data.success === 'boolean' || Boolean(data.message)
    throw err
  }
  return data
}

export const adminLogin = (username, password) =>
  api('/admin/login', { method: 'POST', body: { username, password } })

export const listPlayers = () => api('/admin/player/list')
export const addPlayer = (payload) =>
  api('/admin/player/add', { method: 'POST', body: payload })
export const creditPlayer = (payload) =>
  api('/admin/player/credit', { method: 'POST', body: payload })
export const debitPlayer = (payload) =>
  api('/admin/player/debit', { method: 'POST', body: payload })
export const updatePlayerWallet = (payload) =>
  api('/admin/player/wallet', { method: 'POST', body: payload })
export const togglePlayerSuspension = (payload) =>
  api('/admin/player/suspend', { method: 'POST', body: payload })
export const deletePlayer = (id) =>
  api(`/admin/player/${encodeURIComponent(id)}`, { method: 'DELETE' })

export async function deletePlayers(playerIds) {
  const ids = [...new Set((playerIds || []).map((id) => String(id || '').trim()).filter(Boolean))]
  if (!ids.length) {
    throw new Error('Select at least one player to delete')
  }

  try {
    return await api('/admin/player/bulk-delete', {
      method: 'POST',
      body: { playerIds: ids },
    })
  } catch (err) {
    const isRouteMissing = (err.status === 404 || err.status === 405) && !err.hasApiBody
    if (!isRouteMissing) throw err

    const deletedIds = []
    const failed = []
    const BATCH_SIZE = 5
    for (let i = 0; i < ids.length; i += BATCH_SIZE) {
      const batch = ids.slice(i, i + BATCH_SIZE)
      const results = await Promise.allSettled(batch.map((id) => deletePlayer(id)))
      results.forEach((result, idx) => {
        if (result.status === 'fulfilled') {
          deletedIds.push(batch[idx])
        } else {
          failed.push({ id: batch[idx], reason: result.reason?.message || 'Delete failed' })
        }
      })
    }

    if (!deletedIds.length && failed.length) {
      throw new Error(failed[0].reason)
    }

    return {
      success: failed.length === 0,
      message: `${deletedIds.length} player${deletedIds.length === 1 ? '' : 's'} deleted`,
      data: {
        deletedCount: deletedIds.length,
        deletedIds,
        failedCount: failed.length,
        firstError: failed[0]?.reason || '',
      },
    }
  }
}
export const fetchPlayerHistory = (playerId, limit = 50) =>
  api(`/admin/player/history?playerId=${encodeURIComponent(playerId)}&limit=${limit}`)

export function resolveAssetUrl(url) {
  const raw = String(url || '').trim()
  if (!raw) return ''
  if (raw.startsWith('/')) return `${API_ROOT}${raw}`
  return raw
}

export async function uploadHeroBannerImage(file, deviceType = 'desktop') {
  const form = new FormData()
  form.append('deviceType', deviceType)
  form.append('file', file)
  const headers = {}
  const auth = getAdmin()?.token
  if (auth) headers.Authorization = `Bearer ${auth}`
  const res = await fetch(`${API_ROOT}/api/admin/hero-banners/upload`, {
    method: 'POST',
    headers,
    body: form,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.success === false) {
    throw new Error(data.message || `Upload failed (${res.status})`)
  }
  return data
}

export const listHeroBanners = () => api('/admin/hero-banners')

export async function listGames() {
  const headers = {}
  const auth = getAdmin()?.token
  if (auth) headers.Authorization = `Bearer ${auth}`
  const res = await fetch(`${API_ROOT}/api/games`, { headers })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.success === false) {
    throw new Error(data.message || `Request failed (${res.status})`)
  }
  return data
}
export const addHeroBanner = (payload) =>
  api('/admin/hero-banners', { method: 'POST', body: payload })
export const updateHeroBanner = (id, payload) =>
  api(`/admin/hero-banners/${encodeURIComponent(id)}`, { method: 'PUT', body: payload })
export const toggleHeroBanner = (id, payload = {}) =>
  api(`/admin/hero-banners/${encodeURIComponent(id)}/toggle`, {
    method: 'PUT',
    body: payload,
  })
export const deleteHeroBanner = (id) =>
  api(`/admin/hero-banners/${encodeURIComponent(id)}`, { method: 'DELETE' })

export async function uploadGameBannerImage(gameId, gameName, file) {
  const form = new FormData()
  form.append('gameName', gameName || '')
  form.append('file', file)
  const headers = {}
  const auth = getAdmin()?.token
  if (auth) headers.Authorization = `Bearer ${auth}`
  const res = await fetch(`${API_ROOT}/api/admin/game-banners/${encodeURIComponent(gameId)}`, {
    method: 'PUT',
    headers,
    body: form,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.success === false) {
    throw new Error(data.message || `Upload failed (${res.status})`)
  }
  return data
}

export const resetGameBanner = (gameId) =>
  api(`/admin/game-banners/${encodeURIComponent(gameId)}`, { method: 'DELETE' })

