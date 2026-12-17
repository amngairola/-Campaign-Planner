import mongoose from 'mongoose';

const checkpointSchema = new mongoose.Schema(
  {
    threadId: { type: String, required: true },
    checkpointNs: { type: String, default: '' },
    checkpointId: { type: String, required: true },
    parentCheckpointId: { type: String, default: null },
    type: { type: String, required: true },
    checkpoint: { type: String, required: true },
    metadataType: { type: String, required: true },
    metadata: { type: String, required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

checkpointSchema.index(
  { threadId: 1, checkpointNs: 1, checkpointId: 1 },
  { unique: true }
);

const checkpointWriteSchema = new mongoose.Schema(
  {
    threadId: { type: String, required: true },
    checkpointNs: { type: String, default: '' },
    checkpointId: { type: String, required: true },
    taskId: { type: String, required: true },
    idx: { type: Number, required: true },
    channel: { type: String, required: true },
    type: { type: String, required: true },
    value: { type: String, required: true },
    taskPath: { type: String, default: '' },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

checkpointWriteSchema.index(
  { threadId: 1, checkpointNs: 1, checkpointId: 1, taskId: 1, idx: 1 },
  { unique: true }
);

export const CheckpointModel = mongoose.model('LangGraphCheckpoint', checkpointSchema);
export const CheckpointWriteModel = mongoose.model(
  'LangGraphCheckpointWrite',
  checkpointWriteSchema
);
