import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-edmo360-phase8-suite';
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
const { default: CampaignMemory } = await import('../src/models/CampaignMemory.js');
const { default: CampaignAsset } = await import('../src/models/CampaignAsset.js');
const { ROLES } = await import('../src/utils/roles.js');

const SAMPLE_BRIEF = {
  title: 'Spring 2027 Connected University Open House',
  eventType: 'OPEN_HOUSE',
  program: 'B.S. Computer Science',
  eventDate: '2027-04-20',
  eventTime: '11:00',
  audience: 'Prospective STEM undergraduates and families',
  registrationGoal: 250,
  paidBudget: 5000,
};

async function createApprovedCampaignWithAssets(app, email = 'launch@connected.edu', approveAllAssets = true) {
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

  const genRecRes = await agent.post(`/api/campaigns/${campaign.id}/recommendations/generate`);
  const metaRec = genRecRes.body.data.find((r) => r.channel === 'META');
  const googleRec = genRecRes.body.data.find((r) => r.channel === 'GOOGLE_SEARCH');

  await agent
    .patch(`/api/campaigns/${campaign.id}/recommendations/${metaRec.id}`)
    .send({ selected: true });
  await agent
    .patch(`/api/campaigns/${campaign.id}/recommendations/${googleRec.id}`)
    .send({ selected: true });

  await agent
    .post(`/api/campaigns/${campaign.id}/workflow/run`)
    .send({ skipGeneration: true, requireApproval: true });
  const approvePlanRes = await agent.post(`/api/campaigns/${campaign.id}/workflow/approve`);
  assert.equal(approvePlanRes.status, 200);

  const genAssetsRes = await agent.post(`/api/campaigns/${campaign.id}/assets/generate`);
  assert.equal(genAssetsRes.status, 201);
  const assets = genAssetsRes.body.data;

  if (approveAllAssets) {
    for (const asset of assets) {
      const approveAssetRes = await agent.post(
        `/api/campaigns/${campaign.id}/assets/${asset.id}/approve`
      );
      assert.equal(approveAssetRes.status, 200);
    }
  }

  return { agent, user: regRes.body.user, campaign, assets };
}

describe('EDMO 360 Phase 8 Simulated Campaign Launch & Final Security', () => {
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
      CampaignAsset.deleteMany({}),
      CampaignMemory.deleteMany({}),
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

  it('launches successfully when plan and all required assets are approved, logs AuditLog, and lists in /launched', async () => {
    const { agent, user, campaign } = await createApprovedCampaignWithAssets(app);

    const readinessRes = await agent.get(`/api/campaigns/${campaign.id}/launch/readiness`);
    assert.equal(readinessRes.status, 200);
    assert.equal(readinessRes.body.data.ready, true);
    assert.equal(readinessRes.body.data.requiredCount, 4);
    assert.equal(readinessRes.body.data.approvedCount, 4);

    const launchRes = await agent.post(`/api/campaigns/${campaign.id}/launch`);
    assert.equal(launchRes.status, 200);
    assert.equal(launchRes.body.alreadyLaunched, false);
    assert.equal(launchRes.body.data.status, 'LAUNCHED');
    assert.equal(launchRes.body.data.launchStatus, 'LAUNCHED');
    assert.equal(launchRes.body.data.launchedBy, user.id);
    assert.ok(launchRes.body.data.launchedAt);
    assert.match(launchRes.body.data.launchReference, /^CU-EDMO360-\d{8}-[A-F0-9]{8}$/);

    // AuditLog entry created
    const launchAudit = await AuditLog.findOne({
      campaignId: campaign.id,
      action: 'CAMPAIGN_LAUNCHED',
    });
    assert.ok(launchAudit);
    assert.equal(launchAudit.userId.toString(), user.id);
    assert.equal(launchAudit.details.launchReference, launchRes.body.data.launchReference);

    // Appears in GET /api/campaigns/launched
    const launchedListRes = await agent.get('/api/campaigns/launched');
    assert.equal(launchedListRes.status, 200);
    assert.equal(launchedListRes.body.count, 1);
    assert.equal(launchedListRes.body.data[0].id, campaign.id);
    assert.equal(
      launchedListRes.body.data[0].launchReference,
      launchRes.body.data.launchReference
    );
  });

  it('fails launch when the campaign plan is not approved', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({
      name: 'Maya Lin',
      email: 'draftlaunch@connected.edu',
      password: 'Password123!',
    });
    const camp = (await agent.post('/api/campaigns').send(SAMPLE_BRIEF)).body.data;

    const launchRes = await agent.post(`/api/campaigns/${camp.id}/launch`);
    assert.equal(launchRes.status, 409);
    assert.match(launchRes.body.message, /APPROVED/i);
  });

  it('fails launch when a required asset is missing or still in DRAFT', async () => {
    const { agent, campaign, assets } = await createApprovedCampaignWithAssets(
      app,
      'draftasset@connected.edu',
      false
    );

    // All 4 assets are DRAFT -> blocked
    const draftBlock = await agent.post(`/api/campaigns/${campaign.id}/launch`);
    assert.equal(draftBlock.status, 400);
    assert.match(draftBlock.body.message, /DRAFT/i);

    // Approve 3 of 4, delete the 4th (Landing Page) -> missing asset blocked
    const landingPage = assets.find((a) => a.assetType === 'LANDING_PAGE');
    for (const asset of assets) {
      if (asset.id !== landingPage.id) {
        await agent.post(`/api/campaigns/${campaign.id}/assets/${asset.id}/approve`);
      }
    }
    await CampaignAsset.deleteOne({ _id: landingPage.id });

    const missingBlock = await agent.post(`/api/campaigns/${campaign.id}/launch`);
    assert.equal(missingBlock.status, 400);
    assert.match(missingBlock.body.message, /Missing required asset/i);
  });

  it('fails launch when an asset approval is outdated relative to plan approval or edit', async () => {
    const { agent, campaign, assets } = await createApprovedCampaignWithAssets(
      app,
      'outdated@connected.edu',
      true
    );

    // Simulate an asset whose approval predates the latest approved plan timestamp
    const firstAsset = assets[0];
    await CampaignAsset.findByIdAndUpdate(firstAsset.id, {
      $set: {
        approvedAt: new Date(Date.now() - 120000),
      },
    });

    const outdatedRes = await agent.post(`/api/campaigns/${campaign.id}/launch`);
    assert.equal(outdatedRes.status, 409);
    assert.match(outdatedRes.body.message, /outdated/i);
  });

  it('handles duplicate launch requests idempotently without creating duplicate launches or audit entries', async () => {
    const { agent, campaign } = await createApprovedCampaignWithAssets(app, 'idem@connected.edu');

    const first = await agent.post(`/api/campaigns/${campaign.id}/launch`);
    assert.equal(first.status, 200);
    assert.equal(first.body.alreadyLaunched, false);

    const second = await agent.post(`/api/campaigns/${campaign.id}/launch`);
    assert.equal(second.status, 200);
    assert.equal(second.body.alreadyLaunched, true);
    assert.equal(second.body.data.launchReference, first.body.data.launchReference);
    assert.equal(second.body.data.launchedAt, first.body.data.launchedAt);

    const launchLogs = await AuditLog.countDocuments({
      campaignId: campaign.id,
      action: 'CAMPAIGN_LAUNCHED',
    });
    assert.equal(launchLogs, 1);
  });

  it('blocks Admissions Advisor and non-owners from launching, listing launched campaigns, or viewing audit logs', async () => {
    const { agent: ownerAgent, campaign } = await createApprovedCampaignWithAssets(
      app,
      'owner@connected.edu',
      true
    );

    // Non-owner MARKETING_USER
    const otherAgent = request.agent(app);
    await otherAgent.post('/api/auth/register').send({
      name: 'Other User',
      email: 'other@connected.edu',
      password: 'Password123!',
    });

    assert.equal((await otherAgent.post(`/api/campaigns/${campaign.id}/launch`)).status, 403);
    assert.equal(
      (await otherAgent.get(`/api/campaigns/${campaign.id}/launch/readiness`)).status,
      403
    );
    assert.equal((await otherAgent.get(`/api/campaigns/${campaign.id}/audit-logs`)).status, 403);

    // Other user's /launched list must NOT contain owner's launched campaign
    await ownerAgent.post(`/api/campaigns/${campaign.id}/launch`);
    const otherLaunched = await otherAgent.get('/api/campaigns/launched');
    assert.equal(otherLaunched.status, 200);
    assert.equal(otherLaunched.body.count, 0);

    // ADMISSIONS_ADVISOR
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

    assert.equal((await advisorAgent.post(`/api/campaigns/${campaign.id}/launch`)).status, 403);
    assert.equal((await advisorAgent.get('/api/campaigns/launched')).status, 403);
    assert.equal((await advisorAgent.get(`/api/campaigns/${campaign.id}/audit-logs`)).status, 403);
  });

  it('prevents editing, deleting, or regenerating a launched campaign, recommendations, or assets', async () => {
    const { agent, campaign, assets } = await createApprovedCampaignWithAssets(
      app,
      'locked@connected.edu',
      true
    );

    const launchRes = await agent.post(`/api/campaigns/${campaign.id}/launch`);
    assert.equal(launchRes.status, 200);

    // Campaign brief edit & delete blocked
    assert.equal(
      (await agent.patch(`/api/campaigns/${campaign.id}`).send({ title: 'Mutated After Launch' }))
        .status,
      409
    );
    assert.equal((await agent.delete(`/api/campaigns/${campaign.id}`)).status, 409);

    // Recommendation regeneration blocked even with regenerate=true
    assert.equal(
      (
        await agent
          .post(`/api/campaigns/${campaign.id}/recommendations/generate`)
          .send({ regenerate: true })
      ).status,
      409
    );

    // Asset edit & regeneration blocked
    const assetId = assets[0].id;
    assert.equal(
      (
        await agent
          .patch(`/api/campaigns/${campaign.id}/assets/${assetId}`)
          .send({ content: { headline: 'Post-Launch Mutate' } })
      ).status,
      409
    );
    assert.equal(
      (await agent.post(`/api/campaigns/${campaign.id}/assets/${assetId}/regenerate`)).status,
      409
    );

    // Audit log contains full lifecycle entries
    const auditRes = await agent.get(`/api/campaigns/${campaign.id}/audit-logs`);
    assert.equal(auditRes.status, 200);
    const actions = new Set(auditRes.body.data.map((entry) => entry.action));
    assert.ok(actions.has('CAMPAIGN_CREATED'));
    assert.ok(actions.has('RECOMMENDATION_UPDATED'));
    assert.ok(actions.has('PLAN_PENDING_APPROVAL'));
    assert.ok(actions.has('PLAN_APPROVED'));
    assert.ok(actions.has('ASSETS_GENERATED'));
    assert.ok(actions.has('ASSET_APPROVED'));
    assert.ok(actions.has('CAMPAIGN_LAUNCHED'));
  });
});
