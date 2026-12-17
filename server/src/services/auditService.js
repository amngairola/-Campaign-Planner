import AuditLog from '../models/AuditLog.js';

/**
 * Persists a server-authored audit trail record for workflow and approval decisions.
 */
export async function recordAuditLog({ userId, campaignId, action, decision = 'NONE', details = {} }) {
  const entry = await AuditLog.create({
    userId,
    campaignId,
    action,
    decision,
    details,
  });

  return entry.toJSON();
}

export async function getCampaignAuditLogs(campaignId, limit = 25) {
  const logs = await AuditLog.find({ campaignId })
    .sort({ timestamp: -1 })
    .limit(limit)
    .populate('userId', 'name email role');

  return logs.map((doc) => {
    const json = doc.toJSON();
    if (doc.userId && typeof doc.userId === 'object' && doc.userId.name) {
      json.actor = {
        id: doc.userId._id.toString(),
        name: doc.userId.name,
        email: doc.userId.email,
        role: doc.userId.role,
      };
      json.userId = doc.userId._id.toString();
    }
    return json;
  });
}
