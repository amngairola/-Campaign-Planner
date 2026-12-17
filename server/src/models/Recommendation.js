import mongoose from 'mongoose';
import { RECOMMENDATION_CHANNELS } from '../ai/schemas.js';

const recommendationSchema = new mongoose.Schema(
  {
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      required: [true, 'Campaign reference is required.'],
      immutable: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner reference is required.'],
      immutable: true,
    },
    channel: {
      type: String,
      required: [true, 'Channel is required.'],
      enum: {
        values: RECOMMENDATION_CHANNELS,
        message: 'Unsupported recommendation channel.',
      },
    },
    audience: {
      type: String,
      required: [true, 'Target audience is required.'],
      trim: true,
      maxlength: 300,
    },
    reason: {
      type: String,
      required: [true, 'Recommendation reason is required.'],
      trim: true,
      maxlength: 600,
    },
    budget: {
      type: Number,
      required: [true, 'Budget is required.'],
      min: [0, 'Budget cannot be negative.'],
    },
    costPerRegistration: {
      type: Number,
      required: [true, 'Cost per registration is required.'],
      min: [1, 'Cost per registration must be greater than 0.'],
    },
    estimatedRegistrations: {
      type: Number,
      required: [true, 'Estimated registrations is required.'],
      min: [0, 'Estimated registrations cannot be negative.'],
      validate: {
        validator: Number.isInteger,
        message: 'Estimated registrations must be an integer.',
      },
    },
    selected: {
      type: Boolean,
      default: false,
      required: true,
    },
    approved: {
      type: Boolean,
      default: false,
      required: true,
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
        ret.createdBy = ret.createdBy?.toString ? ret.createdBy.toString() : ret.createdBy;
        delete ret._id;
        return ret;
      },
    },
  }
);

recommendationSchema.index({ campaignId: 1, createdAt: 1 });
recommendationSchema.index({ campaignId: 1, createdBy: 1 });

const Recommendation = mongoose.model('Recommendation', recommendationSchema);

export default Recommendation;
