import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { RunnableLambda } from '@langchain/core/runnables';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-edmo360-phase7-suite';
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
const { ASSET_TYPES } = await import('../src/ai/assets/assetSchemas.js');
const { generateCampaignAssets } = await import('../src/ai/assets/assetGenerator.js');
const assetLlmGenerator = await import('../src/ai/assets/assetLlmGenerator.js');

const SAMPLE_BRIEF = {
  title: 'Fall 2027 MBA & Analytics Showcase',
  eventType: 'OPEN_HOUSE',
  program: 'M.S. Data Analytics',
  eventDate: '2027-09-25',
  eventTime: '17:00',
  audience: 'Prospective graduate analytics students',
  registrationGoal: 220,
  paidBudget: 4000,
};

async function createApprovedCampaignWithChannels(app, email = 'studio@connected.edu') {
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
  assert.equal(genRecRes.status, 201);

  const googleRec = genRecRes.body.data.find((r) => r.channel === 'GOOGLE_SEARCH');
  const metaRec = genRecRes.body.data.find((r) => r.channel === 'META');
  assert.ok(googleRec && metaRec);

  await agent
    .patch(`/api/campaigns/${campaign.id}/recommendations/${googleRec.id}`)
    .send({ selected: true });
  await agent
    .patch(`/api/campaigns/${campaign.id}/recommendations/${metaRec.id}`)
    .send({ selected: true });

  const pauseRes = await agent
    .post(`/api/campaigns/${campaign.id}/workflow/run`)
    .send({ skipGeneration: true, requireApproval: true });
  assert.equal(pauseRes.status, 200);

  const approveRes = await agent.post(`/api/campaigns/${campaign.id}/workflow/approve`);
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.body.data.campaignStatus, 'APPROVED');

  return { agent, user: regRes.body.user, campaign };
}

describe('EDMO 360 Phase 7 Campaign Asset Studio', () => {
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

  it('blocks asset generation before campaign plan approval and generates all 3 asset types once approved', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({
      name: 'Draft User',
      email: 'draft@connected.edu',
      password: 'Password123!',
    });
    const draftCamp = (await agent.post('/api/campaigns').send(SAMPLE_BRIEF)).body.data;

    const blockedGen = await agent.post(`/api/campaigns/${draftCamp.id}/assets/generate`);
    assert.equal(blockedGen.status, 409);

    const { agent: approvedAgent, campaign } = await createApprovedCampaignWithChannels(app);
    const genRes = await approvedAgent.post(`/api/campaigns/${campaign.id}/assets/generate`);
    assert.equal(genRes.status, 201);
    assert.equal(genRes.body.success, true);

    const assets = genRes.body.data;
    assert.equal(assets.length, 4); // 2 AD_COPY (GOOGLE_SEARCH + META), 1 LANDING_PAGE, 1 REGISTRATION_FORM
    assert.equal(assets.filter((a) => a.assetType === ASSET_TYPES.AD_COPY).length, 2);
    assert.equal(assets.filter((a) => a.assetType === ASSET_TYPES.LANDING_PAGE).length, 1);
    assert.equal(assets.filter((a) => a.assetType === ASSET_TYPES.REGISTRATION_FORM).length, 1);

    const googleAd = assets.find(
      (a) => a.assetType === ASSET_TYPES.AD_COPY && a.channel === 'GOOGLE_SEARCH'
    );
    assert.ok(googleAd.content.headline.length <= 30);
    assert.ok(googleAd.content.description.length <= 90);
    assert.ok(assets.every((a) => a.status === 'DRAFT' && a.version === 1));

    // Verify MongoDB persistence via GET /assets
    const listRes = await approvedAgent.get(`/api/campaigns/${campaign.id}/assets`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.count, 4);
  });

  it('validates Gemini structured output and falls back to offline template generator when LLM fails', async () => {
    const selectedRecommendations = [{ channel: 'GOOGLE_SEARCH', audience: SAMPLE_BRIEF.audience }];

    const validLlmModel = {
      withStructuredOutput() {
        return RunnableLambda.from(async () => ({
          adCopies: [
            {
              channel: 'GOOGLE_SEARCH',
              headline: 'CU Data Analytics Open House',
              primaryText: 'Meet Connected University faculty and explore the M.S. Data Analytics program.',
              description: 'Join our M.S. Data Analytics Open House on Sept 25. Reserve your spot.',
              cta: 'Register Now',
              targetAudience: SAMPLE_BRIEF.audience,
            },
          ],
          landingPage: {
            pageTitle: 'M.S. Data Analytics Open House | Connected University',
            heroHeadline: 'Explore Connected University M.S. Data Analytics',
            description: 'Join faculty and admissions advisors to review curriculum and application timelines.',
            eventDateTime: '2027-09-25 at 17:00',
            programDetails: 'Hands-on analytics curriculum for emerging data leaders.',
            benefits: ['Faculty Q&A session', 'Application guidance'],
            cta: 'Reserve Seat',
            registrationSection: {
              heading: 'Confirm Attendance',
              subheading: 'Register below to receive event joining instructions.',
              buttonLabel: 'Register',
            },
          },
          registrationForm: {
            formTitle: 'Event Registration',
            submitLabel: 'Submit',
            fields: [
              { name: 'fullName', label: 'Full Name', type: 'text', required: true },
              { name: 'email', label: 'Email', type: 'email', required: true },
              { name: 'phone', label: 'Phone', type: 'tel', required: false },
              {
                name: 'emailConsent',
                label: 'I consent to receive admissions emails from Connected University.',
                type: 'checkbox',
                required: true,
              },
            ],
            emailConsentText: 'I consent to receive admissions emails from Connected University.',
            emailConsentRequired: true,
          },
        }));
      },
    };

    const llmResult = await assetLlmGenerator.generateCampaignAssets(
      { campaignBrief: SAMPLE_BRIEF, selectedRecommendations },
      { model: validLlmModel }
    );
    assert.equal(llmResult.provider, 'llm');
    assert.equal(llmResult.assets.adCopies[0].channel, 'GOOGLE_SEARCH');

    // Invalid Gemini response (headline > 30 chars) must fail LLM validation and trigger fallback
    const invalidLlmModel = {
      withStructuredOutput() {
        return RunnableLambda.from(async () => ({
          adCopies: [
            {
              channel: 'GOOGLE_SEARCH',
              headline: 'This Google Search Headline Is Way Too Long Over 30 Characters',
              primaryText: 'Primary text',
              description: 'Short description.',
              cta: 'Apply',
              targetAudience: SAMPLE_BRIEF.audience,
            },
          ],
          landingPage: {
            pageTitle: 'Page',
            heroHeadline: 'Hero Title',
            description: 'Detailed landing page description here.',
            eventDateTime: '2027-09-25',
            programDetails: 'Program info',
            benefits: ['Benefit 1'],
            cta: 'Register',
            registrationSection: { heading: 'Join', subheading: 'Sign up today', buttonLabel: 'Go' },
          },
          registrationForm: {
            formTitle: 'Register',
            submitLabel: 'Submit',
            fields: [
              { name: 'fullName', label: 'Full Name', type: 'text', required: true },
              { name: 'email', label: 'Email', type: 'email', required: true },
              {
                name: 'emailConsent',
                label: 'Email consent',
                type: 'checkbox',
                required: true,
              },
            ],
            emailConsentText: 'I consent to email communications.',
            emailConsentRequired: true,
          },
        }));
      },
    };

    await assert.rejects(() =>
      assetLlmGenerator.generateCampaignAssets(
        { campaignBrief: SAMPLE_BRIEF, selectedRecommendations },
        { model: invalidLlmModel }
      )
    );

    const fallbackResult = await generateCampaignAssets(
      { campaignBrief: SAMPLE_BRIEF, selectedRecommendations },
      { provider: 'llm', apiKey: '' }
    );
    assert.equal(fallbackResult.provider, 'template');
    assert.equal(fallbackResult.fallbackUsed, true);
    assert.equal(fallbackResult.assets.adCopies.length, 1);
  });

  it('supports editing, regenerating with version/approval history, and blocks edits on approved assets', async () => {
    const { agent, user, campaign } = await createApprovedCampaignWithChannels(app);
    const genRes = await agent.post(`/api/campaigns/${campaign.id}/assets/generate`);
    const metaAd = genRes.body.data.find(
      (a) => a.assetType === ASSET_TYPES.AD_COPY && a.channel === 'META'
    );

    // Edit draft
    const editRes = await agent
      .patch(`/api/campaigns/${campaign.id}/assets/${metaAd.id}`)
      .send({ content: { headline: 'Updated Connected U Analytics Showcase' } });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.content.headline, 'Updated Connected U Analytics Showcase');

    // Approve valid asset
    const approveRes = await agent.post(
      `/api/campaigns/${campaign.id}/assets/${metaAd.id}/approve`
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data.status, 'APPROVED');
    assert.equal(approveRes.body.data.approvedBy, user.id);

    // Cannot edit approved asset -> 409
    const editApprovedRes = await agent
      .patch(`/api/campaigns/${campaign.id}/assets/${metaAd.id}`)
      .send({ content: { headline: 'Illegal Post-Approval Edit' } });
    assert.equal(editApprovedRes.status, 409);

    // Cannot approve twice -> 409
    const duplicateApprove = await agent.post(
      `/api/campaigns/${campaign.id}/assets/${metaAd.id}/approve`
    );
    assert.equal(duplicateApprove.status, 409);

    // Regenerate creates v2 DRAFT while preserving v1 approval history
    const regenRes = await agent.post(
      `/api/campaigns/${campaign.id}/assets/${metaAd.id}/regenerate`
    );
    assert.equal(regenRes.status, 200);
    assert.equal(regenRes.body.data.version, 2);
    assert.equal(regenRes.body.data.status, 'DRAFT');
    assert.equal(regenRes.body.data.approvalHistory.length, 1);
    assert.equal(regenRes.body.data.approvalHistory[0].version, 1);

    const auditActions = (
      await AuditLog.find({ campaignId: campaign.id }).select('action')
    ).map((a) => a.action);
    assert.ok(auditActions.includes('ASSETS_GENERATED'));
    assert.ok(auditActions.includes('ASSET_EDITED'));
    assert.ok(auditActions.includes('ASSET_APPROVED'));
    assert.ok(auditActions.includes('ASSET_REGENERATED'));
  });

  it('blocks approval when Google headline > 30 chars, description > 90 chars, promises exist, consent is missing, or fields are empty', async () => {
    const { agent, campaign } = await createApprovedCampaignWithChannels(app);
    const genRes = await agent.post(`/api/campaigns/${campaign.id}/assets/generate`);

    const googleAd = genRes.body.data.find(
      (a) => a.assetType === ASSET_TYPES.AD_COPY && a.channel === 'GOOGLE_SEARCH'
    );
    const landingPage = genRes.body.data.find((a) => a.assetType === ASSET_TYPES.LANDING_PAGE);
    const regForm = genRes.body.data.find((a) => a.assetType === ASSET_TYPES.REGISTRATION_FORM);

    // 1. Google headline > 30 chars
    const badHeadline = await agent
      .patch(`/api/campaigns/${campaign.id}/assets/${googleAd.id}`)
      .send({ content: { headline: '1234567890123456789012345678901' } });
    assert.equal(badHeadline.status, 200);
    assert.ok(badHeadline.body.data.validationErrors.some((e) => /30 characters/.test(e)));
    assert.equal(
      (await agent.post(`/api/campaigns/${campaign.id}/assets/${googleAd.id}/approve`)).status,
      400
    );

    // 2. Google description > 90 chars
    await agent.patch(`/api/campaigns/${campaign.id}/assets/${googleAd.id}`).send({
      content: {
        headline: 'CU Analytics Event',
        description: 'A'.repeat(91),
      },
    });
    assert.equal(
      (await agent.post(`/api/campaigns/${campaign.id}/assets/${googleAd.id}/approve`)).status,
      400
    );

    // 3. Prohibited admission / outcome promise on landing page
    await agent.patch(`/api/campaigns/${campaign.id}/assets/${landingPage.id}`).send({
      content: {
        heroHeadline: 'Guaranteed admission and guaranteed job placement for graduates',
      },
    });
    const promiseApprove = await agent.post(
      `/api/campaigns/${campaign.id}/assets/${landingPage.id}/approve`
    );
    assert.equal(promiseApprove.status, 400);
    assert.match(promiseApprove.body.message, /guaranteed/i);

    // 4. Missing required field on landing page
    await agent.patch(`/api/campaigns/${campaign.id}/assets/${landingPage.id}`).send({
      content: {
        heroHeadline: '',
      },
    });
    assert.equal(
      (await agent.post(`/api/campaigns/${campaign.id}/assets/${landingPage.id}/approve`)).status,
      400
    );

    // 5. Missing mandatory email consent on registration form
    await agent.patch(`/api/campaigns/${campaign.id}/assets/${regForm.id}`).send({
      content: {
        emailConsentRequired: false,
        fields: regForm.content.fields.map((f) =>
          f.name === 'emailConsent' ? { ...f, required: false } : f
        ),
      },
    });
    const consentApprove = await agent.post(
      `/api/campaigns/${campaign.id}/assets/${regForm.id}/approve`
    );
    assert.equal(consentApprove.status, 400);
    assert.match(consentApprove.body.message, /email-consent/i);
  });

  it('enforces authentication, MARKETING_USER role, and campaign ownership on all asset endpoints', async () => {
    const { agent: ownerAgent, campaign } = await createApprovedCampaignWithChannels(
      app,
      'owner@connected.edu'
    );
    const genRes = await ownerAgent.post(`/api/campaigns/${campaign.id}/assets/generate`);
    const assetId = genRes.body.data[0].id;

    // Unauthenticated -> 401
    assert.equal((await request(app).get(`/api/campaigns/${campaign.id}/assets`)).status, 401);
    assert.equal(
      (await request(app).post(`/api/campaigns/${campaign.id}/assets/generate`)).status,
      401
    );

    // Non-owner MARKETING_USER -> 403
    const otherAgent = request.agent(app);
    await otherAgent.post('/api/auth/register').send({
      name: 'Other User',
      email: 'other@connected.edu',
      password: 'Password123!',
    });

    assert.equal((await otherAgent.get(`/api/campaigns/${campaign.id}/assets`)).status, 403);
    assert.equal(
      (await otherAgent.post(`/api/campaigns/${campaign.id}/assets/generate`)).status,
      403
    );
    assert.equal(
      (
        await otherAgent
          .patch(`/api/campaigns/${campaign.id}/assets/${assetId}`)
          .send({ content: { headline: 'Hack' } })
      ).status,
      403
    );
    assert.equal(
      (
        await otherAgent.post(`/api/campaigns/${campaign.id}/assets/${assetId}/regenerate`)
      ).status,
      403
    );
    assert.equal(
      (await otherAgent.post(`/api/campaigns/${campaign.id}/assets/${assetId}/approve`)).status,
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

    assert.equal((await advisorAgent.get(`/api/campaigns/${campaign.id}/assets`)).status, 403);
    assert.equal(
      (await advisorAgent.post(`/api/campaigns/${campaign.id}/assets/generate`)).status,
      403
    );
    assert.equal(
      (await advisorAgent.post(`/api/campaigns/${campaign.id}/assets/${assetId}/approve`)).status,
      403
    );
  });
});
