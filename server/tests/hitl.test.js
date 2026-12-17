import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { Command } from '@langchain/langgraph';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-edmo360-phase5-suite';
process.env.JWT_EXPIRES_IN = '1d';
process.env.COOKIE_NAME = 'edmo360_token';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.AI_PROVIDER = 'template';
process.env.GEMINI_API_KEY = '';
process.env.GOOGLE_API_KEY = '';

const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { default: User } = await import('../src/models/User.js');
const { default: Campaign } = await import('../src/models/Campaign.js');
const { default: Recommendation } = await import('../src/models/Recommendation.js');
const { default: WorkflowRun } = await import('../src/models/WorkflowRun.js');
const { default: AuditLog } = await import('../src/models/AuditLog.js');
const {
  CheckpointModel,
  CheckpointWriteModel,
} = await import('../src/models/WorkflowCheckpoint.js');
const { ROLES } = await import('../src/utils/roles.js');
const { ZERO_BUDGET_CHANNELS } = await import('../src/ai/schemas.js');
const { MongooseCheckpointSaver } = await import('../src/ai/graph/checkpointer.js');
const { createCampaignGraph } = await import('../src/ai/graph/campaignGraph.js');

const SAMPLE_BRIEF = {
  title: 'Spring 2027 Engineering Campus Tour',
  eventType: 'CAMPUS_TOUR',
  program: 'B.S. Computer Science',
  eventDate: '2027-04-12',
  eventTime: '10:00',
  audience: 'Admitted and prospective engineering students',
  registrationGoal: 120,
  paidBudget: 5000,
};

async function setupCampaignWithSelectedRec(app, email = 'hitl@connected.edu') {
  const agent = request.agent(app);
  const regRes = await agent.post('/api/auth/register').send({
    name: 'Maya Lin',
    email,
    password: 'Password123!',
  });
  assert.equal(regRes.status, 201);

  const campRes = await agent.post('/api/campaigns').send(SAMPLE_BRIEF);
  assert.equal(campRes.status, 201);
  const campaign = campRes.body.data;

  const genRes = await agent.post(`/api/campaigns/${campaign.id}/recommendations/generate`);
  assert.equal(genRes.status, 201);

  const paidRec = genRes.body.data.find((r) => !ZERO_BUDGET_CHANNELS.has(r.channel));
  assert.ok(paidRec);

  const selectRes = await agent
    .patch(`/api/campaigns/${campaign.id}/recommendations/${paidRec.id}`)
    .send({ selected: true });
  assert.equal(selectRes.status, 200);

  return { agent, user: regRes.body.user, campaign, paidRec };
}

describe('EDMO 360 Phase 5 Human-in-the-Loop (HITL) Approval Workflow', () => {
  let mongoServer;
  let app;

  before(async () => {
    mongoServer = await MongoMemoryServer.create({
      instance: {
        launchTimeout: 60000,
      },
    });
    process.env.MONGODB_URI = mongoServer.getUri();
    await connectDB(process.env.MONGODB_URI);
    app = createApp();
  });

  beforeEach(async () => {
    await Promise.all([
      CheckpointModel.deleteMany({}),
      CheckpointWriteModel.deleteMany({}),
      AuditLog.deleteMany({}),
      WorkflowRun.deleteMany({}),
      Recommendation.deleteMany({}),
      Campaign.deleteMany({}),
      User.deleteMany({}),
    ]);
  });

  after(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it('pauses workflow at approval interrupt and stores persistent thread_id without premature approval', async () => {
    const { agent, campaign } = await setupCampaignWithSelectedRec(app);

    const runRes = await agent
      .post(`/api/campaigns/${campaign.id}/workflow/run`)
      .send({ skipGeneration: true, requireApproval: true });

    assert.equal(runRes.status, 200);
    const data = runRes.body.data;
    assert.equal(data.workflowStatus, 'PENDING_APPROVAL');
    assert.equal(data.approvalDecision, 'PENDING');
    assert.equal(data.campaignStatus, 'PLANNING');
    assert.ok(data.threadId);
    assert.ok(data.pendingPlan);
    assert.equal(data.pendingPlan.selectedRecommendations.length, 1);

    const dbCampaign = await Campaign.findById(campaign.id);
    assert.equal(dbCampaign.status, 'PLANNING');

    const dbRun = await WorkflowRun.findOne({ threadId: data.threadId });
    assert.ok(dbRun);
    assert.equal(dbRun.workflowStatus, 'PENDING_APPROVAL');

    const checkpoint = await CheckpointModel.findOne({ threadId: data.threadId });
    assert.ok(checkpoint);
  });

  it('resumes paused workflow on approve using the same thread_id and writes audit log', async () => {
    const { agent, user, campaign } = await setupCampaignWithSelectedRec(app);

    const runRes = await agent
      .post(`/api/campaigns/${campaign.id}/workflow/run`)
      .send({ skipGeneration: true, requireApproval: true });
    const originalThreadId = runRes.body.data.threadId;

    const approveRes = await agent.post(`/api/campaigns/${campaign.id}/workflow/approve`);
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data.threadId, originalThreadId);
    assert.equal(approveRes.body.data.workflowStatus, 'COMPLETED');
    assert.equal(approveRes.body.data.approvalDecision, 'APPROVED');
    assert.equal(approveRes.body.data.campaignStatus, 'APPROVED');
    assert.equal(approveRes.body.data.approvedBy, user.id);
    assert.ok(approveRes.body.data.approvedAt);

    const dbCampaign = await Campaign.findById(campaign.id);
    assert.equal(dbCampaign.status, 'APPROVED');

    const approvedRecs = await Recommendation.find({ campaignId: campaign.id, approved: true });
    assert.equal(approvedRecs.length, 1);

    const auditEntry = await AuditLog.findOne({
      campaignId: campaign.id,
      action: 'PLAN_APPROVED',
    });
    assert.ok(auditEntry);
    assert.equal(auditEntry.userId.toString(), user.id);
    assert.equal(auditEntry.decision, 'APPROVED');
    assert.equal(auditEntry.details.threadId, originalThreadId);
  });

  it('resumes paused workflow on reject using the same thread_id and records rejection reason', async () => {
    const { agent, user, campaign } = await setupCampaignWithSelectedRec(app);

    const runRes = await agent
      .post(`/api/campaigns/${campaign.id}/workflow/run`)
      .send({ skipGeneration: true, requireApproval: true });
    const originalThreadId = runRes.body.data.threadId;

    const rejectRes = await agent
      .post(`/api/campaigns/${campaign.id}/workflow/reject`)
      .send({ reason: 'Increase Meta budget before approval.' });

    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body.data.threadId, originalThreadId);
    assert.equal(rejectRes.body.data.workflowStatus, 'REJECTED');
    assert.equal(rejectRes.body.data.approvalDecision, 'REJECTED');
    assert.equal(rejectRes.body.data.campaignStatus, 'DRAFT');
    assert.equal(rejectRes.body.data.rejectionReason, 'Increase Meta budget before approval.');

    const auditEntry = await AuditLog.findOne({
      campaignId: campaign.id,
      action: 'PLAN_REJECTED',
    });
    assert.ok(auditEntry);
    assert.equal(auditEntry.userId.toString(), user.id);
    assert.equal(auditEntry.decision, 'REJECTED');
    assert.equal(
      auditEntry.details.rejectionReason,
      'Increase Meta budget before approval.'
    );
  });

  it('rejects duplicate approval attempts with HTTP 409', async () => {
    const { agent, campaign } = await setupCampaignWithSelectedRec(app);

    await agent
      .post(`/api/campaigns/${campaign.id}/workflow/run`)
      .send({ skipGeneration: true, requireApproval: true });

    const firstApprove = await agent.post(`/api/campaigns/${campaign.id}/workflow/approve`);
    assert.equal(firstApprove.status, 200);

    const secondApprove = await agent.post(`/api/campaigns/${campaign.id}/workflow/approve`);
    assert.equal(secondApprove.status, 409);
  });

  it('rejects approval of an invalid plan or when workflow is not awaiting approval', async () => {
    const { agent, campaign, paidRec } = await setupCampaignWithSelectedRec(app);

    // No workflow waiting yet -> 409
    const notWaiting = await agent.post(`/api/campaigns/${campaign.id}/workflow/approve`);
    assert.equal(notWaiting.status, 409);

    // Pause valid workflow, then corrupt selection count in DB to 0 selected
    await agent
      .post(`/api/campaigns/${campaign.id}/workflow/run`)
      .send({ skipGeneration: true, requireApproval: true });

    await Recommendation.findByIdAndUpdate(paidRec.id, { selected: false });

    const invalidApprove = await agent.post(`/api/campaigns/${campaign.id}/workflow/approve`);
    assert.equal(invalidApprove.status, 400);

    const dbCampaign = await Campaign.findById(campaign.id);
    assert.notEqual(dbCampaign.status, 'APPROVED');
  });

  it('forbids unauthorized users and non-owners from approving, rejecting, or reading status', async () => {
    const { agent: ownerAgent, campaign } = await setupCampaignWithSelectedRec(
      app,
      'owner@connected.edu'
    );
    await ownerAgent
      .post(`/api/campaigns/${campaign.id}/workflow/run`)
      .send({ skipGeneration: true, requireApproval: true });

    // Unauthenticated -> 401
    assert.equal(
      (await request(app).post(`/api/campaigns/${campaign.id}/workflow/approve`)).status,
      401
    );
    assert.equal(
      (await request(app).post(`/api/campaigns/${campaign.id}/workflow/reject`)).status,
      401
    );
    assert.equal(
      (await request(app).get(`/api/campaigns/${campaign.id}/workflow/status`)).status,
      401
    );

    // Another MARKETING_USER (non-owner) -> 403
    const otherAgent = request.agent(app);
    await otherAgent.post('/api/auth/register').send({
      name: 'Other Marketer',
      email: 'other@connected.edu',
      password: 'Password123!',
    });

    assert.equal(
      (await otherAgent.post(`/api/campaigns/${campaign.id}/workflow/approve`)).status,
      403
    );
    assert.equal(
      (await otherAgent.post(`/api/campaigns/${campaign.id}/workflow/reject`)).status,
      403
    );
    assert.equal(
      (await otherAgent.get(`/api/campaigns/${campaign.id}/workflow/status`)).status,
      403
    );

    // ADMISSIONS_ADVISOR -> 403
    await User.create({
      name: 'David Morales',
      email: 'advisor@connected.edu',
      password: 'Password123!',
      role: ROLES.ADMISSIONS_ADVISOR,
    });
    const advisorAgent = request.agent(app);
    await advisorAgent.post('/api/auth/login').send({
      email: 'advisor@connected.edu',
      password: 'Password123!',
    });

    assert.equal(
      (await advisorAgent.post(`/api/campaigns/${campaign.id}/workflow/approve`)).status,
      403
    );
    assert.equal(
      (await advisorAgent.post(`/api/campaigns/${campaign.id}/workflow/reject`)).status,
      403
    );
    assert.equal(
      (await advisorAgent.get(`/api/campaigns/${campaign.id}/workflow/status`)).status,
      403
    );
  });

  it('persists paused workflow state in MongoDB so a freshly compiled graph instance can resume it', async () => {
    const { agent, user, campaign } = await setupCampaignWithSelectedRec(app);

    const runRes = await agent
      .post(`/api/campaigns/${campaign.id}/workflow/run`)
      .send({ skipGeneration: true, requireApproval: true });
    const threadId = runRes.body.data.threadId;

    // Simulate server restart by creating a brand-new checkpointer and compiled graph instance
    const freshCheckpointer = new MongooseCheckpointSaver();
    const restartedGraph = createCampaignGraph({ checkpointer: freshCheckpointer });

    const savedState = await restartedGraph.getState({ configurable: { thread_id: threadId } });
    assert.ok(savedState.tasks.some((task) => task.interrupts?.length > 0));

    const resumed = await restartedGraph.invoke(
      new Command({ resume: { decision: 'APPROVED', userId: user.id } }),
      { configurable: { thread_id: threadId, userId: user.id } }
    );

    assert.equal(resumed.workflowStatus, 'COMPLETED');
    assert.equal(resumed.approvalDecision, 'APPROVED');

    // Status endpoint also returns persisted MongoDB run & audit trail
    const statusRes = await agent.get(`/api/campaigns/${campaign.id}/workflow/status`);
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.data.threadId, threadId);
    assert.equal(statusRes.body.data.workflowStatus, 'PENDING_APPROVAL');
    assert.ok(statusRes.body.data.auditLogs.length >= 1);
  });

  it('allows revising a rejected campaign plan and completing a new approval workflow', async () => {
    const { agent, campaign, paidRec } = await setupCampaignWithSelectedRec(app);

    const firstRun = await agent
      .post(`/api/campaigns/${campaign.id}/workflow/run`)
      .send({ skipGeneration: true, requireApproval: true });
    const firstThreadId = firstRun.body.data.threadId;

    const rejectRes = await agent
      .post(`/api/campaigns/${campaign.id}/workflow/reject`)
      .send({ reason: 'Adjust paid budget before launch.' });
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body.data.workflowStatus, 'REJECTED');
    assert.equal(rejectRes.body.data.campaignStatus, 'DRAFT');

    // Cannot approve the rejected thread directly
    const directApproveAfterReject = await agent.post(
      `/api/campaigns/${campaign.id}/workflow/approve`
    );
    assert.equal(directApproveAfterReject.status, 409);

    // Revise recommendation budget within paidBudget cap
    const reviseRes = await agent
      .patch(`/api/campaigns/${campaign.id}/recommendations/${paidRec.id}`)
      .send({ budget: Math.max(100, paidRec.budget - 250) });
    assert.equal(reviseRes.status, 200);

    // Start new approval workflow
    const secondRun = await agent
      .post(`/api/campaigns/${campaign.id}/workflow/run`)
      .send({ skipGeneration: true, requireApproval: true });
    assert.equal(secondRun.status, 200);
    assert.equal(secondRun.body.data.workflowStatus, 'PENDING_APPROVAL');
    assert.notEqual(secondRun.body.data.threadId, firstThreadId);

    const finalApprove = await agent.post(`/api/campaigns/${campaign.id}/workflow/approve`);
    assert.equal(finalApprove.status, 200);
    assert.equal(finalApprove.body.data.workflowStatus, 'COMPLETED');
    assert.equal(finalApprove.body.data.campaignStatus, 'APPROVED');
    assert.equal(finalApprove.body.data.threadId, secondRun.body.data.threadId);
  });
});
