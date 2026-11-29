import { Router } from 'express'
import multer from 'multer'
import { adminRequired, adminLogin } from '../middleware/adminAuth.js'
import {
  addPlayer,
  creditPlayer,
  debitPlayer,
  deletePlayer,
  deletePlayers,
  listPlayers,
  updatePlayerWallet,
  togglePlayerSuspension,
  adminPlayerHistory,
} from '../controllers/player.controller.js'
import {
  addHeroBanner,
  deleteHeroBanner,
  listHeroBanners,
  toggleHeroBanner,
  updateHeroBanner,
  uploadHeroBannerImage,
  upsertGameBanner,
  resetGameBanner,
} from '../controllers/heroBanner.controller.js'

const uploadBanner = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      cb(null, true)
    } else {
      cb(new Error('Only image files are allowed'))
    }
  },
})

const router = Router()

router.post('/login', adminLogin)
router.post('/player/add', adminRequired, addPlayer)
router.post('/player/credit', adminRequired, creditPlayer)
router.post('/player/debit', adminRequired, debitPlayer)
router.post('/player/wallet', adminRequired, updatePlayerWallet)
router.put('/player/wallet', adminRequired, updatePlayerWallet)
router.post('/player/suspend', adminRequired, togglePlayerSuspension)
router.put('/player/suspend', adminRequired, togglePlayerSuspension)
router.post('/player/delete', adminRequired, deletePlayer)
router.post('/player/bulk-delete', adminRequired, deletePlayers)
router.delete('/player/bulk-delete', adminRequired, deletePlayers)
router.delete('/player/:id', adminRequired, deletePlayer)
router.get('/player/history', adminRequired, adminPlayerHistory)
router.get('/player/list', adminRequired, listPlayers)

router.get('/hero-banners', adminRequired, listHeroBanners)
router.post('/hero-banners/upload', adminRequired, uploadBanner.single('file'), uploadHeroBannerImage)
router.post('/hero-banners', adminRequired, addHeroBanner)
router.put('/hero-banners/:id', adminRequired, updateHeroBanner)
router.put('/hero-banners/:id/toggle', adminRequired, toggleHeroBanner)
router.delete('/hero-banners/:id', adminRequired, deleteHeroBanner)

router.put('/game-banners/:gameId', adminRequired, uploadBanner.single('file'), upsertGameBanner)
router.delete('/game-banners/:gameId', adminRequired, resetGameBanner)

export default router

