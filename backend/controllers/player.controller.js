import bcrypt from 'bcryptjs'
import { nanoid } from 'nanoid'
import mongoose from 'mongoose'
import { GapWalletTransaction } from '../models/gapWalletTransaction.model.js'
import { Player, Wallet, adjustWallet, createPlayer, findPlayerById, findPlayerByPhone, getWallet } from '../store.js'

function normalizePhone(raw) {
  return String(raw || '').replace(/\D/g, '').slice(0, 10)
}

function playerIdOf(player) {
  return String(player._id || player.id)
}

/** POST /api/admin/player/add */
export async function addPlayer(req, res) {
  try {
    const phone = normalizePhone(req.body?.phone)
    const password = String(req.body?.password || '')
    const username = String(req.body?.username || '').trim() || `Player${phone.slice(-4)}`
    const startingBalance = Number(
      req.body?.balance ?? req.body?.startingBalance ?? process.env.STARTING_BALANCE ?? 10000,
    )

    if (phone.length < 10 || password.length < 4) {
      return res.status(400).json({
        success: false,
        message: 'Valid 10-digit phone and password (min 4 chars) are required',
      })
    }

    if (await findPlayerByPhone(phone)) {
      return res.status(409).json({ success: false, message: 'Phone already registered' })
    }

    const player = await createPlayer({
      phone,
      username,
      passwordHash: await bcrypt.hash(password, 10),
      startingBalance: Number.isFinite(startingBalance) ? Math.max(0, startingBalance) : 0,
    })

    const wallet = await Wallet.findOne({
      $or: [{ userId: player._id }, { playerId: player._id }],
    }).lean()

    return res.status(201).json({
      success: true,
      message: 'Player created. They can sign in on the frontend.',
      data: {
        id: playerIdOf(player),
        username: player.username,
        phone: player.phone,
        balance: wallet?.balance ?? 0,
      },
    })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ success: false, message: 'Failed to create player' })
  }
}

async function adminAdjustPlayerBalance(req, res, { type, deltaSign }) {
  try {
    const playerId = String(req.body?.playerId || req.body?.userId || '').trim()
    const amount = Number(req.body?.amount)
    const remarks = String(req.body?.remarks || '').trim()

    if (!playerId || !mongoose.Types.ObjectId.isValid(playerId)) {
      return res.status(400).json({ success: false, message: 'Valid playerId is required' })
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'amount must be a positive number' })
    }

    const player = await findPlayerById(playerId)
    if (!player) {
      return res.status(404).json({ success: false, message: 'Player not found' })
    }

    const txId =
      String(req.body?.transactionId || '').trim() ||
      `ADM_${type === 'CREDIT' ? 'CR' : 'DB'}_${nanoid(16)}`

    const existingTx = await GapWalletTransaction.findOne({ transactionId: txId }).lean()
    if (existingTx) {
      return res.json({
        success: true,
        message: 'Duplicate transaction ignored',
        data: {
          playerId,
          balance: Number(existingTx.balanceAfter || 0),
          transactionId: txId,
          amount,
        },
      })
    }

    const session = await mongoose.startSession()
    let finalBalance = 0

    try {
      await session.withTransaction(async () => {
        const wallet = await adjustWallet(playerId, deltaSign * amount, session)
        finalBalance = Number(wallet.balance || 0)

        await GapWalletTransaction.create(
          [
            {
              transactionId: txId,
              userId: player._id,
              type,
              amount,
              status: 'SUCCESS',
              balanceAfter: finalBalance,
              rolledBack: false,
              rawPayload: req.body || {},
              requestMeta: { ip: req.ip, source: 'admin-api', adminId: req.adminId || null },
              provider: 'ADMIN',
              remarks,
            },
          ],
          { session },
        )
      })
    } catch (err) {
      if (err?.code === 11000) {
        const dup = await GapWalletTransaction.findOne({ transactionId: txId }).lean()
        return res.json({
          success: true,
          message: 'Duplicate transaction ignored',
          data: {
            playerId,
            balance: Number(dup?.balanceAfter || 0),
            transactionId: txId,
            amount,
          },
        })
      }
      if (err.code === 'INSUFFICIENT_BALANCE') {
        return res.status(400).json({
          success: false,
          message: 'Insufficient balance',
          data: { balance: Number(err.currentBalance || 0) },
        })
      }
      throw err
    } finally {
      await session.endSession()
    }

    return res.json({
      success: true,
      message: type === 'CREDIT' ? 'Player credited successfully' : 'Player debited successfully',
      data: {
        playerId,
        balance: finalBalance,
        transactionId: txId,
        amount,
      },
    })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ success: false, message: 'Failed to update player balance' })
  }
}

/** POST /api/admin/player/credit */
export async function creditPlayer(req, res) {
  return adminAdjustPlayerBalance(req, res, { type: 'CREDIT', deltaSign: 1 })
}

/** POST /api/admin/player/debit */
export async function debitPlayer(req, res) {
  return adminAdjustPlayerBalance(req, res, { type: 'DEBIT', deltaSign: -1 })
}

/** PUT /api/admin/player/wallet — set player wallet to an exact balance */
export async function updatePlayerWallet(req, res) {
  try {
    const playerId = String(req.body?.playerId || req.body?.userId || '').trim()
    const targetBalance = Number(req.body?.balance)

    if (!playerId || !mongoose.Types.ObjectId.isValid(playerId)) {
      return res.status(400).json({ success: false, message: 'Valid playerId is required' })
    }
    if (!Number.isFinite(targetBalance) || targetBalance < 0) {
      return res.status(400).json({
        success: false,
        message: 'balance must be a non-negative number',
      })
    }

    const player = await findPlayerById(playerId)
    if (!player) {
      return res.status(404).json({ success: false, message: 'Player not found' })
    }

    const wallet = await getWallet(playerId)
    const currentBalance = Number(wallet.balance || 0)
    const delta = targetBalance - currentBalance

    if (delta === 0) {
      return res.json({
        success: true,
        message: 'Wallet unchanged',
        data: { playerId, balance: currentBalance },
      })
    }

    const type = delta > 0 ? 'CREDIT' : 'DEBIT'
    const amount = Math.abs(delta)
    const remarks = String(req.body?.remarks || '').trim() || `Admin set wallet to ${targetBalance}`

    req.body = {
      ...req.body,
      playerId,
      amount,
      remarks,
    }

    return adminAdjustPlayerBalance(req, res, {
      type,
      deltaSign: delta > 0 ? 1 : -1,
    })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ success: false, message: 'Failed to update player wallet' })
  }
}

/** GET /api/admin/player/list */
export async function listPlayers(_req, res) {
  try {
    const players = await Player.find({}).sort({ createdAt: -1 }).lean()
    const ids = players.map((p) => p._id)
    const wallets = await Wallet.find({
      $or: [{ userId: { $in: ids } }, { playerId: { $in: ids } }],
    }).lean()
    const walletMap = Object.fromEntries(
      wallets.map((w) => [String(w.userId || w.playerId), Number(w.balance) || 0]),
    )

    const data = players.map((p) => ({
      id: String(p._id),
      username: p.username,
      phone: p.phone,
      balance: walletMap[String(p._id)] ?? 0,
      createdAt: p.createdAt,
      isActive: !Boolean(p.isSuspended),
      isSuspended: Boolean(p.isSuspended),
    }))

    return res.json({
      success: true,
      data,
      meta: {
        activePlayers: data.filter((p) => p.isActive).length,
      },
    })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ success: false, message: 'Failed to list players' })
  }
}

/** GET /api/admin/player/history?playerId= — wallet history for any player (admin) */
export async function adminPlayerHistory(req, res) {
  try {
    const playerId = String(req.query?.playerId || req.query?.userId || '').trim()
    if (!mongoose.Types.ObjectId.isValid(playerId)) {
      return res.status(400).json({ success: false, message: 'Valid playerId is required' })
    }

    const player = await findPlayerById(playerId)
    if (!player) {
      return res.status(404).json({ success: false, message: 'Player not found' })
    }

    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100)
    const oid = new mongoose.Types.ObjectId(playerId)
    const transactions = await GapWalletTransaction.find({
      userId: oid,
      type: { $in: ['DEBIT', 'CREDIT', 'debit', 'credit'] },
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean()

    const rows = transactions.map((t) => {
      const type = String(t.type || '').toUpperCase()
      return {
        id: String(t._id),
        kind: type,
        type,
        amount: Number(t.amount) || 0,
        balanceAfter: Number(t.balanceAfter) || 0,
        status: t.status || 'SUCCESS',
        gameId: t.gameId || '',
        roundId: t.roundId || '',
        transactionId: t.transactionId,
        rolledBack: Boolean(t.rolledBack),
        createdAt: t.createdAt,
      }
    })

    return res.json({
      success: true,
      data: {
        player: {
          id: playerIdOf(player),
          username: player.username,
          phone: player.phone,
        },
        feed: rows,
        transactions: rows,
      },
    })
  } catch (error) {
    console.error('[ADMIN] player history error', error)
    return res.status(500).json({ success: false, message: 'Failed to load player history' })
  }
}

/** POST or PUT /api/admin/player/suspend */
export async function togglePlayerSuspension(req, res) {
  try {
    const playerId = String(req.body?.playerId || req.body?.userId || '').trim()
    const isSuspended = req.body?.isSuspended !== undefined ? Boolean(req.body.isSuspended) : undefined

    if (!playerId || !mongoose.Types.ObjectId.isValid(playerId)) {
      return res.status(400).json({ success: false, message: 'Valid playerId is required' })
    }

    const player = await Player.findById(playerId)
    if (!player) {
      return res.status(404).json({ success: false, message: 'Player not found' })
    }

    player.isSuspended = isSuspended !== undefined ? isSuspended : !player.isSuspended
    await player.save()

    return res.json({
      success: true,
      message: player.isSuspended
        ? `Player ${player.username} has been suspended (login disabled)`
        : `Player ${player.username} has been reactivated`,
      data: {
        id: String(player._id),
        username: player.username,
        phone: player.phone,
        isSuspended: player.isSuspended,
      },
    })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ success: false, message: 'Failed to update player suspension' })
  }
}

async function deletePlayersInSession(objectIds, session) {
  const players = await Player.find({ _id: { $in: objectIds } })
    .session(session)
    .lean()
  if (!players.length) return []

  const foundIds = players.map((p) => p._id)
  await Promise.all([
    Player.deleteMany({ _id: { $in: foundIds } }, { session }),
    Wallet.deleteMany(
      { $or: [{ userId: { $in: foundIds } }, { playerId: { $in: foundIds } }] },
      { session },
    ),
    GapWalletTransaction.deleteMany({ userId: { $in: foundIds } }, { session }),
  ])

  return players
}

/** DELETE /api/admin/player/:id (or POST /api/admin/player/delete) */
export async function deletePlayer(req, res) {
  const playerId = String(
    req.params?.id || req.body?.playerId || req.body?.userId || req.query?.playerId || '',
  ).trim()

  if (!playerId || !mongoose.Types.ObjectId.isValid(playerId)) {
    return res.status(400).json({ success: false, message: 'Valid playerId is required' })
  }

  const session = await mongoose.startSession()
  let deletedPlayers = []

  try {
    await session.withTransaction(async () => {
      deletedPlayers = await deletePlayersInSession(
        [new mongoose.Types.ObjectId(playerId)],
        session,
      )
    })

    const deletedPlayer = deletedPlayers[0]
    if (!deletedPlayer) {
      return res.status(404).json({ success: false, message: 'Player not found' })
    }

    return res.json({
      success: true,
      message: `Player ${deletedPlayer.username} deleted`,
      data: {
        id: playerIdOf(deletedPlayer),
        username: deletedPlayer.username,
        phone: deletedPlayer.phone,
      },
    })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ success: false, message: 'Failed to delete player' })
  } finally {
    await session.endSession()
  }
}

/** POST /api/admin/player/bulk-delete (or DELETE /api/admin/player/bulk-delete) */
export async function deletePlayers(req, res) {
  const rawIds = Array.isArray(req.body?.playerIds)
    ? req.body.playerIds
    : Array.isArray(req.body?.ids)
      ? req.body.ids
      : null

  if (!rawIds) {
    return res.status(400).json({ success: false, message: 'playerIds array is required' })
  }

  const uniqueIds = [...new Set(rawIds.map((id) => String(id || '').trim()).filter(Boolean))]
  if (!uniqueIds.length) {
    return res.status(400).json({ success: false, message: 'Select at least one player to delete' })
  }

  if (uniqueIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
    return res.status(400).json({ success: false, message: 'One or more playerIds are invalid' })
  }

  const objectIds = uniqueIds.map((id) => new mongoose.Types.ObjectId(id))
  const session = await mongoose.startSession()
  let deletedPlayers = []

  try {
    await session.withTransaction(async () => {
      deletedPlayers = await deletePlayersInSession(objectIds, session)
    })

    if (!deletedPlayers.length) {
      return res.status(404).json({ success: false, message: 'No matching players found' })
    }

    const deletedIds = deletedPlayers.map((p) => playerIdOf(p))
    return res.json({
      success: true,
      message: `${deletedPlayers.length} player${deletedPlayers.length === 1 ? '' : 's'} deleted`,
      data: {
        deletedCount: deletedPlayers.length,
        deletedIds,
      },
    })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ success: false, message: 'Failed to delete players' })
  } finally {
    await session.endSession()
  }
}
