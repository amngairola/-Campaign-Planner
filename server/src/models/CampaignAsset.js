import mongoose from 'mongoose';
import {
  ASSET_STATUSES,
  VALID_ASSET_TYPES,
} from '../ai/assets/assetSchemas.js';
import { RECOMMENDATION_CHANNELS } from '../ai/schemas.js';

const approvalHistoryEntrySchema = new mongoose.Schema(
  {
    version: { type: Number, required: true },
    approvedAt: { type: Date, required: true },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    content: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { _id: false }
);

const campaignAssetSchema = new mongoose.Schema(
  {
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      required: [true, 'Campaign reference is required.'],
      immutable: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner reference is required.'],
      immutable: true,
    },
    assetType: {
      type: String,
      required: [true, 'Asset type is required.'],
      enum: {
        values: VALID_ASSET_TYPES,
        message: 'Invalid asset type.',
      },
      immutable: true,
    },
    channel: {
      type: String,
      enum: {
        values: [...RECOMMENDATION_CHANNELS, null],
        message: 'Invalid channel.',
      },
      default: null,
    },
    content: {
      type: mongoose.Schema.Types.Mixed,
      required: [true, 'Asset content is required.'],
    },
    status: {
      type: String,
      enum: Object.values(ASSET_STATUSES),
      default: ASSET_STATUSES.DRAFT,
      required: true,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
      required: true,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvalHistory: {
      type: [approvalHistoryEntrySchema],
      default: [],
    },
    provider: {
      type: String,
      enum: ['template', 'llm'],
      default: 'template',
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        ret.campaignId = ret.campaignId?.toString ? ret.campaignId.toString() : ret.campaignId;
        ret.userId = ret.userId?.toString ? ret.userId.toString() : ret.userId;
        ret.approvedBy = ret.approvedBy?.toString ? ret.approvedBy.toString() : ret.approvedBy;
        delete ret._id;
        return ret;
      },
    },
  }
);

campaignAssetSchema.index(
  { campaignId: 1, assetType: 1, channel: 1 },
  { unique: true }
);
campaignAssetSchema.index({ userId: 1, campaignId: 1 });

const CampaignAsset = mongoose.model('CampaignAsset', campaignAssetSchema);

export default CampaignAsset;
