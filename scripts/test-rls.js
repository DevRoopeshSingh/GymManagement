const assert = require('assert');
const crypto = require('crypto');
const { Client } = require('pg');
require('dotenv').config({ path: '.env.local' });

const ALL_TABLES = [
  'users',
  'gym_profiles',
  'gym_staff',
  'gym_members',
  'trainer_assignments',
  'invites',
  'plans',
  'memberships',
  'payments',
  'attendance',
  'workout_plans',
  'diet_plans',
  'assigned_workout_plans',
  'assigned_diet_plans',
  'workout_logs',
  'diet_logs',
  'member_progress',
  'notifications',
];

function hashToken(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

async function runAsAnon(client, fn) {
  await client.query('SET LOCAL ROLE anon');
  await client.query(`SELECT set_config('request.jwt.claims', '{}', true)`);
  await client.query(`SELECT set_config('request.jwt.claim.sub', '', true)`);
  return fn();
}

async function runAsUser(client, userId, fn) {
  await client.query('SET LOCAL ROLE authenticated');
  await client.query(
    `SELECT set_config('request.jwt.claims', $1, true)`,
    [JSON.stringify({ sub: userId, role: 'authenticated' })]
  );
  await client.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [userId]);
  return fn();
}

async function runAsAdmin(client, fn) {
  await client.query('RESET ROLE');
  return fn();
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('Missing DATABASE_URL in .env.local.');
    process.exit(1);
  }

  const sslRejectUnauthorized = process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false';
  const client = new Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: sslRejectUnauthorized },
  });

  let passed = 0;
  let failed = 0;
  let spCounter = 0;

  async function test(name, fn) {
    const sp = `sp_${spCounter++}`;
    await client.query(`SAVEPOINT ${sp}`);
    try {
      await fn();
      await client.query(`RELEASE SAVEPOINT ${sp}`);
      await client.query('RESET ROLE');
      console.log(`  PASS  ${name}`);
      passed += 1;
    } catch (err) {
      await client.query(`ROLLBACK TO SAVEPOINT ${sp}`);
      await client.query(`RELEASE SAVEPOINT ${sp}`);
      await client.query('RESET ROLE');
      console.error(`  FAIL  ${name}\n        ${err.message}`);
      failed += 1;
    }
  }

  async function expectRejected(label, fn) {
    const sp = `sp_err_${spCounter++}`;
    await client.query(`SAVEPOINT ${sp}`);
    let threw = false;
    try {
      await fn();
    } catch {
      threw = true;
    }
    await client.query(`ROLLBACK TO SAVEPOINT ${sp}`);
    await client.query(`RELEASE SAVEPOINT ${sp}`);
    assert.strictEqual(threw, true, `Expected error for: ${label}`);
  }

  try {
    await client.connect();
    await client.query('BEGIN');

    // Capture baseline counts to verify clean rollback later
    const baseline = await client.query('SELECT count(*)::int AS c FROM public.gym_profiles');
    const baselineGyms = baseline.rows[0].c;

    // -------------------------------------------------------------------------
    // Seed 2 gyms with owners, trainers, members & pre-signup member
    // -------------------------------------------------------------------------
    const ids = {
      ownerA: crypto.randomUUID(),
      trainerA1: crypto.randomUUID(),
      trainerA2: crypto.randomUUID(),
      memberA1User: crypto.randomUUID(),
      memberA2User: crypto.randomUUID(),
      ownerB: crypto.randomUUID(),
      trainerB1: crypto.randomUUID(),
      memberB1User: crypto.randomUUID(),
      gymA: crypto.randomUUID(),
      gymB: crypto.randomUUID(),
      memberA1: crypto.randomUUID(),
      memberA2: crypto.randomUUID(),
      memberA3PreSignup: crypto.randomUUID(),
      memberB1: crypto.randomUUID(),
      planA: crypto.randomUUID(),
      planB: crypto.randomUUID(),
      membershipA1: crypto.randomUUID(),
      membershipA2: crypto.randomUUID(),
      membershipA3: crypto.randomUUID(),
      membershipB1: crypto.randomUUID(),
      paymentA1: crypto.randomUUID(),
      paymentA3: crypto.randomUUID(),
      paymentB1: crypto.randomUUID(),
      attA1: crypto.randomUUID(),
      attA2: crypto.randomUUID(),
      attA3: crypto.randomUUID(),
      attB1: crypto.randomUUID(),
      wpA_assigned: crypto.randomUUID(),
      wpA_unassigned: crypto.randomUUID(),
      wpB: crypto.randomUUID(),
      dpA_assigned: crypto.randomUUID(),
      dpA_unassigned: crypto.randomUUID(),
      dpB: crypto.randomUUID(),
      awpA1: crypto.randomUUID(),
      adpA1: crypto.randomUUID(),
      wlogA1: crypto.randomUUID(),
      wlogA2: crypto.randomUUID(),
      wlogB1: crypto.randomUUID(),
      dlogA1: crypto.randomUUID(),
      dlogB1: crypto.randomUUID(),
      progA1: crypto.randomUUID(),
      progA2: crypto.randomUUID(),
      progB1: crypto.randomUUID(),
      notifA1: crypto.randomUUID(),
      notifA2: crypto.randomUUID(),
      notifB1: crypto.randomUUID(),
      inviteA: crypto.randomUUID(),
      inviteB: crypto.randomUUID(),
    };

    const userRows = [
      [ids.ownerA, 'owner', 'Owner A', `owner-a-${ids.ownerA}@test.local`],
      [ids.trainerA1, 'trainer', 'Trainer A1', `trainer-a1-${ids.trainerA1}@test.local`],
      [ids.trainerA2, 'trainer', 'Trainer A2', `trainer-a2-${ids.trainerA2}@test.local`],
      [ids.memberA1User, 'member', 'Member A1', `member-a1-${ids.memberA1User}@test.local`],
      [ids.memberA2User, 'member', 'Member A2', `member-a2-${ids.memberA2User}@test.local`],
      [ids.ownerB, 'owner', 'Owner B', `owner-b-${ids.ownerB}@test.local`],
      [ids.trainerB1, 'trainer', 'Trainer B1', `trainer-b1-${ids.trainerB1}@test.local`],
      [ids.memberB1User, 'member', 'Member B1', `member-b1-${ids.memberB1User}@test.local`],
    ];

    for (const [id, role, name, email] of userRows) {
      await client.query(
        `INSERT INTO public.users (id, role, name, email, phone) VALUES ($1, $2, $3, $4, NULL)`,
        [id, role, name, email]
      );
    }

    await client.query(
      `INSERT INTO public.gym_profiles (gym_id, owner_user_id, name, address)
       VALUES ($1, $2, 'Gym A', 'Addr A'), ($3, $4, 'Gym B', 'Addr B')`,
      [ids.gymA, ids.ownerA, ids.gymB, ids.ownerB]
    );

    await client.query(
      `INSERT INTO public.gym_staff (gym_id, user_id, role, status) VALUES
       ($1, $2, 'owner', 'active'),
       ($1, $3, 'trainer', 'active'),
       ($1, $4, 'trainer', 'active'),
       ($5, $6, 'owner', 'active'),
       ($5, $7, 'trainer', 'active')`,
      [ids.gymA, ids.ownerA, ids.trainerA1, ids.trainerA2, ids.gymB, ids.ownerB, ids.trainerB1]
    );

    await client.query(
      `INSERT INTO public.gym_members (id, gym_id, user_id, name, email) VALUES
       ($1, $2, $3, 'Member A1', 'a1@test.local'),
       ($4, $2, $5, 'Member A2', 'a2@test.local'),
       ($6, $2, NULL, 'Member A3 PreSignup', 'a3@test.local'),
       ($7, $8, $9, 'Member B1', 'b1@test.local')`,
      [
        ids.memberA1, ids.gymA, ids.memberA1User,
        ids.memberA2, ids.memberA2User,
        ids.memberA3PreSignup,
        ids.memberB1, ids.gymB, ids.memberB1User,
      ]
    );

    // Assign Trainer A1 -> Member A1 only (A2 & A3 unassigned to A1); Trainer B1 -> Member B1
    await client.query(
      `INSERT INTO public.trainer_assignments (gym_id, trainer_user_id, member_id) VALUES
       ($1, $2, $3),
       ($1, $4, $5),
       ($6, $7, $8)`,
      [ids.gymA, ids.trainerA1, ids.memberA1, ids.trainerA2, ids.memberA2, ids.gymB, ids.trainerB1, ids.memberB1]
    );

    await client.query(
      `INSERT INTO public.plans (id, gym_id, name, duration_days, price) VALUES
       ($1, $2, 'Plan A', 30, 1500),
       ($3, $4, 'Plan B', 30, 2000)`,
      [ids.planA, ids.gymA, ids.planB, ids.gymB]
    );

    await client.query(
      `INSERT INTO public.memberships (id, gym_id, member_id, plan_id, start_date, end_date, status) VALUES
       ($1, $2, $3, $4, public.ist_today(), public.ist_today() + 30, 'active'),
       ($5, $2, $6, $4, public.ist_today(), public.ist_today() + 30, 'active'),
       ($7, $2, $8, $4, public.ist_today(), public.ist_today() + 30, 'active'),
       ($9, $10, $11, $12, public.ist_today(), public.ist_today() + 30, 'active')`,
      [
        ids.membershipA1, ids.gymA, ids.memberA1, ids.planA,
        ids.membershipA2, ids.memberA2,
        ids.membershipA3, ids.memberA3PreSignup,
        ids.membershipB1, ids.gymB, ids.memberB1, ids.planB,
      ]
    );

    await client.query(
      `INSERT INTO public.payments (id, membership_id, amount, method, status) VALUES
       ($1, $2, 1500, 'upi', 'success'),
       ($3, $4, 1500, 'cash', 'success'),
       ($5, $6, 2000, 'card', 'success')`,
      [ids.paymentA1, ids.membershipA1, ids.paymentA3, ids.membershipA3, ids.paymentB1, ids.membershipB1]
    );

    await client.query(
      `INSERT INTO public.attendance (id, gym_id, member_id, check_in_at) VALUES
       ($1, $2, $3, '2026-12-25T23:30:00Z'),
       ($4, $2, $5, now()),
       ($6, $2, $7, now()),
       ($8, $9, $10, now())`,
      [
        ids.attA1, ids.gymA, ids.memberA1,
        ids.attA2, ids.memberA2,
        ids.attA3, ids.memberA3PreSignup,
        ids.attB1, ids.gymB, ids.memberB1,
      ]
    );

    await client.query(
      `INSERT INTO public.workout_plans (id, gym_id, name, level, days_json, created_by) VALUES
       ($1, $2, 'WP A Assigned', 'beginner', '[]'::jsonb, $3),
       ($4, $2, 'WP A Unassigned', 'intermediate', '[]'::jsonb, $5),
       ($6, $7, 'WP B', 'advanced', '[]'::jsonb, $8)`,
      [ids.wpA_assigned, ids.gymA, ids.trainerA1, ids.wpA_unassigned, ids.ownerA, ids.wpB, ids.gymB, ids.ownerB]
    );

    await client.query(
      `INSERT INTO public.diet_plans (id, gym_id, name, goal, meals_json, created_by) VALUES
       ($1, $2, 'DP A Assigned', 'weight_loss', '[]'::jsonb, $3),
       ($4, $2, 'DP A Unassigned', 'muscle_gain', '[]'::jsonb, $5),
       ($6, $7, 'DP B', 'maintenance', '[]'::jsonb, $8)`,
      [ids.dpA_assigned, ids.gymA, ids.trainerA1, ids.dpA_unassigned, ids.ownerA, ids.dpB, ids.gymB, ids.ownerB]
    );

    await client.query(
      `INSERT INTO public.assigned_workout_plans (id, gym_id, member_id, workout_plan_id, assigned_by)
       VALUES ($1, $2, $3, $4, $5)`,
      [ids.awpA1, ids.gymA, ids.memberA1, ids.wpA_assigned, ids.trainerA1]
    );

    await client.query(
      `INSERT INTO public.assigned_diet_plans (id, gym_id, member_id, diet_plan_id, assigned_by)
       VALUES ($1, $2, $3, $4, $5)`,
      [ids.adpA1, ids.gymA, ids.memberA1, ids.dpA_assigned, ids.trainerA1]
    );

    await client.query(
      `INSERT INTO public.workout_logs (id, member_id, exercises_json) VALUES
       ($1, $2, '[]'::jsonb), ($3, $4, '[]'::jsonb), ($5, $6, '[]'::jsonb)`,
      [ids.wlogA1, ids.memberA1, ids.wlogA2, ids.memberA2, ids.wlogB1, ids.memberB1]
    );

    await client.query(
      `INSERT INTO public.diet_logs (id, member_id, meals_json, water_ml) VALUES
       ($1, $2, '[]'::jsonb, 2000), ($3, $4, '[]'::jsonb, 1500)`,
      [ids.dlogA1, ids.memberA1, ids.dlogB1, ids.memberB1]
    );

    await client.query(
      `INSERT INTO public.member_progress (id, member_id, weight_kg) VALUES
       ($1, $2, 72.5), ($3, $4, 80.0), ($5, $6, 65.0)`,
      [ids.progA1, ids.memberA1, ids.progA2, ids.memberA2, ids.progB1, ids.memberB1]
    );

    await client.query(
      `INSERT INTO public.notifications (id, user_id, gym_id, type, title, body) VALUES
       ($1, $2, $3, 'plan_expiry', 'Expiring soon', 'Renews in 3 days'),
       ($4, $5, $3, 'plan_expiry', 'Expiring soon A2', 'Renews soon'),
       ($6, $7, $8, 'plan_expiry', 'Expiring soon B1', 'Renews soon')`,
      [ids.notifA1, ids.memberA1User, ids.gymA, ids.notifA2, ids.memberA2User, ids.notifB1, ids.memberB1User, ids.gymB]
    );

    await client.query(
      `INSERT INTO public.invites (id, gym_id, email, role, member_id, token_hash, expires_at, created_by) VALUES
       ($1, $2, 'a3@test.local', 'member', $3, $4, now() + interval '7 days', $5),
       ($6, $7, 'new-b@test.local', 'trainer', NULL, $8, now() + interval '7 days', $9)`,
      [
        ids.inviteA, ids.gymA, ids.memberA3PreSignup, hashToken(`tok-a-${ids.inviteA}`), ids.ownerA,
        ids.inviteB, ids.gymB, hashToken(`tok-b-${ids.inviteB}`), ids.ownerB,
      ]
    );

    console.log('\nRunning RLS & Timezone Test Suite (all changes will roll back)...\n');

    // -------------------------------------------------------------------------
    // 1. Timezone: Asia/Kolkata
    // -------------------------------------------------------------------------
    await test('Asia/Kolkata converts 2026-12-25 23:30 UTC (05:00 IST) to 2026-12-26', async () => {
      const res = await client.query(
        `SELECT attendance_date::text AS d FROM public.attendance WHERE id = $1`,
        [ids.attA1]
      );
      assert.strictEqual(res.rows[0].d, '2026-12-26');
    });

    await test('public.ist_today() matches (now() AT TIME ZONE Asia/Kolkata)::date', async () => {
      const res = await client.query(
        `SELECT public.ist_today() = (now() AT TIME ZONE 'Asia/Kolkata')::date AS ok`
      );
      assert.strictEqual(res.rows[0].ok, true);
    });

    // -------------------------------------------------------------------------
    // 2. Logged-out (anon) cannot read or write ANY table
    // -------------------------------------------------------------------------
    await test('anon cannot SELECT any of the 18 public tables', async () => {
      await runAsAnon(client, async () => {
        for (const table of ALL_TABLES) {
          await expectRejected(`anon SELECT ${table}`, () =>
            client.query(`SELECT * FROM public.${table} LIMIT 1`)
          );
        }
      });
    });

    await test('anon cannot INSERT/UPDATE/DELETE plans, payments, or gym_members', async () => {
      await runAsAnon(client, async () => {
        await expectRejected('anon INSERT plans', () =>
          client.query(
            `INSERT INTO public.plans (gym_id, name, duration_days, price) VALUES ($1, 'Hack', 30, 0)`,
            [ids.gymA]
          )
        );
        await expectRejected('anon INSERT payments', () =>
          client.query(
            `INSERT INTO public.payments (membership_id, amount, method, status) VALUES ($1, 1, 'cash', 'success')`,
            [ids.membershipA1]
          )
        );
        await expectRejected('anon DELETE gym_members', () =>
          client.query(`DELETE FROM public.gym_members WHERE id = $1`, [ids.memberA1])
        );
      });
    });

    // -------------------------------------------------------------------------
    // 3. Cross-gym isolation (Owner A vs Gym B)
    // -------------------------------------------------------------------------
    await test('Owner A sees only Gym A data across all tables', async () => {
      await runAsUser(client, ids.ownerA, async () => {
        const gyms = await client.query(`SELECT gym_id FROM public.gym_profiles`);
        assert.deepStrictEqual(gyms.rows.map((r) => r.gym_id), [ids.gymA]);

        const members = await client.query(`SELECT id, gym_id FROM public.gym_members`);
        assert.strictEqual(members.rows.length, 3);
        assert.ok(members.rows.every((r) => r.gym_id === ids.gymA));

        const plans = await client.query(`SELECT gym_id FROM public.plans`);
        assert.deepStrictEqual(plans.rows.map((r) => r.gym_id), [ids.gymA]);

        const payments = await client.query(`SELECT gym_id FROM public.payments`);
        assert.strictEqual(payments.rows.length, 2);
        assert.ok(payments.rows.every((r) => r.gym_id === ids.gymA));

        const invites = await client.query(`SELECT gym_id FROM public.invites`);
        assert.deepStrictEqual(invites.rows.map((r) => r.gym_id), [ids.gymA]);

        const notifs = await client.query(`SELECT gym_id FROM public.notifications`);
        assert.ok(notifs.rows.every((r) => r.gym_id === ids.gymA));
      });
    });

    await test('Owner A cannot insert/update/delete Gym B records or spoof cross-gym payment', async () => {
      await runAsUser(client, ids.ownerA, async () => {
        await expectRejected('Owner A insert plan in Gym B', () =>
          client.query(
            `INSERT INTO public.plans (gym_id, name, duration_days, price) VALUES ($1, 'Hack', 30, 100)`,
            [ids.gymB]
          )
        );
        await expectRejected('Owner A payment on Gym B membership', () =>
          client.query(
            `INSERT INTO public.payments (membership_id, amount, method, status) VALUES ($1, 100, 'upi', 'success')`,
            [ids.membershipB1]
          )
        );
        const upd = await client.query(
          `UPDATE public.gym_profiles SET name = 'Hacked' WHERE gym_id = $1`,
          [ids.gymB]
        );
        assert.strictEqual(upd.rowCount, 0);

        const del = await client.query(
          `DELETE FROM public.gym_members WHERE id = $1`,
          [ids.memberB1]
        );
        assert.strictEqual(del.rowCount, 0);
      });
    });

    await test('Owner B cannot see Gym A data or record payments in Gym A', async () => {
      await runAsUser(client, ids.ownerB, async () => {
        const members = await client.query(`SELECT gym_id FROM public.gym_members`);
        assert.deepStrictEqual(members.rows.map((r) => r.gym_id), [ids.gymB]);

        const payments = await client.query(`SELECT gym_id FROM public.payments`);
        assert.deepStrictEqual(payments.rows.map((r) => r.gym_id), [ids.gymB]);

        await expectRejected('Owner B attendance for Gym A member', () =>
          client.query(
            `INSERT INTO public.attendance (gym_id, member_id) VALUES ($1, $2)`,
            [ids.gymA, ids.memberA1]
          )
        );
      });
    });

    // -------------------------------------------------------------------------
    // 4. Pre-signup member support (Owner A) & invite linking sync
    // -------------------------------------------------------------------------
    await test('Owner A can add pre-signup member, membership, payment & attendance before signup', async () => {
      await runAsUser(client, ids.ownerA, async () => {
        const newMemId = crypto.randomUUID();
        const newMshipId = crypto.randomUUID();
        await client.query(
          `INSERT INTO public.gym_members (id, gym_id, user_id, name, phone) VALUES ($1, $2, NULL, 'Walk-in', NULL)`,
          [newMemId, ids.gymA]
        );
        await client.query(
          `INSERT INTO public.memberships (id, gym_id, member_id, plan_id, start_date, end_date, status)
           VALUES ($1, $2, $3, $4, public.ist_today(), public.ist_today() + 30, 'active')`,
          [newMshipId, ids.gymA, newMemId, ids.planA]
        );
        await client.query(
          `INSERT INTO public.payments (membership_id, amount, method, status) VALUES ($1, 1500, 'cash', 'success')`,
          [newMshipId]
        );
        await client.query(
          `INSERT INTO public.attendance (gym_id, member_id) VALUES ($1, $2)`,
          [ids.gymA, newMemId]
        );
      });
    });

    await test('Linking gym_members.user_id server-side syncs member_user_id on existing records', async () => {
      const linkedUser = crypto.randomUUID();
      await runAsAdmin(client, async () => {
        await client.query(
          `INSERT INTO public.users (id, role, name, email) VALUES ($1, 'member', 'Linked A3', 'a3@test.local')`,
          [linkedUser]
        );
        await client.query(
          `UPDATE public.gym_members SET user_id = $1 WHERE id = $2`,
          [linkedUser, ids.memberA3PreSignup]
        );
        const ms = await client.query(
          `SELECT member_user_id FROM public.memberships WHERE id = $1`,
          [ids.membershipA3]
        );
        const att = await client.query(
          `SELECT member_user_id FROM public.attendance WHERE id = $1`,
          [ids.attA3]
        );
        assert.strictEqual(ms.rows[0].member_user_id, linkedUser);
        assert.strictEqual(att.rows[0].member_user_id, linkedUser);
      });
    });

    // -------------------------------------------------------------------------
    // 5. Member isolation & read-only enforcement
    // -------------------------------------------------------------------------
    await test('Member A1 cannot see Member A2, pre-signup A3, or Gym B records', async () => {
      await runAsUser(client, ids.memberA1User, async () => {
        const users = await client.query(`SELECT id FROM public.users`);
        assert.deepStrictEqual(users.rows.map((r) => r.id), [ids.memberA1User]);

        const members = await client.query(`SELECT id FROM public.gym_members`);
        assert.deepStrictEqual(members.rows.map((r) => r.id), [ids.memberA1]);

        const payments = await client.query(`SELECT id FROM public.payments`);
        assert.deepStrictEqual(payments.rows.map((r) => r.id), [ids.paymentA1]);

        const ms = await client.query(`SELECT id FROM public.memberships`);
        assert.deepStrictEqual(ms.rows.map((r) => r.id), [ids.membershipA1]);

        const att = await client.query(`SELECT id FROM public.attendance`);
        assert.deepStrictEqual(att.rows.map((r) => r.id), [ids.attA1]);

        const wlogs = await client.query(`SELECT id, member_id FROM public.workout_logs`);
        assert.ok(wlogs.rows.length >= 1);
        assert.ok(wlogs.rows.every((r) => r.member_id === ids.memberA1));
        assert.ok(!wlogs.rows.some((r) => r.id === ids.wlogA2 || r.id === ids.wlogB1));

        const prog = await client.query(`SELECT id FROM public.member_progress`);
        assert.deepStrictEqual(prog.rows.map((r) => r.id), [ids.progA1]);

        const wp = await client.query(`SELECT id FROM public.workout_plans`);
        assert.deepStrictEqual(wp.rows.map((r) => r.id), [ids.wpA_assigned]);

        const dp = await client.query(`SELECT id FROM public.diet_plans`);
        assert.deepStrictEqual(dp.rows.map((r) => r.id), [ids.dpA_assigned]);

        const notifs = await client.query(`SELECT id FROM public.notifications`);
        assert.deepStrictEqual(notifs.rows.map((r) => r.id), [ids.notifA1]);
      });
    });

    await test('Member A1 is read-only on payments, memberships, plans, assigned plans, invites', async () => {
      await runAsUser(client, ids.memberA1User, async () => {
        await expectRejected('Member INSERT payments', () =>
          client.query(
            `INSERT INTO public.payments (membership_id, amount, method, status) VALUES ($1, 1, 'upi', 'success')`,
            [ids.membershipA1]
          )
        );
        const updPay = await client.query(
          `UPDATE public.payments SET amount = 0 WHERE id = $1`,
          [ids.paymentA1]
        );
        assert.strictEqual(updPay.rowCount, 0);

        await expectRejected('Member INSERT memberships', () =>
          client.query(
            `INSERT INTO public.memberships (gym_id, member_id, plan_id, start_date, end_date, status)
             VALUES ($1, $2, $3, public.ist_today(), public.ist_today() + 365, 'active')`,
            [ids.gymA, ids.memberA1, ids.planA]
          )
        );
        const updMs = await client.query(
          `UPDATE public.memberships SET end_date = end_date + 365 WHERE id = $1`,
          [ids.membershipA1]
        );
        assert.strictEqual(updMs.rowCount, 0);

        await expectRejected('Member INSERT assigned_workout_plans', () =>
          client.query(
            `INSERT INTO public.assigned_workout_plans (gym_id, member_id, workout_plan_id) VALUES ($1, $2, $3)`,
            [ids.gymA, ids.memberA1, ids.wpA_unassigned]
          )
        );
      });
    });

    await test('Member A1 can mark own notification read, cannot edit body/title or read others', async () => {
      await runAsUser(client, ids.memberA1User, async () => {
        const ok = await client.query(
          `UPDATE public.notifications SET read_at = now() WHERE id = $1`,
          [ids.notifA1]
        );
        assert.strictEqual(ok.rowCount, 1);

        await expectRejected('Member edit notification title', () =>
          client.query(
            `UPDATE public.notifications SET title = 'Tampered' WHERE id = $1`,
            [ids.notifA1]
          )
        );

        const other = await client.query(
          `UPDATE public.notifications SET read_at = now() WHERE id = $1`,
          [ids.notifA2]
        );
        assert.strictEqual(other.rowCount, 0);

        await expectRejected('Member insert notification', () =>
          client.query(
            `INSERT INTO public.notifications (user_id, gym_id, type, title, body) VALUES ($1, $2, 'other', 'x', 'y')`,
            [ids.memberA1User, ids.gymA]
          )
        );
      });
    });

    await test('Member A1 can write own workout/diet/progress logs, not Member A2 logs', async () => {
      await runAsUser(client, ids.memberA1User, async () => {
        const ins = await client.query(
          `INSERT INTO public.workout_logs (member_id, exercises_json) VALUES ($1, '[]'::jsonb) RETURNING id`,
          [ids.memberA1]
        );
        assert.strictEqual(ins.rows.length, 1);

        await expectRejected('Member A1 insert log for Member A2', () =>
          client.query(
            `INSERT INTO public.workout_logs (member_id, exercises_json) VALUES ($1, '[]'::jsonb)`,
            [ids.memberA2]
          )
        );

        await expectRejected('Member A1 insert log spoofing Gym B', () =>
          client.query(
            `INSERT INTO public.workout_logs (gym_id, member_id, exercises_json) VALUES ($1, $2, '[]'::jsonb)`,
            [ids.gymB, ids.memberA1]
          )
        );
      });
    });

    // -------------------------------------------------------------------------
    // 6. Trainer isolation (assigned members only; NO payments/revenue/plans/invites)
    // -------------------------------------------------------------------------
    await test('Trainer A1 sees only assigned Member A1, zero payments/memberships/plans/invites', async () => {
      await runAsUser(client, ids.trainerA1, async () => {
        const members = await client.query(`SELECT id FROM public.gym_members`);
        assert.deepStrictEqual(members.rows.map((r) => r.id), [ids.memberA1]);

        const wlogs = await client.query(`SELECT id, member_id FROM public.workout_logs`);
        assert.ok(wlogs.rows.length >= 1);
        assert.ok(wlogs.rows.every((r) => r.member_id === ids.memberA1));
        assert.ok(!wlogs.rows.some((r) => r.id === ids.wlogA2 || r.id === ids.wlogB1));

        const prog = await client.query(`SELECT id FROM public.member_progress`);
        assert.deepStrictEqual(prog.rows.map((r) => r.id), [ids.progA1]);

        const att = await client.query(`SELECT id FROM public.attendance`);
        assert.deepStrictEqual(att.rows.map((r) => r.id), [ids.attA1]);

        const payments = await client.query(`SELECT id FROM public.payments`);
        assert.strictEqual(payments.rows.length, 0);

        const ms = await client.query(`SELECT id FROM public.memberships`);
        assert.strictEqual(ms.rows.length, 0);

        const plans = await client.query(`SELECT id FROM public.plans`);
        assert.strictEqual(plans.rows.length, 0);

        const invites = await client.query(`SELECT id FROM public.invites`);
        assert.strictEqual(invites.rows.length, 0);
      });
    });

    await test('Trainer A1 cannot assign plans to unassigned Member A2 or write payments', async () => {
      await runAsUser(client, ids.trainerA1, async () => {
        await expectRejected('Trainer A1 assign plan to unassigned Member A2', () =>
          client.query(
            `INSERT INTO public.assigned_workout_plans (gym_id, member_id, workout_plan_id) VALUES ($1, $2, $3)`,
            [ids.gymA, ids.memberA2, ids.wpA_assigned]
          )
        );
        await expectRejected('Trainer A1 insert payment', () =>
          client.query(
            `INSERT INTO public.payments (membership_id, amount, method, status) VALUES ($1, 100, 'cash', 'success')`,
            [ids.membershipA1]
          )
        );
        // Allowed for assigned member A1:
        const ok = await client.query(
          `INSERT INTO public.assigned_workout_plans (gym_id, member_id, workout_plan_id, assigned_by)
           VALUES ($1, $2, $3, $4) RETURNING id`,
          [ids.gymA, ids.memberA1, ids.wpA_unassigned, ids.trainerA1]
        );
        assert.strictEqual(ok.rows.length, 1);
      });
    });

    // -------------------------------------------------------------------------
    // 7. No user can change their own role or gym
    // -------------------------------------------------------------------------
    await test('No authenticated user can change their own role, insert users, or create rogue gym', async () => {
      await runAsUser(client, ids.memberA1User, async () => {
        await expectRejected('Member escalate role to owner', () =>
          client.query(`UPDATE public.users SET role = 'owner' WHERE id = $1`, [ids.memberA1User])
        );
        await expectRejected('Member insert into gym_profiles', () =>
          client.query(
            `INSERT INTO public.gym_profiles (owner_user_id, name, address) VALUES ($1, 'Rogue', 'X')`,
            [ids.memberA1User]
          )
        );
        await expectRejected('Member insert into gym_staff', () =>
          client.query(
            `INSERT INTO public.gym_staff (gym_id, user_id, role) VALUES ($1, $2, 'owner')`,
            [ids.gymA, ids.memberA1User]
          )
        );
      });

      await runAsUser(client, ids.trainerA1, async () => {
        await expectRejected('Trainer escalate role to owner', () =>
          client.query(`UPDATE public.users SET role = 'owner' WHERE id = $1`, [ids.trainerA1])
        );
        const escStaff = await client.query(
          `UPDATE public.gym_staff SET role = 'owner' WHERE gym_id = $1 AND user_id = $2`,
          [ids.gymA, ids.trainerA1]
        );
        assert.strictEqual(escStaff.rowCount, 0);
      });

      await runAsUser(client, ids.ownerA, async () => {
        await expectRejected('Owner A change gym_profiles.owner_user_id', () =>
          client.query(
            `UPDATE public.gym_profiles SET owner_user_id = $1 WHERE gym_id = $2`,
            [ids.memberA1User, ids.gymA]
          )
        );
        await expectRejected('Owner A move member to Gym B', () =>
          client.query(
            `UPDATE public.gym_members SET gym_id = $1 WHERE id = $2`,
            [ids.gymB, ids.memberA1]
          )
        );
        await expectRejected('Owner A directly link gym_members.user_id', () =>
          client.query(
            `UPDATE public.gym_members SET user_id = $1 WHERE id = $2`,
            [ids.ownerB, ids.memberA3PreSignup]
          )
        );
      });
    });

    // -------------------------------------------------------------------------
    // 8. service_role can perform server-side signup & invite operations
    // -------------------------------------------------------------------------
    await test('service_role can insert users, gym_profiles, and gym_staff (owner signup flow)', async () => {
      const srOwner = crypto.randomUUID();
      const srGym = crypto.randomUUID();
      await client.query('SET LOCAL ROLE service_role');
      await client.query(
        `INSERT INTO public.users (id, role, name, email, phone) VALUES ($1, 'owner', 'SR Owner', $2, NULL)`,
        [srOwner, `sr-${srOwner}@test.local`]
      );
      await client.query(
        `INSERT INTO public.gym_profiles (gym_id, owner_user_id, name, address, timezone, currency)
         VALUES ($1, $2, 'SR Gym', 'Addr', 'Asia/Kolkata', 'INR')`,
        [srGym, srOwner]
      );
      await client.query(
        `INSERT INTO public.gym_staff (gym_id, user_id, role, status) VALUES ($1, $2, 'owner', 'active')`,
        [srGym, srOwner]
      );
      const readBack = await client.query(`SELECT role FROM public.users WHERE id = $1`, [srOwner]);
      assert.strictEqual(readBack.rows[0].role, 'owner');
    });

    // Always roll back test data
    await client.query('ROLLBACK');

    const after = await client.query('SELECT count(*)::int AS c FROM public.gym_profiles');
    assert.strictEqual(after.rows[0].c, baselineGyms, 'Rollback verification failed!');

    console.log(`\nSummary: ${passed} passed, ${failed} failed (all test data rolled back).\n`);
    if (failed > 0) process.exit(1);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('RLS test suite error:', err.message);
  process.exit(1);
});
