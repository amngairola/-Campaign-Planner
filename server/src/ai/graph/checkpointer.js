import {
  BaseCheckpointSaver,
  WRITES_IDX_MAP,
  compareWritesSortKeys,
  copyCheckpoint,
  getCheckpointId,
  maxChannelVersion,
  writesSortKey,
} from '@langchain/langgraph-checkpoint';
import { TASKS } from '@langchain/langgraph-checkpoint';
import {
  CheckpointModel,
  CheckpointWriteModel,
} from '../../models/WorkflowCheckpoint.js';

function encodeBytes(bytes) {
  return Buffer.from(bytes).toString('base64');
}

function decodeBytes(encoded) {
  return new Uint8Array(Buffer.from(encoded, 'base64'));
}

/**
 * Persistent MongoDB checkpointer backed by the application's Mongoose connection.
 * Preserves LangGraph interrupt/resume state across server restarts.
 */
export class MongooseCheckpointSaver extends BaseCheckpointSaver {
  async _deserializeWrites(docs) {
    const keyed = docs.map((doc) => ({
      key: writesSortKey(doc.taskPath ?? '', doc.taskId, doc.idx),
      doc,
    }));
    keyed.sort((a, b) => compareWritesSortKeys(a.key, b.key));

    return Promise.all(
      keyed.map(async ({ doc }) => [
        doc.taskId,
        doc.channel,
        await this.serde.loadsTyped(doc.type, decodeBytes(doc.value)),
      ])
    );
  }

  async _migratePendingSends(mutableCheckpoint, threadId, checkpointNs, parentCheckpointId) {
    const parentWrites = await CheckpointWriteModel.find({
      threadId,
      checkpointNs,
      checkpointId: parentCheckpointId,
      channel: TASKS,
    }).lean();

    const pendingSends = await Promise.all(
      parentWrites.map((doc) => this.serde.loadsTyped(doc.type, decodeBytes(doc.value)))
    );

    mutableCheckpoint.channel_values ??= {};
    mutableCheckpoint.channel_values[TASKS] = pendingSends;
    mutableCheckpoint.channel_versions ??= {};
    mutableCheckpoint.channel_versions[TASKS] =
      Object.keys(mutableCheckpoint.channel_versions).length > 0
        ? maxChannelVersion(...Object.values(mutableCheckpoint.channel_versions))
        : this.getNextVersion(undefined);
  }

  async _buildTuple(doc) {
    const checkpoint = await this.serde.loadsTyped(doc.type, decodeBytes(doc.checkpoint));
    if (checkpoint.v < 4 && doc.parentCheckpointId) {
      await this._migratePendingSends(
        checkpoint,
        doc.threadId,
        doc.checkpointNs,
        doc.parentCheckpointId
      );
    }

    const writeDocs = await CheckpointWriteModel.find({
      threadId: doc.threadId,
      checkpointNs: doc.checkpointNs,
      checkpointId: doc.checkpointId,
    }).lean();

    const pendingWrites = await this._deserializeWrites(writeDocs);
    const metadata = await this.serde.loadsTyped(doc.metadataType, decodeBytes(doc.metadata));

    const tuple = {
      config: {
        configurable: {
          thread_id: doc.threadId,
          checkpoint_ns: doc.checkpointNs,
          checkpoint_id: doc.checkpointId,
        },
      },
      checkpoint,
      metadata,
      pendingWrites,
    };

    if (doc.parentCheckpointId) {
      tuple.parentConfig = {
        configurable: {
          thread_id: doc.threadId,
          checkpoint_ns: doc.checkpointNs,
          checkpoint_id: doc.parentCheckpointId,
        },
      };
    }

    return tuple;
  }

  async getTuple(config) {
    const threadId = config.configurable?.thread_id;
    const checkpointNs = config.configurable?.checkpoint_ns ?? '';
    const checkpointId = getCheckpointId(config);

    if (!threadId) {
      return undefined;
    }

    const query = { threadId, checkpointNs };
    if (checkpointId) {
      query.checkpointId = checkpointId;
    }

    const doc = await CheckpointModel.findOne(query)
      .sort({ checkpointId: -1 })
      .lean();

    if (!doc) {
      return undefined;
    }

    return this._buildTuple(doc);
  }

  async *list(config, options = {}) {
    const { before, limit, filter } = options;
    const query = {};

    if (config?.configurable?.thread_id !== undefined) {
      query.threadId = config.configurable.thread_id;
    }
    if (config?.configurable?.checkpoint_ns !== undefined) {
      query.checkpointNs = config.configurable.checkpoint_ns;
    }
    if (config?.configurable?.checkpoint_id !== undefined) {
      query.checkpointId = config.configurable.checkpoint_id;
    } else if (before?.configurable?.checkpoint_id) {
      query.checkpointId = { $lt: before.configurable.checkpoint_id };
    }

    const docs = await CheckpointModel.find(query).sort({ checkpointId: -1 }).lean();

    let remaining = limit;
    for (const doc of docs) {
      const tuple = await this._buildTuple(doc);
      if (
        filter &&
        !Object.entries(filter).every(([key, value]) => tuple.metadata?.[key] === value)
      ) {
        continue;
      }

      if (remaining !== undefined) {
        if (remaining <= 0) break;
        remaining -= 1;
      }

      yield tuple;
    }
  }

  async put(config, checkpoint, metadata) {
    const preparedCheckpoint = copyCheckpoint(checkpoint);
    const threadId = config.configurable?.thread_id;
    const checkpointNs = config.configurable?.checkpoint_ns ?? '';

    if (!threadId) {
      throw new Error(
        'Failed to put checkpoint: RunnableConfig.configurable.thread_id is required.'
      );
    }

    const [[type, serializedCheckpoint], [metadataType, serializedMetadata]] =
      await Promise.all([
        this.serde.dumpsTyped(preparedCheckpoint),
        this.serde.dumpsTyped(metadata),
      ]);

    await CheckpointModel.findOneAndUpdate(
      {
        threadId,
        checkpointNs,
        checkpointId: checkpoint.id,
      },
      {
        $set: {
          parentCheckpointId: config.configurable?.checkpoint_id ?? null,
          type,
          checkpoint: encodeBytes(serializedCheckpoint),
          metadataType,
          metadata: encodeBytes(serializedMetadata),
        },
      },
      { upsert: true, new: true }
    );

    return {
      configurable: {
        thread_id: threadId,
        checkpoint_ns: checkpointNs,
        checkpoint_id: checkpoint.id,
      },
    };
  }

  async putWrites(config, writes, taskId, taskPath = '') {
    const threadId = config.configurable?.thread_id;
    const checkpointNs = config.configurable?.checkpoint_ns ?? '';
    const checkpointId = config.configurable?.checkpoint_id;

    if (!threadId || !checkpointId) {
      throw new Error(
        'Failed to put writes: thread_id and checkpoint_id are required in configurable.'
      );
    }

    await Promise.all(
      writes.map(async ([channel, value], idx) => {
        const [type, serializedValue] = await this.serde.dumpsTyped(value);
        const mappedIdx = WRITES_IDX_MAP[channel] ?? idx;

        await CheckpointWriteModel.findOneAndUpdate(
          {
            threadId,
            checkpointNs,
            checkpointId,
            taskId,
            idx: mappedIdx,
          },
          {
            $set: {
              channel,
              type,
              value: encodeBytes(serializedValue),
              taskPath: taskPath ?? '',
            },
          },
          { upsert: true }
        );
      })
    );
  }

  async deleteThread(threadId) {
    await Promise.all([
      CheckpointModel.deleteMany({ threadId }),
      CheckpointWriteModel.deleteMany({ threadId }),
    ]);
  }
}

export const mongooseCheckpointer = new MongooseCheckpointSaver();
