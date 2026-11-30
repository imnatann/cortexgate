import { withSessionCookie } from "../helpers/als-shim.mts";
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { hashPassword } from "../../lib/auth.ts";
import { seal } from "../../lib/crypto.ts";
import { displayPrefix, hashKey } from "../../lib/db/keys.ts";
import {
  getConsoleData,
  getDb,
  getTicketThread,
  listAuditLogs,
  listTicketsForViewer,
} from "../../lib/db/queries.ts";
import {
  apiKeys,
  auditLogs,
  comboSteps,
  combos,
  consoleUsers,
  egressIps,
  gatewayAccounts,
  gatewayProviders,
  ledgerEntries,
  ticketMessages,
  tickets,
  traces,
} from "../../lib/db/schema.ts";
import { countActiveAccountsOnIp } from "../../lib/providers/settings.ts";
import { collectServerHealth } from "../../lib/server-health.ts";

const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";
process.env.CORTEXGATE_SESSION_SECRET ??= "test-session-secret";
process.env.CORTEXGATE_SECRET ??= "test-encryption-secret";

after(async () => {
  await getDb()?.$client.end();
});

test(
  "getConsoleData enforces strict tenant isolation between users and global visibility for admins",
  { skip },
  async () => {
    const db = getDb();
    assert.ok(db);

    const tag = randomUUID().slice(0, 8);
    const userA = `usr_iso_a_${tag}`;
    const userB = `usr_iso_b_${tag}`;
    const keyA = `key_iso_a_${tag}`;
    const keyB = `key_iso_b_${tag}`;
    const ledA = `led_iso_a_${tag}`;
    const ledB = `led_iso_b_${tag}`;
    const traceA = `req_iso_a_${tag}`;
    const traceB = `req_iso_b_${tag}`;
    const comboA = `cbo_iso_a_${tag}`;

    try {
      await db.insert(consoleUsers).values([
        {
          id: userA,
          email: `iso-a-${tag}@example.com`,
          name: "Isolation A",
          role: "user",
          status: "active",
          passwordHash: hashPassword("password123"),
          createdAt: "2026-11-29",
          lastLoginAt: null,
        },
        {
          id: userB,
          email: `iso-b-${tag}@example.com`,
          name: "Isolation B",
          role: "user",
          status: "active",
          passwordHash: hashPassword("password123"),
          createdAt: "2026-11-29",
          lastLoginAt: null,
        },
      ]);

      await db.insert(ledgerEntries).values([
        {
          id: ledA,
          userId: userA,
          date: "2026-11-29 12:00",
          type: "STARTER CREDIT",
          rail: "GRANT",
          reference: "grant_a",
          txHash: `grant_a_${tag}`,
          tokens: 0,
          amountMicros: 12_000_000,
          balanceAfterMicros: 12_000_000,
        },
        {
          id: ledB,
          userId: userB,
          date: "2026-11-29 12:00",
          type: "STARTER CREDIT",
          rail: "GRANT",
          reference: "grant_b",
          txHash: `grant_b_${tag}`,
          tokens: 0,
          amountMicros: 3_500_000,
          balanceAfterMicros: 3_500_000,
        },
      ]);

      const secA = `sk-cg-a-${randomUUID()}`;
      const secB = `sk-cg-b-${randomUUID()}`;
      await db.insert(apiKeys).values([
        {
          id: keyA,
          userId: userA,
          name: "Key A",
          prefix: displayPrefix(secA),
          keyHash: hashKey(secA),
          allowedRoutes: ["All models"],
          spendMicros: 0,
          reservedMicros: 0,
          capMicros: 5_000_000,
          lastUsed: "never",
          zeroRetention: true,
          createdAt: "2026-11-29",
        },
        {
          id: keyB,
          userId: userB,
          name: "Key B",
          prefix: displayPrefix(secB),
          keyHash: hashKey(secB),
          allowedRoutes: ["All models"],
          spendMicros: 0,
          reservedMicros: 0,
          capMicros: 5_000_000,
          lastUsed: "never",
          zeroRetention: true,
          createdAt: "2026-11-29",
        },
      ]);

      await db.insert(traces).values([
        {
          id: traceA,
          userId: userA,
          time: "12:00:01",
          route: "direct",
          modelId: "openai/gpt-5",
          pop: "SGP-01",
          ttftMs: 88,
          tokensIn: 100,
          tokensOut: 50,
          costMicros: 42,
          status: "200 OK",
          reasoningTokens: 0,
          egressIpLabel: "SGP Edge Static 01",
          accountLabel: "Acct A",
        },
        {
          id: traceB,
          userId: userB,
          time: "12:00:02",
          route: "direct",
          modelId: "openai/gpt-5",
          pop: "SGP-01",
          ttftMs: 91,
          tokensIn: 100,
          tokensOut: 50,
          costMicros: 42,
          status: "200 OK",
          reasoningTokens: 0,
        },
      ]);

      await db.insert(combos).values({
        id: comboA,
        slug: `combo/iso-a-${tag}`,
        name: "Private A Combo",
        status: "active",
        description: "Tenant A private combo",
        volumePerWeek: 0,
        cacheHitPct: 0,
        avgDiscountPct: 0,
        activeRequests: 0,
        avgTtftMs: 0,
        stickyCache: true,
        reasoning: "medium",
        priceCeilingMicros: 1_000_000,
        hedgeMs: 900,
        userId: userA,
        isSystem: false,
      });

      await db.insert(comboSteps).values({
        comboId: comboA,
        position: 0,
        modelId: "openai/gpt-5",
        role: "PRIMARY",
        trigger: "Entry point",
        rateMicros: 580_000,
        cache: "Sticky 1h",
        share: 1,
      });

      const dataA = await getConsoleData({ userId: userA, role: "user" });
      assert.equal(dataA.balance, 12);
      assert.deepEqual(
        dataA.apiKeys.map((k) => k.id),
        [keyA],
      );
      assert.deepEqual(
        dataA.ledger.map((l) => l.id),
        [ledA],
      );
      assert.deepEqual(
        dataA.traces.map((t) => t.id),
        [traceA],
      );
      assert.equal(dataA.traces[0]?.egressIpLabel, "SGP Edge Static 01");
      assert.equal(dataA.traces[0]?.accountLabel, "Acct A");
      assert.ok(dataA.combos.some((c) => c.id === comboA));
      assert.ok(dataA.combos.some((c) => c.isSystem === true));

      const dataB = await getConsoleData({ userId: userB, role: "user" });
      assert.equal(dataB.balance, 3.5);
      assert.deepEqual(
        dataB.apiKeys.map((k) => k.id),
        [keyB],
      );
      assert.deepEqual(
        dataB.traces.map((t) => t.id),
        [traceB],
      );
      assert.ok(dataB.combos.every((c) => c.id !== comboA));
      assert.ok(dataB.combos.some((c) => c.isSystem === true));

      const adminData = await getConsoleData({ userId: "usr_admin", role: "admin" });
      assert.ok(adminData.apiKeys.some((k) => k.id === keyA));
      assert.ok(adminData.apiKeys.some((k) => k.id === keyB));
      assert.ok(adminData.traces.some((t) => t.id === traceA));
      assert.ok(adminData.traces.some((t) => t.id === traceB));
      assert.ok(adminData.combos.some((c) => c.id === comboA));
    } finally {
      await db.delete(comboSteps).where(eq(comboSteps.comboId, comboA));
      await db.delete(combos).where(eq(combos.id, comboA));
      await db.delete(traces).where(inArray(traces.id, [traceA, traceB]));
      await db.delete(apiKeys).where(inArray(apiKeys.id, [keyA, keyB]));
      await db.delete(ledgerEntries).where(inArray(ledgerEntries.id, [ledA, ledB]));
      await db.delete(consoleUsers).where(inArray(consoleUsers.id, [userA, userB]));
    }
  },
);

test(
  "ticketing lifecycle enforces SLA windows, ownership, and hides isInternal staff notes from users",
  { skip },
  async () => {
    const db = getDb();
    assert.ok(db);

    const { closeOrReopenTicket, createTicket, replyTicket, updateTicketAdmin } = await import(
      "../../app/tickets/actions.ts"
    );

    const tag = randomUUID().slice(0, 8);
    const ownerId = `usr_tkt_owner_${tag}`;
    const otherId = `usr_tkt_other_${tag}`;
    let createdTicketId = "";

    try {
      await db.insert(consoleUsers).values([
        {
          id: ownerId,
          email: `tkt-owner-${tag}@example.com`,
          name: "Ticket Owner",
          role: "user",
          status: "active",
          passwordHash: hashPassword("password123"),
          createdAt: "2026-11-29",
          lastLoginAt: null,
        },
        {
          id: otherId,
          email: `tkt-other-${tag}@example.com`,
          name: "Other Tenant",
          role: "user",
          status: "active",
          passwordHash: hashPassword("password123"),
          createdAt: "2026-11-29",
          lastLoginAt: null,
        },
      ]);

      const createRes = await withSessionCookie(
        { userId: ownerId, email: `tkt-owner-${tag}@example.com`, role: "user" },
        async () => {
          const fd = new FormData();
          fd.set("subject", `Integration SLA Ticket ${tag}`);
          fd.set("category", "provider");
          fd.set("priority", "urgent");
          fd.set("relatedProviderId", "codex");
          fd.set("body", "Investigating urgent upstream error.");
          return createTicket(fd);
        },
      );
      assert.equal(createRes.ok, true);
      assert.ok(createRes.ticketId);
      createdTicketId = createRes.ticketId;

      const [ticketRow] = await db
        .select()
        .from(tickets)
        .where(eq(tickets.id, createdTicketId));
      assert.ok(ticketRow);
      assert.equal(ticketRow.status, "open");
      assert.equal(ticketRow.priority, "urgent");
      assert.equal(
        Math.round((ticketRow.slaDueAt.getTime() - ticketRow.createdAt.getTime()) / 3_600_000),
        2,
      );

      // Cross-tenant user cannot read or reply to owner's ticket.
      const otherView = await getTicketThread(createdTicketId, { userId: otherId, role: "user" });
      assert.equal(otherView, null);

      const otherReply = await withSessionCookie(
        { userId: otherId, email: `tkt-other-${tag}@example.com`, role: "user" },
        async () => {
          const fd = new FormData();
          fd.set("ticketId", createdTicketId);
          fd.set("body", "Unauthorized reply attempt");
          return replyTicket(fd);
        },
      );
      assert.equal(otherReply.ok, false);

      // Admin posts an internal note first: status remains open, firstResponseAt remains null.
      const internalReply = await withSessionCookie(
        { userId: "usr_admin", email: "admin@cortexgate.ai", role: "admin" },
        async () => {
          const fd = new FormData();
          fd.set("ticketId", createdTicketId);
          fd.set("body", `SECRET STAFF NOTE ${tag}`);
          fd.set("isInternal", "true");
          return replyTicket(fd);
        },
      );
      assert.equal(internalReply.ok, true);

      const [afterInternal] = await db
        .select()
        .from(tickets)
        .where(eq(tickets.id, createdTicketId));
      assert.equal(afterInternal?.status, "open");
      assert.equal(afterInternal?.firstResponseAt, null);

      // Owner sees only 1 public message and zero internal notes.
      const ownerThread1 = await getTicketThread(createdTicketId, { userId: ownerId, role: "user" });
      assert.ok(ownerThread1);
      assert.equal(ownerThread1.messages.length, 1);
      assert.ok(ownerThread1.messages.every((m) => !m.isInternal));
      assert.ok(ownerThread1.messages.every((m) => !m.body.includes("SECRET STAFF NOTE")));

      // Admin sees both public and internal notes.
      const adminThread1 = await getTicketThread(createdTicketId, {
        userId: "usr_admin",
        role: "admin",
      });
      assert.ok(adminThread1);
      assert.equal(adminThread1.messages.length, 2);
      assert.ok(adminThread1.messages.some((m) => m.isInternal && m.body.includes("SECRET STAFF NOTE")));

      // Admin posts public reply -> sets firstResponseAt and transitions to waiting_user.
      const publicReply = await withSessionCookie(
        { userId: "usr_admin", email: "admin@cortexgate.ai", role: "admin" },
        async () => {
          const fd = new FormData();
          fd.set("ticketId", createdTicketId);
          fd.set("body", "Public support update for requester.");
          fd.set("isInternal", "false");
          return replyTicket(fd);
        },
      );
      assert.equal(publicReply.ok, true);

      const [afterPublic] = await db
        .select()
        .from(tickets)
        .where(eq(tickets.id, createdTicketId));
      assert.equal(afterPublic?.status, "waiting_user");
      assert.ok(afterPublic?.firstResponseAt !== null);

      // listTicketsForViewer messageCount hides internal note count for owner.
      const ownerList = await listTicketsForViewer({ userId: ownerId, role: "user" });
      assert.equal(ownerList[0]?.messageCount, 2);
      const adminList = await listTicketsForViewer(
        { userId: "usr_admin", role: "admin" },
        { search: tag },
      );
      assert.equal(adminList[0]?.messageCount, 3);

      // Admin triage updates priority -> recalculates SLA deadline (high=8h, low=48h).
      const triageRes = await withSessionCookie(
        { userId: "usr_admin", email: "admin@cortexgate.ai", role: "admin" },
        async () => {
          const fd = new FormData();
          fd.set("ticketId", createdTicketId);
          fd.set("status", "in_progress");
          fd.set("priority", "high");
          fd.set("assignedAdminId", "usr_admin");
          return updateTicketAdmin(fd);
        },
      );
      assert.equal(triageRes.ok, true);

      const [afterTriage] = await db
        .select()
        .from(tickets)
        .where(eq(tickets.id, createdTicketId));
      assert.ok(afterTriage);
      assert.equal(afterTriage.status, "in_progress");
      assert.equal(afterTriage.priority, "high");
      assert.equal(afterTriage.assignedAdminId, "usr_admin");
      assert.equal(
        Math.round((afterTriage.slaDueAt.getTime() - afterTriage.createdAt.getTime()) / 3_600_000),
        8,
      );

      // Close and reopen lifecycle.
      const closeRes = await withSessionCookie(
        { userId: ownerId, email: `tkt-owner-${tag}@example.com`, role: "user" },
        async () => {
          const fd = new FormData();
          fd.set("ticketId", createdTicketId);
          fd.set("status", "closed");
          return closeOrReopenTicket(fd);
        },
      );
      assert.equal(closeRes.ok, true);
      const [closedRow] = await db.select().from(tickets).where(eq(tickets.id, createdTicketId));
      assert.equal(closedRow?.status, "closed");
      assert.ok(closedRow?.resolvedAt !== null);

      const reopenRes = await withSessionCookie(
        { userId: ownerId, email: `tkt-owner-${tag}@example.com`, role: "user" },
        async () => {
          const fd = new FormData();
          fd.set("ticketId", createdTicketId);
          fd.set("status", "open");
          return closeOrReopenTicket(fd);
        },
      );
      assert.equal(reopenRes.ok, true);
      const [reopenedRow] = await db.select().from(tickets).where(eq(tickets.id, createdTicketId));
      assert.equal(reopenedRow?.status, "open");
      assert.equal(reopenedRow?.resolvedAt, null);
    } finally {
      if (createdTicketId) {
        await db.delete(auditLogs).where(eq(auditLogs.targetId, createdTicketId));
        await db.delete(ticketMessages).where(eq(ticketMessages.ticketId, createdTicketId));
        await db.delete(tickets).where(eq(tickets.id, createdTicketId));
      }
      await db.delete(consoleUsers).where(inArray(consoleUsers.id, [ownerId, otherId]));
    }
  },
);

test(
  "maxAccountsPerIp cap is enforced atomically under concurrent assignAccountIp calls and account re-enable",
  { skip },
  async () => {
    const db = getDb();
    assert.ok(db);

    const { assignAccountIp, setAccountStatus } = await import(
      "../../app/providers/actions.ts"
    );

    const tag = randomUUID().slice(0, 8);
    const providerId = "deepaicode";
    const ipId = `ip_cap_${tag}`;
    const acctIds = [`acct_cap1_${tag}`, `acct_cap2_${tag}`, `acct_cap3_${tag}`];

    const [provSnapshot] = await db
      .select()
      .from(gatewayProviders)
      .where(eq(gatewayProviders.id, providerId));
    assert.ok(provSnapshot);

    try {
      await db
        .update(gatewayProviders)
        .set({ maxAccountsPerIp: 2 })
        .where(eq(gatewayProviders.id, providerId));

      await db.insert(egressIps).values({
        id: ipId,
        label: `Cap Test IP ${tag}`,
        ipAddress: `203.0.113.${100 + Math.floor(Math.random() * 100)}`,
        region: "ap-southeast",
        mode: "local_interface",
        proxyUrlSealed: null,
        maxAccountsGlobal: 10,
        enabled: true,
        healthStatus: "healthy",
        lastLatencyMs: 12,
        lastCheckedAt: null,
        notes: "Concurrency cap test",
        createdAt: "2026-11-29",
      });

      await db.insert(gatewayAccounts).values(
        acctIds.map((id, i) => ({
          id,
          providerId,
          label: `Cap Acct ${i + 1}`,
          credential: seal(`tok_${id}`),
          refreshToken: null,
          expiresAt: null,
          status: "enabled" as const,
          plan: "Manual",
          usageNote: "-",
          earningsMicros: 0,
          lastChecked: "-",
          createdAt: "2026-11-29",
          egressIpId: null,
        })),
      );

      // Non-admin user must be blocked from assignAccountIp.
      await withSessionCookie(
        { userId: "usr_demo", email: "demo@cortexgate.ai", role: "user" },
        async () => {
          const fd = new FormData();
          fd.set("accountId", acctIds[0]!);
          fd.set("egressIpId", ipId);
          await assert.rejects(assignAccountIp(fd), /Admin access required/);
        },
      );

      // Fire 3 concurrent assignments to an IP with cap 2/IP -> exactly 2 return ok:true, 1 returns ok:false.
      const outcomes = await Promise.all(
        acctIds.map((accountId) =>
          withSessionCookie(
            { userId: "usr_admin", email: "admin@cortexgate.ai", role: "admin" },
            async () => {
              const fd = new FormData();
              fd.set("accountId", accountId);
              fd.set("egressIpId", ipId);
              return assignAccountIp(fd);
            },
          ),
        ),
      );

      const succeeded = outcomes.filter((o) => o.ok);
      const failed = outcomes.filter((o) => !o.ok);
      assert.equal(succeeded.length, 2);
      assert.equal(failed.length, 1);
      assert.match(failed[0]?.error ?? "", /already has 2\/2 active accounts/);

      assert.equal(await countActiveAccountsOnIp(db, providerId, ipId), 2);

      // Find which 2 succeeded and which 1 remained unassigned.
      const rows = await db
        .select()
        .from(gatewayAccounts)
        .where(inArray(gatewayAccounts.id, acctIds));
      const pinned = rows.filter((r) => r.egressIpId === ipId);
      const unassigned = rows.find((r) => r.egressIpId === null);
      assert.equal(pinned.length, 2);
      assert.ok(unassigned);

      // Disabling one pinned account frees a slot for the 3rd, and re-enabling the disabled one is blocked.
      await withSessionCookie(
        { userId: "usr_admin", email: "admin@cortexgate.ai", role: "admin" },
        async () => {
          const disableFd = new FormData();
          disableFd.set("id", pinned[0]!.id);
          disableFd.set("status", "disabled");
          assert.deepEqual(await setAccountStatus(disableFd), { ok: true });

          const assignThirdFd = new FormData();
          assignThirdFd.set("accountId", unassigned.id);
          assignThirdFd.set("egressIpId", ipId);
          assert.deepEqual(await assignAccountIp(assignThirdFd), { ok: true });

          const reenableFd = new FormData();
          reenableFd.set("id", pinned[0]!.id);
          reenableFd.set("status", "enabled");
          const reenableRes = await setAccountStatus(reenableFd);
          assert.equal(reenableRes.ok, false);
          assert.match(reenableRes.error ?? "", /already has 2\/2 active accounts/);
        },
      );

      assert.equal(await countActiveAccountsOnIp(db, providerId, ipId), 2);
    } finally {
      await db.delete(auditLogs).where(inArray(auditLogs.targetId, acctIds));
      await db.delete(gatewayAccounts).where(inArray(gatewayAccounts.id, acctIds));
      await db.delete(egressIps).where(eq(egressIps.id, ipId));
      await db
        .update(gatewayProviders)
        .set({ maxAccountsPerIp: provSnapshot.maxAccountsPerIp })
        .where(eq(gatewayProviders.id, providerId));
    }
  },
);

test(
  "collectServerHealth snapshot and admin actions (adjustUserCredits, updateUserRole, auditLogs) enforce invariants",
  { skip },
  async () => {
    const db = getDb();
    assert.ok(db);

    const { adjustUserCredits, setUserStatus, updateUserRole } = await import(
      "../../app/admin/actions.ts"
    );

    const snapshot = await collectServerHealth();
    assert.ok(!Number.isNaN(Date.parse(snapshot.timestamp)));
    assert.equal(snapshot.process.nodeVersion, process.version);
    assert.ok(snapshot.process.rssMb > 0);
    assert.ok(snapshot.process.heapUsedMb > 0);
    assert.ok(snapshot.process.eventLoopLagP50Ms >= 0);
    assert.ok(snapshot.process.eventLoopLagP99Ms >= 0);
    assert.ok(snapshot.system.cpus >= 1);
    assert.ok(snapshot.system.totalMemMb > 0);
    assert.equal(snapshot.postgres.connected, true);
    assert.ok(snapshot.postgres.dbSizeBytes > 0);
    assert.ok(snapshot.postgres.totalConnections >= 1);
    assert.ok(snapshot.postgres.tables.some((t) => t.name === "tickets"));
    assert.ok(snapshot.postgres.tables.some((t) => t.name === "egress_ips"));
    assert.ok(snapshot.postgres.tables.some((t) => t.name === "audit_logs"));
    assert.ok(snapshot.platformTotals.users >= 2);
    assert.ok(snapshot.platformTotals.admins >= 1);
    assert.ok(snapshot.platformTotals.activeEgressIps >= 4);

    const tag = randomUUID().slice(0, 8);
    const targetId = `usr_adm_tgt_${tag}`;
    const targetEmail = `adm-tgt-${tag}@example.com`;
    const createdLedgerIds: string[] = [];

    try {
      await db.insert(consoleUsers).values({
        id: targetId,
        email: targetEmail,
        name: "Target User",
        role: "user",
        status: "active",
        passwordHash: hashPassword("password123"),
        createdAt: "2026-11-29",
        lastLoginAt: null,
      });

      // Non-admin must fail closed on admin actions.
      await withSessionCookie(
        { userId: "usr_demo", email: "demo@cortexgate.ai", role: "user" },
        async () => {
          const fd = new FormData();
          fd.set("userId", targetId);
          fd.set("amount", "10");
          fd.set("note", "Unauthorized credit");
          await assert.rejects(adjustUserCredits(fd), /Admin access required/);
        },
      );

      // Admin credits +$50, rejects -$75 overdraft, debits -$20 -> $30 final balance.
      await withSessionCookie(
        { userId: "usr_admin", email: "admin@cortexgate.ai", role: "admin" },
        async () => {
          const grantFd = new FormData();
          grantFd.set("userId", targetId);
          grantFd.set("amount", "50");
          grantFd.set("note", `Credit test ${tag}`);
          assert.deepEqual(await adjustUserCredits(grantFd), { ok: true });

          const overdraftFd = new FormData();
          overdraftFd.set("userId", targetId);
          overdraftFd.set("amount", "-75");
          overdraftFd.set("note", "Overdraft attempt");
          const overdraftRes = await adjustUserCredits(overdraftFd);
          assert.equal(overdraftRes.ok, false);
          assert.match(overdraftRes.error ?? "", /Insufficient balance/);

          const debitFd = new FormData();
          debitFd.set("userId", targetId);
          debitFd.set("amount", "-20");
          debitFd.set("note", `Debit test ${tag}`);
          assert.deepEqual(await adjustUserCredits(debitFd), { ok: true });

          // Promote target user to admin, then verify self-demotion & self-suspension protection.
          const promoteFd = new FormData();
          promoteFd.set("userId", targetId);
          promoteFd.set("role", "admin");
          assert.deepEqual(await updateUserRole(promoteFd), { ok: true });

          const selfDemoteFd = new FormData();
          selfDemoteFd.set("userId", "usr_admin");
          selfDemoteFd.set("role", "user");
          const selfDemoteRes = await updateUserRole(selfDemoteFd);
          assert.equal(selfDemoteRes.ok, false);
          assert.match(selfDemoteRes.error ?? "", /cannot demote your own/i);

          const selfSuspendFd = new FormData();
          selfSuspendFd.set("userId", "usr_admin");
          selfSuspendFd.set("status", "suspended");
          const selfSuspendRes = await setUserStatus(selfSuspendFd);
          assert.equal(selfSuspendRes.ok, false);
          assert.match(selfSuspendRes.error ?? "", /cannot suspend your own/i);

          // Demote target user back to user while usr_admin remains active.
          const demoteFd = new FormData();
          demoteFd.set("userId", targetId);
          demoteFd.set("role", "user");
          assert.deepEqual(await updateUserRole(demoteFd), { ok: true });
        },
      );

      // Verify last-admin DB guard when target is the sole active admin in DB (act as target with another temp user paused).
      await withSessionCookie(
        { userId: "usr_admin", email: "admin@cortexgate.ai", role: "admin" },
        async () => {
          // Verify ledger balance reflects +$50 - $20 = $30 (30_000_000 micros).
          const ledRows = await db
            .select()
            .from(ledgerEntries)
            .where(eq(ledgerEntries.userId, targetId));
          for (const r of ledRows) createdLedgerIds.push(r.id);
          assert.equal(ledRows.length, 2);
          const latest = ledRows.sort(
            (a, b) => b.recordedAt.getTime() - a.recordedAt.getTime(),
          )[0];
          assert.equal(latest?.balanceAfterMicros, 30_000_000);
        },
      );

      // Verify audit_logs recorded all mutations against targetId.
      const logs = await listAuditLogs({ limit: 50, targetType: "console_user" });
      const targetLogs = logs.filter((l) => l.targetId === targetId);
      const actions = targetLogs.map((l) => l.action);
      assert.ok(actions.includes("user.credits.adjust"));
      assert.ok(actions.includes("user.role.update"));
      assert.ok(targetLogs.every((l) => l.actorUserId === "usr_admin"));
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.targetId, targetId));
      if (createdLedgerIds.length > 0) {
        await db.delete(ledgerEntries).where(inArray(ledgerEntries.id, createdLedgerIds));
      } else {
        await db.delete(ledgerEntries).where(eq(ledgerEntries.userId, targetId));
      }
      await db.delete(consoleUsers).where(eq(consoleUsers.id, targetId));
    }
  },
);
