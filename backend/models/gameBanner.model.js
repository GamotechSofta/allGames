import mongoose from 'mongoose'

const gameBannerSchema = new mongoose.Schema(
  {
    gameId: { type: String, required: true, unique: true, trim: true, uppercase: true },
    gameName: { type: String, default: '', trim: true },
    thumbnail: { type: String, required: true, trim: true },
  },
  { timestamps: true },
)

export const GameBanner =
  mongoose.models.GameBanner || mongoose.model('GameBanner', gameBannerSchema)
