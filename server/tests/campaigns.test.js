import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-edmo360-phase2-suite';
process.env.JWT_EXPIRES_IN = '1d';
process.env.COOKIE_NAME = 'edmo360_token';
process.env.CLIENT_URL = 'http://localhost:5173';

const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { default: User } = await import('../src/models/User.js');
const { default: Campaign } = await import('../src/models/Campaign.js');
const { ROLES } = await import('../src/utils/roles.js');
const { CAMPAIGN_STATUSES } = await import('../src/utils/campaignConstants.js');

const VALID_CAMPAIGN_PAYLOAD = {
  title: 'Fall 2027 STEM Open House',
  eventType: 'OPEN_HOUSE',
  program: 'B.S. Computer Science',
  eventDate: '2027-09-18',
  eventTime: '14:00',
  audience: 'Prospective undergraduate STEM applicants and families',
  registrationGoal: 300,
  paidBudget: 4500,
};

async function registerMarketingAgent(app, { name, email, password = 'Password123!' }) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name, email, password });
  assert.equal(res.status, 201);
  return { agent, user: res.body.user };
}

describe('EDMO 360 Phase 2 Campaign Management API', () => {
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
    await Campaign.deleteMany({});
    await User.deleteMany({});
  });

  after(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it('creates a campaign for MARKETING_USER and ignores client-supplied status or ownership', async () => {
    const { agent, user } = await registerMarketingAgent(app, {
      name: 'Maya Lin',
      email: 'maya@connected.edu',
    });

    const fakeOwnerId = new mongoose.Types.ObjectId().toString();
    const res = await agent.post('/api/campaigns').send({
      ...VALID_CAMPAIGN_PAYLOAD,
      createdBy: fakeOwnerId,
      status: CAMPAIGN_STATUSES.LAUNCHED,
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.title, VALID_CAMPAIGN_PAYLOAD.title);
    assert.equal(res.body.data.eventType, VALID_CAMPAIGN_PAYLOAD.eventType);
    assert.equal(res.body.data.program, VALID_CAMPAIGN_PAYLOAD.program);
    assert.equal(res.body.data.registrationGoal, 300);
    assert.equal(res.body.data.paidBudget, 4500);
    assert.equal(res.body.data.createdBy, user.id);
    assert.equal(res.body.data.status, CAMPAIGN_STATUSES.DRAFT);
  });

  it('lists only campaigns owned by the authenticated MARKETING_USER', async () => {
    const { agent: mayaAgent } = await registerMarketingAgent(app, {
      name: 'Maya Lin',
      email: 'maya@connected.edu',
    });
    const { agent: alexAgent } = await registerMarketingAgent(app, {
      name: 'Alex Rivera',
      email: 'alex@connected.edu',
    });

    await mayaAgent.post('/api/campaigns').send(VALID_CAMPAIGN_PAYLOAD);
    await mayaAgent.post('/api/campaigns').send({
      ...VALID_CAMPAIGN_PAYLOAD,
      title: 'MBA Executive Webinar',
      eventType: 'WEBINAR',
      program: 'Master of Business Administration (MBA)',
    });
    await alexAgent.post('/api/campaigns').send({
      ...VALID_CAMPAIGN_PAYLOAD,
      title: 'Alex Private Campaign',
    });

    const listRes = await mayaAgent.get('/api/campaigns');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.success, true);
    assert.equal(listRes.body.count, 2);
    assert.equal(listRes.body.data.length, 2);
    assert.ok(listRes.body.data.every((c) => c.title !== 'Alex Private Campaign'));
  });

  it('retrieves a single owned campaign and handles invalid or missing IDs', async () => {
    const { agent } = await registerMarketingAgent(app, {
      name: 'Maya Lin',
      email: 'maya@connected.edu',
    });

    const createRes = await agent.post('/api/campaigns').send(VALID_CAMPAIGN_PAYLOAD);
    const campaignId = createRes.body.data.id;

    const getRes = await agent.get(`/api/campaigns/${campaignId}`);
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.data.id, campaignId);
    assert.equal(getRes.body.data.title, VALID_CAMPAIGN_PAYLOAD.title);

    const invalidIdRes = await agent.get('/api/campaigns/not-a-valid-object-id');
    assert.equal(invalidIdRes.status, 400);

    const missingId = new mongoose.Types.ObjectId().toString();
    const missingRes = await agent.get(`/api/campaigns/${missingId}`);
    assert.equal(missingRes.status, 404);
  });

  it('updates an owned campaign brief while preserving server-managed ownership and status', async () => {
    const { agent, user } = await registerMarketingAgent(app, {
      name: 'Maya Lin',
      email: 'maya@connected.edu',
    });

    const createRes = await agent.post('/api/campaigns').send(VALID_CAMPAIGN_PAYLOAD);
    const campaignId = createRes.body.data.id;

    const fakeOwnerId = new mongoose.Types.ObjectId().toString();
    const patchRes = await agent.patch(`/api/campaigns/${campaignId}`).send({
      title: 'Fall 2027 STEM Open House (Updated)',
      paidBudget: 6200,
      registrationGoal: 420,
      status: CAMPAIGN_STATUSES.APPROVED,
      createdBy: fakeOwnerId,
    });

    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.title, 'Fall 2027 STEM Open House (Updated)');
    assert.equal(patchRes.body.data.paidBudget, 6200);
    assert.equal(patchRes.body.data.registrationGoal, 420);
    assert.equal(patchRes.body.data.status, CAMPAIGN_STATUSES.DRAFT);
    assert.equal(patchRes.body.data.createdBy, user.id);

    const emptyPatchRes = await agent.patch(`/api/campaigns/${campaignId}`).send({
      status: CAMPAIGN_STATUSES.LAUNCHED,
    });
    assert.equal(emptyPatchRes.status, 400);
  });

  it('deletes an owned campaign and returns 404 on subsequent retrieval', async () => {
    const { agent } = await registerMarketingAgent(app, {
      name: 'Maya Lin',
      email: 'maya@connected.edu',
    });

    const createRes = await agent.post('/api/campaigns').send(VALID_CAMPAIGN_PAYLOAD);
    const campaignId = createRes.body.data.id;

    const deleteRes = await agent.delete(`/api/campaigns/${campaignId}`);
    assert.equal(deleteRes.status, 200);
    assert.equal(deleteRes.body.success, true);

    const getDeletedRes = await agent.get(`/api/campaigns/${campaignId}`);
    assert.equal(getDeletedRes.status, 404);

    const deleteAgainRes = await agent.delete(`/api/campaigns/${campaignId}`);
    assert.equal(deleteAgainRes.status, 404);
  });

  it('rejects invalid campaign payloads with HTTP 400', async () => {
    const { agent } = await registerMarketingAgent(app, {
      name: 'Maya Lin',
      email: 'maya@connected.edu',
    });

    const invalidEventType = await agent.post('/api/campaigns').send({
      ...VALID_CAMPAIGN_PAYLOAD,
      eventType: 'UNKNOWN_TYPE',
    });
    assert.equal(invalidEventType.status, 400);

    const negativeBudget = await agent.post('/api/campaigns').send({
      ...VALID_CAMPAIGN_PAYLOAD,
      paidBudget: -100,
    });
    assert.equal(negativeBudget.status, 400);

    const zeroGoal = await agent.post('/api/campaigns').send({
      ...VALID_CAMPAIGN_PAYLOAD,
      registrationGoal: 0,
    });
    assert.equal(zeroGoal.status, 400);

    const badDate = await agent.post('/api/campaigns').send({
      ...VALID_CAMPAIGN_PAYLOAD,
      eventDate: 'not-a-date',
    });
    assert.equal(badDate.status, 400);
  });

  it('rejects unauthenticated requests to all campaign endpoints with HTTP 401', async () => {
    const sampleId = new mongoose.Types.ObjectId().toString();

    assert.equal((await request(app).post('/api/campaigns').send(VALID_CAMPAIGN_PAYLOAD)).status, 401);
    assert.equal((await request(app).get('/api/campaigns')).status, 401);
    assert.equal((await request(app).get(`/api/campaigns/${sampleId}`)).status, 401);
    assert.equal((await request(app).patch(`/api/campaigns/${sampleId}`).send({ title: 'New' })).status, 401);
    assert.equal((await request(app).delete(`/api/campaigns/${sampleId}`)).status, 401);
  });

  it('denies ADMISSIONS_ADVISOR access to all campaign endpoints with HTTP 403', async () => {
    await User.create({
      name: 'David Morales',
      email: 'advisor@connected.edu',
      password: 'Password123!',
      role: ROLES.ADMISSIONS_ADVISOR,
    });

    const advisorAgent = request.agent(app);
    const loginRes = await advisorAgent.post('/api/auth/login').send({
      email: 'advisor@connected.edu',
      password: 'Password123!',
    });
    assert.equal(loginRes.status, 200);

    const sampleId = new mongoose.Types.ObjectId().toString();

    assert.equal(
      (await advisorAgent.post('/api/campaigns').send(VALID_CAMPAIGN_PAYLOAD)).status,
      403
    );
    assert.equal((await advisorAgent.get('/api/campaigns')).status, 403);
    assert.equal((await advisorAgent.get(`/api/campaigns/${sampleId}`)).status, 403);
    assert.equal(
      (await advisorAgent.patch(`/api/campaigns/${sampleId}`).send({ title: 'Updated' })).status,
      403
    );
    assert.equal((await advisorAgent.delete(`/api/campaigns/${sampleId}`)).status, 403);
  });

  it('prevents a MARKETING_USER from viewing, updating, or deleting another user campaign', async () => {
    const { agent: ownerAgent } = await registerMarketingAgent(app, {
      name: 'Maya Lin',
      email: 'maya@connected.edu',
    });
    const { agent: otherAgent } = await registerMarketingAgent(app, {
      name: 'Jordan Lee',
      email: 'jordan@connected.edu',
    });

    const createRes = await ownerAgent.post('/api/campaigns').send(VALID_CAMPAIGN_PAYLOAD);
    const campaignId = createRes.body.data.id;

    const getRes = await otherAgent.get(`/api/campaigns/${campaignId}`);
    assert.equal(getRes.status, 403);

    const patchRes = await otherAgent.patch(`/api/campaigns/${campaignId}`).send({
      title: 'Unauthorized Edit Attempt',
    });
    assert.equal(patchRes.status, 403);

    const deleteRes = await otherAgent.delete(`/api/campaigns/${campaignId}`);
    assert.equal(deleteRes.status, 403);

    const ownerVerifyRes = await ownerAgent.get(`/api/campaigns/${campaignId}`);
    assert.equal(ownerVerifyRes.status, 200);
    assert.equal(ownerVerifyRes.body.data.title, VALID_CAMPAIGN_PAYLOAD.title);
  });
});
