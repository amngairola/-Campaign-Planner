import mongoose from 'mongoose';
import {
  CAMPAIGN_EVENT_TYPES,
  CAMPAIGN_STATUSES,
  VALID_CAMPAIGN_STATUSES,
} from '../utils/campaignConstants.js';

const campaignSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Campaign title is required.'],
      trim: true,
      minlength: [3, 'Campaign title must be at least 3 characters long.'],
      maxlength: [150, 'Campaign title cannot exceed 150 characters.'],
    },
    eventType: {
      type: String,
      required: [true, 'Event type is required.'],
      enum: {
        values: CAMPAIGN_EVENT_TYPES,
        message: 'Invalid event type selected.',
      },
    },
    program: {
      type: String,
      required: [true, 'Program is required.'],
      trim: true,
      minlength: [2, 'Program must be at least 2 characters long.'],
      maxlength: [120, 'Program cannot exceed 120 characters.'],
    },
    eventDate: {
      type: Date,
      required: [true, 'Event date is required.'],
    },
    eventTime: {
      type: String,
      required: [true, 'Event time is required.'],
      trim: true,
      match: [
        /^(([01]\d|2[0-3]):[0-5]\d|(1[0-2]|0?[1-9]):[0-5]\d\s?(AM|PM))$/i,
        'Event time must be in HH:MM or h:mm AM/PM format.',
      ],
    },
    audience: {
      type: String,
      required: [true, 'Target audience is required.'],
      trim: true,
      minlength: [2, 'Target audience must be at least 2 characters long.'],
      maxlength: [200, 'Target audience cannot exceed 200 characters.'],
    },
    registrationGoal: {
      type: Number,
      required: [true, 'Registration goal is required.'],
      min: [1, 'Registration goal must be at least 1.'],
      max: [1000000, 'Registration goal cannot exceed 1,000,000.'],
      validate: {
        validator: Number.isInteger,
        message: 'Registration goal must be a whole number.',
      },
    },
    paidBudget: {
      type: Number,
      required: [true, 'Paid budget is required.'],
      min: [0, 'Paid budget cannot be negative.'],
      max: [10000000, 'Paid budget cannot exceed 10,000,000.'],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Campaign owner is required.'],
      immutable: true,
    },
    status: {
      type: String,
      enum: {
        values: VALID_CAMPAIGN_STATUSES,
        message: 'Invalid campaign status.',
      },
      default: CAMPAIGN_STATUSES.DRAFT,
      required: true,
    },
    launchStatus: {
      type: String,
      enum: ['NOT_LAUNCHED', 'LAUNCHED'],
      default: 'NOT_LAUNCHED',
      required: true,
    },
    launchedAt: {
      type: Date,
      default: null,
    },
    launchedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    launchReference: {
      type: String,
      default: undefined,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        ret.createdBy = ret.createdBy?.toString ? ret.createdBy.toString() : ret.createdBy;
        ret.launchedBy = ret.launchedBy?.toString ? ret.launchedBy.toString() : ret.launchedBy;
        ret.launchReference = ret.launchReference || null;
        delete ret._id;
        return ret;
      },
    },
  }
);

campaignSchema.index({ createdBy: 1, createdAt: -1 });
campaignSchema.index({ createdBy: 1, status: 1 });
campaignSchema.index({ createdBy: 1, launchStatus: 1, launchedAt: -1 });
campaignSchema.index(
  { launchReference: 1 },
  {
    unique: true,
    partialFilterExpression: { launchReference: { $type: 'string' } },
  }
);
campaignSchema.index({ eventDate: 1 });

const Campaign = mongoose.model('Campaign', campaignSchema);

export default Campaign;
