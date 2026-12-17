import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-edmo360-phase1-suite';
process.env.JWT_EXPIRES_IN = '1d';
process.env.COOKIE_NAME = 'edmo360_token';
process.env.CLIENT_URL = 'http://localhost:5173';

const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { default: User } = await import('../src/models/User.js');
const { ROLES } = await import('../src/utils/roles.js');
const { seedDemoAccounts } = await import('../src/utils/seed.js');

describe('EDMO 360 Phase 1 Authentication and RBAC API', () => {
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
    await User.deleteMany({});
  });

  after(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it('registers a new Marketing User, hashes password, sets HttpOnly cookie, and hides password', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({
      name: 'Maya Lin',
      email: 'maya.lin@connected.edu',
      password: 'Password123!',
      role: ROLES.ADMISSIONS_ADVISOR, // Attempted role escalation must be ignored
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.user.name, 'Maya Lin');
    assert.equal(res.body.user.email, 'maya.lin@connected.edu');
    assert.equal(res.body.user.role, ROLES.MARKETING_USER);
    assert.equal(res.body.user.password, undefined);

    const setCookie = res.headers['set-cookie']?.join(';') || '';
    assert.match(setCookie, /edmo360_token=/);
    assert.match(setCookie, /HttpOnly/i);

    const storedUser = await User.findOne({ email: 'maya.lin@connected.edu' }).select('+password');
    assert.ok(storedUser);
    assert.notEqual(storedUser.password, 'Password123!');
    assert.equal(storedUser.role, ROLES.MARKETING_USER);
  });

  it('rejects duplicate email registration with HTTP 409', async () => {
    await User.create({
      name: 'Existing User',
      email: 'duplicate@connected.edu',
      password: 'Password123!',
      role: ROLES.MARKETING_USER,
    });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Another User',
      email: 'duplicate@connected.edu',
      password: 'Password123!',
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
  });

  it('logs in an existing user with valid credentials and returns current user via /api/auth/me', async () => {
    await User.create({
      name: 'Marketing Lead',
      email: 'lead@connected.edu',
      password: 'StrongPassword123!',
      role: ROLES.MARKETING_USER,
    });

    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      email: 'lead@connected.edu',
      password: 'StrongPassword123!',
    });

    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.success, true);
    assert.equal(loginRes.body.user.email, 'lead@connected.edu');
    assert.equal(loginRes.body.user.role, ROLES.MARKETING_USER);
    assert.equal(loginRes.body.user.password, undefined);

    const meRes = await agent.get('/api/auth/me');
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.email, 'lead@connected.edu');
    assert.equal(meRes.body.user.password, undefined);
  });

  it('rejects login with an incorrect password with HTTP 401', async () => {
    await User.create({
      name: 'Marketing Lead',
      email: 'lead@connected.edu',
      password: 'StrongPassword123!',
      role: ROLES.MARKETING_USER,
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'lead@connected.edu',
      password: 'WrongPassword!',
    });

    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
    assert.equal(res.headers['set-cookie'], undefined);
  });

  it('rejects unauthenticated access to protected routes with HTTP 401', async () => {
    const dashboardRes = await request(app).get('/api/planner/dashboard');
    assert.equal(dashboardRes.status, 401);

    const meRes = await request(app).get('/api/auth/me');
    assert.equal(meRes.status, 401);
  });

  it('allows MARKETING_USER to access GET /api/planner/dashboard with HTTP 200', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({
      name: 'Campaign Strategist',
      email: 'strategist@connected.edu',
      password: 'Password123!',
    });

    const res = await agent.get('/api/planner/dashboard');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.institution, 'Connected University');
    assert.equal(res.body.data.statusMessage, 'Campaign management coming soon.');
  });

  it('denies ADMISSIONS_ADVISOR access to GET /api/planner/dashboard with HTTP 403', async () => {
    await User.create({
      name: 'David Morales',
      email: 'advisor@connected.edu',
      password: 'Password123!',
      role: ROLES.ADMISSIONS_ADVISOR,
    });

    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      email: 'advisor@connected.edu',
      password: 'Password123!',
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.user.role, ROLES.ADMISSIONS_ADVISOR);

    const res = await agent.get('/api/planner/dashboard');
    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
  });

  it('rejects requests carrying an invalid JWT cookie with HTTP 401', async () => {
    const res = await request(app)
      .get('/api/planner/dashboard')
      .set('Cookie', ['edmo360_token=not.a.valid.jwt.token']);

    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  it('clears the JWT cookie on logout and invalidates subsequent protected calls', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({
      name: 'Session User',
      email: 'session@connected.edu',
      password: 'Password123!',
    });

    const logoutRes = await agent.post('/api/auth/logout');
    assert.equal(logoutRes.status, 200);

    const meRes = await agent.get('/api/auth/me');
    assert.equal(meRes.status, 401);
  });

  it('idempotently seeds demo accounts with bcrypt and enforces production opt-in guard', async () => {
    await assert.doesNotReject(() => seedDemoAccounts({ logger: null }));
    await assert.doesNotReject(() => seedDemoAccounts({ logger: null }));

    const users = await User.find({}).select('+password');
    assert.equal(users.length, 2);

    const marketing = users.find((u) => u.email === 'marketing@connected.edu');
    const advisor = users.find((u) => u.email === 'admissions@connected.edu');
    assert.ok(marketing && advisor);
    assert.equal(marketing.role, ROLES.MARKETING_USER);
    assert.equal(advisor.role, ROLES.ADMISSIONS_ADVISOR);
    assert.notEqual(marketing.password, 'Marketing@123');
    assert.notEqual(advisor.password, 'Admissions@123');

    const prevNodeEnv = process.env.NODE_ENV;
    const prevDemoFlag = process.env.ENABLE_DEMO_ACCOUNTS;
    try {
      process.env.NODE_ENV = 'production';
      process.env.ENABLE_DEMO_ACCOUNTS = 'false';
      await assert.rejects(() => seedDemoAccounts({ logger: null }), /disabled in production/i);

      process.env.ENABLE_DEMO_ACCOUNTS = 'true';
      await assert.doesNotReject(() => seedDemoAccounts({ logger: null }));
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      process.env.ENABLE_DEMO_ACCOUNTS = prevDemoFlag;
    }

    const marketingAgent = request.agent(app);
    const marketingLogin = await marketingAgent.post('/api/auth/login').send({
      email: 'marketing@connected.edu',
      password: 'Marketing@123',
    });
    assert.equal(marketingLogin.status, 200);
    assert.equal(marketingLogin.body.user.password, undefined);
    assert.equal((await marketingAgent.get('/api/planner/dashboard')).status, 200);

    const advisorAgent = request.agent(app);
    const advisorLogin = await advisorAgent.post('/api/auth/login').send({
      email: 'admissions@connected.edu',
      password: 'Admissions@123',
    });
    assert.equal(advisorLogin.status, 200);
    assert.equal(advisorLogin.body.user.password, undefined);
    assert.equal((await advisorAgent.get('/api/planner/dashboard')).status, 403);
    assert.equal((await advisorAgent.get('/api/campaigns')).status, 403);
  });
});
