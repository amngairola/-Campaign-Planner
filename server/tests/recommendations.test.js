import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { RunnableLambda } from '@langchain/core/runnables';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-edmo360-phase3-suite';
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
const { CAMPAIGN_STATUSES } = await import('../src/utils/campaignConstants.js');
const {
  calculateEstimatedRegistrations,
  validateAndNormalizeRecommendations,
  ZERO_BUDGET_CHANNELS,
} = await import('../src/ai/schemas.js');
const templateGenerator = await import('../src/ai/generators/templateGenerator.js');
const llmGenerator = await import('../src/ai/generators/llmGenerator.js');
const { generateRecommendations } = await import('../src/ai/generators/generatorInterface.js');

const SAMPLE_BRIEF = {
  title: 'Spring 2027 Nursing Info Session',
  eventType: 'INFO_SESSION',
  program: 'B.S. Nursing',
  eventDate: '2027-03-22',
  eventTime: '18:00',
  audience: 'Healthcare transfer students and working RNs',
  registrationGoal: 200,
  paidBudget: 170000,
};

async function createMarketingUserAndCampaign(app, email, brief = SAMPLE_BRIEF) {
  const agent = request.agent(app);
  const regRes = await agent.post('/api/auth/register').send({
    name: 'Marketing Planner',
    email,
    password: 'Password123!',
  });
  assert.equal(regRes.status, 201);

  const campRes = await agent.post('/api/campaigns').send(brief);
  assert.equal(campRes.status, 201);

  return { agent, user: regRes.body.user, campaign: campRes.body.data };
}

describe('EDMO 360 Phase 3 LangChain AI & Recommendations', () => {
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
    process.env.AI_PROVIDER = 'template';
    process.env.GEMINI_API_KEY = '';
    process.env.GOOGLE_API_KEY = '';
  });

  after(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it('runs template generator offline and customizes 4-6 recommendations within budget', async () => {
    const result = await templateGenerator.generateRecommendations(SAMPLE_BRIEF);

    assert.equal(result.provider, 'template');
    assert.ok(result.recommendations.length >= 4 && result.recommendations.length <= 6);

    let paidTotal = 0;
    for (const rec of result.recommendations) {
      assert.equal(rec.selected, false);
      assert.ok(rec.audience.includes('B.S. Nursing') || rec.reason.includes('B.S. Nursing'));
      assert.equal(
        rec.estimatedRegistrations,
        Math.floor(rec.budget / rec.costPerRegistration)
      );

      if (ZERO_BUDGET_CHANNELS.has(rec.channel)) {
        assert.equal(rec.budget, 0);
      } else {
        paidTotal += rec.budget;
      }
    }

    assert.ok(paidTotal <= SAMPLE_BRIEF.paidBudget);
  });

  it('validates LangChain LLM structured output and applies deterministic budget & registration rules', async () => {
    const fakeLlmModel = {
      withStructuredOutput() {
        return RunnableLambda.from(async () => ({
          recommendations: [
            {
              channel: 'GOOGLE_SEARCH',
              audience: 'Prospective nursing BSN transfer applicants',
              reason: 'High-intent search queries for accredited nursing degree info sessions.',
              budget: 4000, // Deliberately exceeds 3000 cap when combined
              costPerRegistration: 35,
              selected: true, // LLM must not dictate selection
            },
            {
              channel: 'META',
              audience: 'Working RNs and healthcare associates nearby',
              reason: 'Targeted social outreach highlighting flexible clinical schedules.',
              budget: 2000,
              costPerRegistration: 25,
              selected: true,
            },
            {
              channel: 'LINKEDIN',
              audience: 'Healthcare professionals seeking BSN completion',
              reason: 'Career advancement messaging for hospital staff.',
              budget: 2000,
              costPerRegistration: 40,
            },
            {
              channel: 'EMAIL',
              audience: 'Existing nursing inquiry database',
              reason: 'Direct CRM reminder sequence for upcoming session.',
              budget: 500, // Must be forced to 0 for EMAIL
              costPerRegistration: 10,
            },
            {
              channel: 'ORGANIC',
              audience: 'University social and alumni channels',
              reason: 'Zero-spend faculty spotlight posts ahead of the info session.',
              budget: 250, // Must be forced to 0 for ORGANIC
              costPerRegistration: 12,
            },
          ],
        }));
      },
    };

    const result = await llmGenerator.generateRecommendations(SAMPLE_BRIEF, {
      model: fakeLlmModel,
    });

    assert.equal(result.provider, 'llm');
    assert.equal(result.recommendations.length, 5);

    const emailRec = result.recommendations.find((r) => r.channel === 'EMAIL');
    const organicRec = result.recommendations.find((r) => r.channel === 'ORGANIC');
    assert.equal(emailRec.budget, 0);
    assert.equal(emailRec.estimatedRegistrations, 0);
    assert.equal(organicRec.budget, 0);
    assert.equal(organicRec.estimatedRegistrations, 0);

    const paidTotal = result.recommendations
      .filter((r) => !ZERO_BUDGET_CHANNELS.has(r.channel))
      .reduce((sum, r) => sum + r.budget, 0);

    assert.ok(paidTotal <= SAMPLE_BRIEF.paidBudget);
    for (const rec of result.recommendations) {
      assert.equal(rec.selected, false);
      assert.equal(
        rec.estimatedRegistrations,
        Math.floor(rec.budget / rec.costPerRegistration)
      );
    }
  });

  it('rejects invalid generated recommendation payloads via Zod validation', async () => {
    assert.throws(() =>
      validateAndNormalizeRecommendations(
        [
          {
            channel: 'INVALID_CHANNEL',
            audience: 'Students',
            reason: 'Invalid channel test',
            budget: 500,
            costPerRegistration: 25,
          },
        ],
        SAMPLE_BRIEF
      )
    );

    assert.throws(() =>
      validateAndNormalizeRecommendations(
        [
          {
            channel: 'META',
            audience: 'Prospective students',
            reason: 'Too few recommendations (only 1 instead of 4-6)',
            budget: 500,
            costPerRegistration: 25,
          },
        ],
        SAMPLE_BRIEF
      )
    );

    const badLlmModel = {
      withStructuredOutput() {
        return RunnableLambda.from(async () => ({
          recommendations: [
            {
              channel: 'META',
              audience: 'Prospective nursing students',
              reason: 'Negative budget should be rejected',
              budget: -100,
              costPerRegistration: 25,
            },
            {
              channel: 'LINKEDIN',
              audience: 'Healthcare professionals',
              reason: 'Zero costPerRegistration should be rejected',
              budget: 500,
              costPerRegistration: 0,
            },
            {
              channel: 'GOOGLE_SEARCH',
              audience: 'Search prospects',
              reason: 'Valid item 3',
              budget: 500,
              costPerRegistration: 20,
            },
            {
              channel: 'EMAIL',
              audience: 'CRM prospects',
              reason: 'Valid item 4',
              budget: 0,
              costPerRegistration: 10,
            },
          ],
        }));
      },
    };

    await assert.rejects(() =>
      llmGenerator.generateRecommendations(SAMPLE_BRIEF, { model: badLlmModel })
    );
  });

  it('gracefully falls back to template generator when LLM provider fails or API key is missing', async () => {
    const fallbackFromMissingKey = await generateRecommendations(SAMPLE_BRIEF, {
      provider: 'llm',
      apiKey: '',
    });

    assert.equal(fallbackFromMissingKey.provider, 'template');
    assert.equal(fallbackFromMissingKey.fallbackUsed, true);
    assert.ok(
      fallbackFromMissingKey.recommendations.length >= 4 &&
        fallbackFromMissingKey.recommendations.length <= 6
    );

    const failingLlm = {
      async generateRecommendations() {
        throw new Error('Simulated Gemini timeout');
      },
    };

    const fallbackFromError = await generateRecommendations(SAMPLE_BRIEF, {
      provider: 'llm',
      llmGenerator: failingLlm,
    });

    assert.equal(fallbackFromError.provider, 'template');
    assert.equal(fallbackFromError.fallbackUsed, true);
    assert.match(fallbackFromError.fallbackReason, /Simulated Gemini timeout/);
    assert.ok(fallbackFromError.recommendations.length >= 4);
  });

  it('computes estimatedRegistrations deterministically using Math.floor(budget / costPerRegistration)', () => {
    assert.equal(calculateEstimatedRegistrations(1000, 35), 28);
    assert.equal(calculateEstimatedRegistrations(999, 100), 9);
    assert.equal(calculateEstimatedRegistrations(0, 25), 0);
    assert.equal(calculateEstimatedRegistrations(500, 0), 0);
  });

  it('generates, persists, lists, and updates recommendations via API while enforcing budget limits', async () => {
    const { agent, campaign } = await createMarketingUserAndCampaign(
      app,
      'planner@connected.edu'
    );

    const genRes = await agent.post(`/api/campaigns/${campaign.id}/recommendations/generate`);
    assert.equal(genRes.status, 201);
    assert.equal(genRes.body.success, true);
    assert.ok(genRes.body.data.length >= 4 && genRes.body.data.length <= 6);

    const listRes = await agent.get(`/api/campaigns/${campaign.id}/recommendations`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.length, genRes.body.data.length);
    assert.equal(listRes.body.summary.totalSelectedBudget, 0);

    const paidRec = listRes.body.data.find((r) => !ZERO_BUDGET_CHANNELS.has(r.channel));
    const organicRec = listRes.body.data.find((r) => r.channel === 'ORGANIC');
    assert.ok(paidRec);
    assert.ok(organicRec);

    // Select paid recommendation and adjust budget within INR cap
    const selectRes = await agent
      .patch(`/api/campaigns/${campaign.id}/recommendations/${paidRec.id}`)
      .send({ selected: true, budget: 50000 });
    assert.equal(selectRes.status, 200);
    assert.equal(selectRes.body.data.selected, true);
    assert.equal(selectRes.body.data.budget, 50000);
    assert.equal(
      selectRes.body.data.estimatedRegistrations,
      Math.floor(50000 / paidRec.costPerRegistration)
    );

    // Reject budget exceeding campaign.paidBudget with INR message
    const overBudgetRes = await agent
      .patch(`/api/campaigns/${campaign.id}/recommendations/${paidRec.id}`)
      .send({ budget: SAMPLE_BRIEF.paidBudget + 5000 });
    assert.equal(overBudgetRes.status, 400);
    assert.ok(overBudgetRes.body.message.includes('₹'));

    // Reject non-zero paid budget on ORGANIC channel
    const organicBudgetRes = await agent
      .patch(`/api/campaigns/${campaign.id}/recommendations/${organicRec.id}`)
      .send({ budget: 100 });
    assert.equal(organicBudgetRes.status, 400);
  });

  it('prevents overwriting approved recommendations unless regenerate=true is explicitly passed', async () => {
    const { agent, campaign } = await createMarketingUserAndCampaign(
      app,
      'approved@connected.edu'
    );

    const firstGen = await agent.post(`/api/campaigns/${campaign.id}/recommendations/generate`);
    assert.equal(firstGen.status, 201);

    await Campaign.findByIdAndUpdate(campaign.id, { status: CAMPAIGN_STATUSES.APPROVED });

    const blockedRegen = await agent.post(`/api/campaigns/${campaign.id}/recommendations/generate`);
    assert.equal(blockedRegen.status, 409);

    const explicitRegen = await agent
      .post(`/api/campaigns/${campaign.id}/recommendations/generate`)
      .send({ regenerate: true });
    assert.equal(explicitRegen.status, 201);
    assert.ok(explicitRegen.body.data.length >= 4);
  });

  it('enforces campaign ownership and role-based access control on recommendation APIs', async () => {
    const { agent: ownerAgent, campaign } = await createMarketingUserAndCampaign(
      app,
      'owner@connected.edu'
    );
    await ownerAgent.post(`/api/campaigns/${campaign.id}/recommendations/generate`);

    const { agent: otherAgent } = await createMarketingUserAndCampaign(
      app,
      'other@connected.edu'
    );

    // Unauthenticated -> 401
    assert.equal(
      (await request(app).get(`/api/campaigns/${campaign.id}/recommendations`)).status,
      401
    );
    assert.equal(
      (await request(app).post(`/api/campaigns/${campaign.id}/recommendations/generate`)).status,
      401
    );

    // Other MARKETING_USER -> 403
    assert.equal(
      (await otherAgent.get(`/api/campaigns/${campaign.id}/recommendations`)).status,
      403
    );
    assert.equal(
      (await otherAgent.post(`/api/campaigns/${campaign.id}/recommendations/generate`)).status,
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
      (await advisorAgent.get(`/api/campaigns/${campaign.id}/recommendations`)).status,
      403
    );
    assert.equal(
      (await advisorAgent.post(`/api/campaigns/${campaign.id}/recommendations/generate`)).status,
      403
    );
  });
});
