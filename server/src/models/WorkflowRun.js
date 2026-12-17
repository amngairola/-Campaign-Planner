import mongoose from 'mongoose';

const workflowRunSchema = new mongoose.Schema(
  {
    threadId: {
      type: String,
      required: true,
      unique: true,
    },
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    workflowStatus: {
      type: String,
      enum: [
        'IDLE',
        'PENDING_APPROVAL',
        'APPROVED',
        'REJECTED',
        'VALIDATION_FAILED',
        'COMPLETED',
        'FAILED',
      ],
      default: 'IDLE',
      required: true,
    },
    approvalDecision: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', null],
      default: null,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    pendingPlan: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    validationErrors: {
      type: [String],
      default: [],
    },
    provider: {
      type: String,
      default: 'template',
    },
    fallbackUsed: {
      type: Boolean,
      default: false,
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
        ret.approvedBy = ret.approvedBy?.toString ? ret.approvedBy.toString() : ret.approvedBy;
        ret.rejectedBy = ret.rejectedBy?.toString ? ret.rejectedBy.toString() : ret.rejectedBy;
        delete ret._id;
        return ret;
      },
    },
  }
);

workflowRunSchema.index({ campaignId: 1, createdAt: -1 });

const WorkflowRun = mongoose.model('WorkflowRun', workflowRunSchema);

export default WorkflowRun;
