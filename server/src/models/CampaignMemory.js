import mongoose from 'mongoose';
import { VALID_MEMORY_TYPES } from '../utils/memoryConstants.js';

const campaignMemorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required.'],
      immutable: true,
    },
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      default: null,
    },
    memoryType: {
      type: String,
      required: [true, 'Memory type is required.'],
      enum: {
        values: VALID_MEMORY_TYPES,
        message: 'Invalid memory type.',
      },
    },
    content: {
      type: String,
      required: [true, 'Memory content is required.'],
      trim: true,
      minlength: [3, 'Memory content must be at least 3 characters long.'],
      maxlength: [2000, 'Memory content cannot exceed 2000 characters.'],
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        ret.userId = ret.userId?.toString ? ret.userId.toString() : ret.userId;
        ret.campaignId = ret.campaignId?.toString ? ret.campaignId.toString() : ret.campaignId;
        delete ret._id;
        return ret;
      },
    },
  }
);

campaignMemorySchema.index({ userId: 1, memoryType: 1, createdAt: -1 });
campaignMemorySchema.index({ userId: 1, campaignId: 1, createdAt: -1 });

const CampaignMemory = mongoose.model('CampaignMemory', campaignMemorySchema);

export default CampaignMemory;
