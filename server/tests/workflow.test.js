import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-edmo360-phase4-suite';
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
const { ROLES } = await import('../src/utils/roles.js');
const { ZERO_BUDGET_CHANNELS } = await import('../src/ai/schemas.js');
const { campaignGraph } = await import('../src/ai/graph/campaignGraph.js');
const {
  calculateBudget,
  generateRecommendations: generateNode,
  loadCampaign,
  validatePlan,
} = await import('../src/ai/graph/nodes.js');
const { runCampaignPlanningWorkflow } = await import('../src/services/workflowService.js');

const SAMPLE_BRIEF = {
  title: 'Autumn 2027 MBA Executive Webinar',
  eventType: 'WEBINAR',
  program: 'Master of Business Administration (MBA)',
  eventDate: '2027-10-14',
  eventTime: '17:30',
  audience: 'Mid-career professionals and team leads',
  registrationGoal: 150,
  paidBudget: 4000,
};

async function createMarketingUserAndCampaign(app, email, brief = SAMPLE_BRIEF) {
  const agent = request.agent(app);
  const regRes = await agent.post('/api/auth/register').send({
    name: 'Marketing Coordinator',
    email,
    password: 'Password123!',
  });
  assert.equal(regRes.status, 201);

  const campRes = await agent.post('/api/campaigns').send(brief);
  assert.equal(campRes.status, 201);

  return { agent, user: regRes.body.user, campaign: campRes.body.data };
}

describe('EDMO 360 Phase 4 LangGraph Workflow Orchestration', () => {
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
    await Recommendation.deleteMany({});
    await Campaign.deleteMany({});
    await User.deleteMany({});
  });

  after(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it('executes workflow via API, persists recommendations, and completes after selection', async () => {
    const { agent, campaign } = await createMarketingUserAndCampaign(
      app,
      'workflow@connected.edu'
    );

    // Step 1: Run full workflow (generates fresh recommendations with selected=false)
    const runRes = await agent.post(`/api/campaigns/${campaign.id}/workflow/run`);
    assert.equal(runRes.status, 200);
    assert.equal(runRes.body.success, true);

    const initialWorkflow = runRes.body.data;
    assert.equal(initialWorkflow.workflowStatus, 'VALIDATION_FAILED');
    assert.equal(initialWorkflow.validationStatus, 'INVALID');
    assert.ok(initialWorkflow.validationErrors.length > 0);
    assert.ok(
      initialWorkflow.recommendations.length >= 4 &&
        initialWorkflow.recommendations.length <= 6
    );
    assert.equal(initialWorkflow.totalSelectedBudget, 0);
    assert.equal(initialWorkflow.totalEstimatedRegistrations, 0);

    // Verify recommendations were persisted in MongoDB via Phase 3 persistence
    const savedDocs = await Recommendation.find({ campaignId: campaign.id });
    assert.equal(savedDocs.length, initialWorkflow.recommendations.length);

    // Step 2: Select a paid recommendation and re-validate through the workflow
    const paidRec = initialWorkflow.recommendations.find(
      (rec) => !ZERO_BUDGET_CHANNELS.has(rec.channel)
    );
    assert.ok(paidRec);

    const selectRes = await agent
      .patch(`/api/campaigns/${campaign.id}/recommendations/${paidRec.id}`)
      .send({ selected: true });
    assert.equal(selectRes.status, 200);

    const validateRes = await agent
      .post(`/api/campaigns/${campaign.id}/workflow/run`)
      .send({ skipGeneration: true });
    assert.equal(validateRes.status, 200);

    const completedWorkflow = validateRes.body.data;
    assert.equal(completedWorkflow.workflowStatus, 'COMPLETED');
    assert.equal(completedWorkflow.validationStatus, 'VALID');
    assert.deepEqual(completedWorkflow.validationErrors, []);
    assert.equal(completedWorkflow.selectedRecommendations.length, 1);
    assert.equal(completedWorkflow.totalSelectedBudget, paidRec.budget);
    assert.equal(
      completedWorkflow.totalEstimatedRegistrations,
      Math.floor(paidRec.budget / paidRec.costPerRegistration)
    );
  });

  it('returns 404 when campaign is not found', async () => {
    const { agent } = await createMarketingUserAndCampaign(app, 'missing@connected.edu');
    const missingId = new mongoose.Types.ObjectId().toString();

    const apiRes = await agent.post(`/api/campaigns/${missingId}/workflow/run`);
    assert.equal(apiRes.status, 404);

    const graphResult = await campaignGraph.invoke({ campaignId: missingId });
    assert.equal(graphResult.workflowStatus, 'FAILED');
    assert.equal(graphResult.error, 'Campaign not found.');
  });

  it('enforces authentication, MARKETING_USER role, and ownership on workflow endpoint', async () => {
    const { campaign } = await createMarketingUserAndCampaign(app, 'owner@connected.edu');
    const { agent: otherAgent } = await createMarketingUserAndCampaign(
      app,
      'other@connected.edu'
    );

    // Unauthenticated -> 401
    assert.equal(
      (await request(app).post(`/api/campaigns/${campaign.id}/workflow/run`)).status,
      401
    );

    // Different MARKETING_USER -> 403
    assert.equal(
      (await otherAgent.post(`/api/campaigns/${campaign.id}/workflow/run`)).status,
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
      (await advisorAgent.post(`/api/campaigns/${campaign.id}/workflow/run`)).status,
      403
    );
  });

  it('routes to FAILED and surfaces error when recommendation generation fails', async () => {
    const { user, campaign } = await createMarketingUserAndCampaign(
      app,
      'genfail@connected.edu'
    );

    const failingGenerator = async () => {
      throw new Error('Upstream AI generator crashed');
    };

    const graphResult = await campaignGraph.invoke(
      { campaignId: campaign.id },
      { configurable: { userId: user.id, generator: failingGenerator } }
    );

    assert.equal(graphResult.workflowStatus, 'FAILED');
    assert.match(graphResult.error, /Upstream AI generator crashed/);
    assert.deepEqual(graphResult.recommendations, []);

    await assert.rejects(
      () =>
        runCampaignPlanningWorkflow(campaign.id, user.id, {
          generator: failingGenerator,
        }),
      /Upstream AI generator crashed/
    );
  });

  it('deterministically calculates selected budget and estimated registrations', async () => {
    const state = await calculateBudget({
      campaignBrief: SAMPLE_BRIEF,
      recommendations: [
        {
          channel: 'META',
          budget: 1200,
          costPerRegistration: 25,
          estimatedRegistrations: 9999, // Must be recomputed deterministically
          selected: true,
        },
        {
          channel: 'GOOGLE_SEARCH',
          budget: 800,
          costPerRegistration: 30,
          selected: true,
        },
        {
          channel: 'LINKEDIN',
          budget: 1500,
          costPerRegistration: 50,
          selected: false,
        },
      ],
    });

    assert.equal(state.workflowStatus, 'BUDGET_CALCULATED');
    assert.equal(state.selectedRecommendations.length, 2);
    assert.equal(state.totalSelectedBudget, 2000);
    assert.equal(state.totalEstimatedRegistrations, Math.floor(1200 / 25) + Math.floor(800 / 30));
  });

  it('fails validation when no recommendations are selected', async () => {
    const graphResult = await campaignGraph.invoke(
      {
        campaignId: new mongoose.Types.ObjectId().toString(),
        campaignBrief: SAMPLE_BRIEF,
        recommendations: [
          {
            channel: 'META',
            audience: 'Prospective MBA applicants',
            reason: 'Strong reach among mid-career professionals.',
            budget: 1000,
            costPerRegistration: 25,
            estimatedRegistrations: 40,
            selected: false,
          },
          {
            channel: 'LINKEDIN',
            audience: 'Business team leads',
            reason: 'Job-title targeting for MBA candidates.',
            budget: 1000,
            costPerRegistration: 40,
            estimatedRegistrations: 25,
            selected: false,
          },
          {
            channel: 'GOOGLE_SEARCH',
            audience: 'High-intent MBA searchers',
            reason: 'Captures active program search demand.',
            budget: 1000,
            costPerRegistration: 35,
            estimatedRegistrations: 28,
            selected: false,
          },
          {
            channel: 'EMAIL',
            audience: 'Warm MBA CRM leads',
            reason: 'Direct webinar invite sequence.',
            budget: 0,
            costPerRegistration: 10,
            estimatedRegistrations: 0,
            selected: false,
          },
        ],
      },
      { configurable: { skipDbLoad: true, skipGeneration: true } }
    );

    assert.equal(graphResult.workflowStatus, 'VALIDATION_FAILED');
    assert.ok(
      graphResult.validationErrors.some((msg) => msg.includes('At least one recommendation'))
    );
  });

  it('fails validation when selected budget exceeds the campaign paid budget limit', async () => {
    const graphResult = await campaignGraph.invoke(
      {
        campaignId: new mongoose.Types.ObjectId().toString(),
        campaignBrief: { ...SAMPLE_BRIEF, paidBudget: 1500 },
        recommendations: [
          {
            channel: 'META',
            audience: 'Prospective MBA applicants',
            reason: 'Strong reach among mid-career professionals.',
            budget: 1000,
            costPerRegistration: 25,
            estimatedRegistrations: 40,
            selected: true,
          },
          {
            channel: 'LINKEDIN',
            audience: 'Business team leads',
            reason: 'Job-title targeting for MBA candidates.',
            budget: 1000,
            costPerRegistration: 40,
            estimatedRegistrations: 25,
            selected: true,
          },
          {
            channel: 'GOOGLE_SEARCH',
            audience: 'High-intent MBA searchers',
            reason: 'Captures active program search demand.',
            budget: 500,
            costPerRegistration: 35,
            estimatedRegistrations: 14,
            selected: false,
          },
          {
            channel: 'EMAIL',
            audience: 'Warm MBA CRM leads',
            reason: 'Direct webinar invite sequence.',
            budget: 0,
            costPerRegistration: 10,
            estimatedRegistrations: 0,
            selected: false,
          },
        ],
      },
      { configurable: { skipDbLoad: true, skipGeneration: true } }
    );

    assert.equal(graphResult.workflowStatus, 'VALIDATION_FAILED');
    assert.equal(graphResult.totalSelectedBudget, 2000);
    assert.ok(
      graphResult.validationErrors.some((msg) => msg.includes('exceeds campaign paid budget'))
    );
  });

  it('handles invalid workflow state cleanly across graph and nodes', async () => {
    const missingIdGraph = await campaignGraph.invoke({});
    assert.equal(missingIdGraph.workflowStatus, 'FAILED');
    assert.match(missingIdGraph.error, /campaignId is required/i);

    const invalidIdNode = await loadCampaign({ campaignId: 'bad-id' });
    assert.equal(invalidIdNode.workflowStatus, 'FAILED');
    assert.match(invalidIdNode.error, /Invalid campaign identifier/i);

    const missingBriefNode = await generateNode({ campaignBrief: null });
    assert.equal(missingBriefNode.workflowStatus, 'FAILED');
    assert.match(missingBriefNode.error, /campaignBrief is missing/i);

    const badBudgetNode = await calculateBudget({
      campaignBrief: SAMPLE_BRIEF,
      recommendations: [{ channel: 'META', budget: -50, costPerRegistration: 25, selected: true }],
    });
    assert.equal(badBudgetNode.workflowStatus, 'FAILED');
    assert.match(badBudgetNode.error, /non-negative/i);

    const badValidateNode = await validatePlan({ campaignBrief: null });
    assert.equal(badValidateNode.workflowStatus, 'FAILED');
    assert.match(badValidateNode.error, /paidBudget is required/i);
  });
});
