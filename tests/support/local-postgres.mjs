import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import pg from "pg";
import { applyMigrations } from "../../scripts/migrate.mjs";

const EXPECTED_ADMIN_AUDIT_ACTIONS = [
  "login_success",
  "login_failure",
  "logout",
  "record_deleted",
  "abuse_report_reviewed",
  "abuse_report_dismissed",
  "smartlink_disabled_for_abuse",
  "bulk_import_job_created",
  "bulk_import_job_cancelled",
  "bulk_import_job_retried",
  "domain_blocked",
  "domain_unblocked",
  "domain_allowed",
  "domain_allow_removed",
  "security_check_run",
  "quarantine_restored",
  "quarantine_disabled",
  "quarantine_deleted",
  "mfa_enabled",
  "mfa_disabled",
  "session_revoked",
  "sessions_revoked",
  "deletion_request_created",
  "deletion_request_verified",
  "deletion_request_completed",
  "deletion_request_rejected",
  "device_research_reviewed",
  "device_signal_reviewed",
  "device_research_source_changed",
];

async function assertAdminAuditActionVocabulary(client) {
  const auditConstraint =
    (
      await client.query(
        `SELECT pg_get_constraintdef(oid) AS definition
       FROM pg_constraint
       WHERE conrelid='admin_audit_events'::regclass
         AND conname='admin_audit_events_action_check'`,
      )
    ).rows[0]?.definition ?? "";

  for (const action of EXPECTED_ADMIN_AUDIT_ACTIONS) {
    assert.ok(
      auditConstraint.includes(action),
      `Missing administrator audit action ${action}.`,
    );
  }

  await client.query(
    `INSERT INTO admin_audit_events(actor_email,action)
     SELECT 'migration-test@example.invalid', action
     FROM unnest($1::text[]) AS expected_actions(action)`,
    [EXPECTED_ADMIN_AUDIT_ACTIONS],
  );
  const accepted = await client.query(
    `SELECT action FROM admin_audit_events
     WHERE actor_email='migration-test@example.invalid'
     ORDER BY action`,
  );
  assert.deepEqual(
    accepted.rows.map((row) => row.action).sort(),
    [...EXPECTED_ADMIN_AUDIT_ACTIONS].sort(),
  );
  await assert.rejects(
    client.query(
      "INSERT INTO admin_audit_events(actor_email,action) VALUES('migration-test@example.invalid','not_a_real_action')",
    ),
    (error) => error.code === "23514",
  );
}

const local = new URL(
  process.env.SMARTLINK_TEST_PG_URL ?? "postgresql://localhost/postgres",
);
if (!["localhost", "127.0.0.1", "[::1]"].includes(local.hostname))
  throw new Error("Use a local disposable PostgreSQL server.");
const name = "smartlink_test_" + randomBytes(8).toString("hex");
const admin = new pg.Client({ connectionString: local.href });
await admin.connect();
let db,
  pool,
  server,
  created = false;
try {
  const freshName = name + "_fresh";
  const freshUrl = new URL(local);
  freshUrl.pathname = "/" + freshName;
  await admin.query(`CREATE DATABASE ${freshName}`);
  const fresh = new pg.Client({ connectionString: freshUrl.href });
  try {
    await fresh.connect();
    await applyMigrations(fresh);
    assert.equal(
      (await fresh.query("SELECT count(*)::int AS count FROM schema_migrations"))
        .rows[0].count,
      22,
    );
    const enabledTemplates = await fresh.query(
      `SELECT template_id FROM smartlink_link_templates
       WHERE enabled=true AND publication_status='enabled'
       ORDER BY template_id`,
    );
    assert.equal(enabledTemplates.rows.length, 52);
    assert.ok(
      enabledTemplates.rows.some((row) => row.template_id === "telegram-native"),
    );
    assert.ok(enabledTemplates.rows.some((row) => row.template_id === "website"));
    const popularAppEvidence = await fresh.query(
      `SELECT template_id,evidence_status FROM smartlink_link_templates
       WHERE template_id IN ('instagram-profile','viber-chat','steam-app','whatsapp-share-link')
       ORDER BY template_id`,
    );
    assert.deepEqual(popularAppEvidence.rows, [
      { template_id: "instagram-profile", evidence_status: "candidate" },
      { template_id: "steam-app", evidence_status: "candidate" },
      { template_id: "viber-chat", evidence_status: "candidate" },
      { template_id: "whatsapp-share-link", evidence_status: "candidate" },
    ]);
    assert.equal(
      (await fresh.query("SELECT to_regnamespace('ua_retired') AS archive")).rows[0]
        .archive,
      null,
    );
    const freshSettings = (
      await fresh.query(
        "SELECT retention_days,revision FROM smartlink_settings WHERE singleton",
      )
    ).rows[0];
    assert.deepEqual(freshSettings, { retention_days: 90, revision: 4 });
    assert.equal(
      (await fresh.query("SELECT count(*) FROM smartlink_clicks")).rows[0].count,
      "0",
    );
    assert.equal(
      (await fresh.query("SELECT count(*) FROM smartlink_security_counts")).rows[0]
        .count,
      "0",
    );
    assert.equal(
      (await fresh.query("SELECT to_regclass('smartlink_abuse_reports') AS reports"))
        .rows[0].reports,
      "smartlink_abuse_reports",
    );
    assert.equal(
      (await fresh.query("SELECT to_regclass('device_catalog') AS catalog")).rows[0]
        .catalog,
      "device_catalog",
    );
    assert.equal(
      (await fresh.query("SELECT to_regclass('device_catalog_missing_queue') AS queue"))
        .rows[0].queue,
      "device_catalog_missing_queue",
    );
    assert.equal(
      (
        await fresh.query(
          "SELECT to_regclass('device_catalog_capture_bindings') AS bindings",
        )
      ).rows[0].bindings,
      "device_catalog_capture_bindings",
    );
    for (const table of [
      "device_research_sources",
      "device_research_cache",
      "device_research_candidates",
      "device_research_candidate_fields",
      "device_catalog_field_history",
      "device_catalog_signal_matches",
    ]) {
      assert.equal(
        (await fresh.query("SELECT to_regclass($1) AS name", [table])).rows[0].name,
        table,
      );
    }
    const researchSource = (
      await fresh.query(
        "SELECT hostname,adapter,min_interval_seconds,daily_budget FROM device_research_sources WHERE source_key='wikipedia_en'",
      )
    ).rows[0];
    assert.deepEqual(researchSource, {
      hostname: "en.wikipedia.org",
      adapter: "mediawiki_rest",
      min_interval_seconds: 8,
      daily_budget: 80,
    });
    const queueStatusConstraint = (
      await fresh.query(
        "SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='device_catalog_missing_queue'::regclass AND conname='device_catalog_missing_queue_status_check'",
      )
    ).rows[0].definition;
    assert.ok(queueStatusConstraint.includes("retrying"));
    const researchQueueColumns = (
      await fresh.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name='device_catalog_missing_queue'",
      )
    ).rows.map((row) => row.column_name);
    assert.ok(researchQueueColumns.includes("last_result_note"));
    assert.ok(researchQueueColumns.includes("locked_by"));
    const signalExpiryColumn = (
      await fresh.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name='device_catalog_signal_matches' AND column_name='expires_at'",
      )
    ).rows[0]?.column_name;
    assert.equal(signalExpiryColumn, "expires_at");
    const deepUaColumn = await fresh.query(
      "SELECT column_name FROM information_schema.columns WHERE table_name='smartlink_clicks' AND column_name='deep_ua_signals'",
    );
    assert.equal(deepUaColumn.rowCount, 1);
    const mfaColumns = (
      await fresh.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema='public' AND table_name='admin_mfa'
         ORDER BY column_name`,
      )
    ).rows.map((row) => row.column_name);
    assert.deepEqual(mfaColumns, [
      "actor_email",
      "created_at",
      "enabled_at",
      "failed_attempts",
      "locked_until",
      "pending_secret_ciphertext",
      "secret_ciphertext",
      "updated_at",
    ]);
    assert.equal(
      (await fresh.query("SELECT to_regclass('admin_mfa_recovery_codes') AS recovery"))
        .rows[0].recovery,
      "admin_mfa_recovery_codes",
    );
    assert.equal(
      (
        await fresh.query(
          "SELECT to_regclass('device_research_source_targets') AS targets",
        )
      ).rows[0].targets,
      "device_research_source_targets",
    );
    const researchSources = (
      await fresh.query(
        `SELECT source_key,enabled,hostname,adapter,source_status,
                min_interval_seconds,hourly_budget,daily_budget
         FROM device_research_sources ORDER BY source_key`,
      )
    ).rows;
    assert.deepEqual(researchSources, [
      {
        source_key: "gsmarena",
        enabled: true,
        hostname: "www.gsmarena.com",
        adapter: "api_anything_html",
        source_status: "active",
        min_interval_seconds: 15,
        hourly_budget: 4,
        daily_budget: 8,
      },
      {
        source_key: "techapi",
        enabled: false,
        hostname: "gettechapi.github.io",
        adapter: "techapi_static_json",
        source_status: "active",
        min_interval_seconds: 5,
        hourly_budget: 6,
        daily_budget: 12,
      },
      {
        source_key: "wikidata_wdqs",
        enabled: true,
        hostname: "query.wikidata.org",
        adapter: "wikidata_sparql",
        source_status: "active",
        min_interval_seconds: 10,
        hourly_budget: 10,
        daily_budget: 30,
      },
      {
        source_key: "wikipedia_en",
        enabled: true,
        hostname: "en.wikipedia.org",
        adapter: "mediawiki_rest",
        source_status: "active",
        min_interval_seconds: 8,
        hourly_budget: 80,
        daily_budget: 80,
      },
    ]);
    assert.equal(
      (await fresh.query("SELECT to_regclass('techapi_collection_cache') AS cache"))
        .rows[0].cache,
      "techapi_collection_cache",
    );
    assert.equal(
      (
        await fresh.query(
          "SELECT count(*)::int AS count FROM information_schema.columns WHERE table_name='device_research_sources' AND column_name='last_success_at'",
        )
      ).rows[0].count,
      1,
    );
    // TechAPI is intentionally disabled until an administrator explicitly enables it.
    assert.equal(
      researchSources.find((source) => source.source_key === "techapi")?.enabled,
      false,
    );
    // Simulate a database that already applied the original paused 0014 candidate.
    // 0015 must enable GSMArena while preserving stricter administrator pacing.
    await fresh.query(
      `UPDATE device_research_sources
       SET enabled=false,source_status='blocked',robots_allowed=false,
           robots_checked_at=now(),robots_policy_text='User-agent: *\\nDisallow: /',
           min_interval_seconds=20,hourly_budget=3,daily_budget=5
       WHERE source_key='gsmarena'`,
    );
    await fresh.query(
      "DELETE FROM schema_migrations WHERE version='0015_enable_gsmarena_candidate_source'",
    );
    await applyMigrations(fresh);
    const enabledGsma = (
      await fresh.query(
        `SELECT enabled,source_status,robots_allowed,robots_checked_at,robots_policy_text,
                min_interval_seconds,hourly_budget,daily_budget
         FROM device_research_sources WHERE source_key='gsmarena'`,
      )
    ).rows[0];
    assert.deepEqual(enabledGsma, {
      enabled: true,
      source_status: "active",
      robots_allowed: null,
      robots_checked_at: null,
      robots_policy_text: null,
      min_interval_seconds: 20,
      hourly_budget: 3,
      daily_budget: 5,
    });
    assert.equal(
      (
        await fresh.query(
          "SELECT count(*)::int AS count FROM information_schema.columns WHERE table_name='device_research_sources' AND column_name='robots_policy_text'",
        )
      ).rows[0].count,
      1,
    );
    // Recreate the exact incomplete 0012 CHECK to prove 0013 repairs an already-migrated database.
    await fresh.query(
      "DELETE FROM schema_migrations WHERE version='0013_admin_audit_action_union'",
    );
    await fresh.query(`
      ALTER TABLE admin_audit_events
        DROP CONSTRAINT admin_audit_events_action_check,
        ADD CONSTRAINT admin_audit_events_action_check CHECK (action IN (
          'login_success','login_failure','logout','record_deleted',
          'abuse_report_reviewed','abuse_report_dismissed','smartlink_disabled_for_abuse',
          'bulk_import_job_created','bulk_import_job_cancelled','bulk_import_job_retried',
          'device_research_reviewed','device_signal_reviewed','device_research_source_changed'
        ))
    `);
    await applyMigrations(fresh);
    await assertAdminAuditActionVocabulary(fresh);
    await fresh.query(
      "INSERT INTO smartlinks(name,slug,destination_url,fallback_url,status,source,internal_number,is_custom_alias) VALUES('Link adjd','adjd','https://destination.example/','https://destination.example/','active','public_shortener',nextval('smartlink_public_link_number_seq'),true),('Link Jdjd','Jdjd','https://destination.example/','https://destination.example/','active','public_shortener',nextval('smartlink_public_link_number_seq'),true)",
    );
    await assert.rejects(
      fresh.query(
        "INSERT INTO smartlinks(name,slug,destination_url,fallback_url,status,source,internal_number,is_custom_alias) VALUES('Case collision','Adjd','https://destination.example/','https://destination.example/','active','public_shortener',nextval('smartlink_public_link_number_seq'),true)",
      ),
      (error) => error.code === "23505",
    );
    for (const invalidAlias of ["a_dj", "ad j", "ad!j", "abcdefgh"]) {
      await assert.rejects(
        fresh.query(
          "INSERT INTO smartlinks(name,slug,destination_url,fallback_url,status,source,internal_number,is_custom_alias) VALUES('Invalid public',$1,'https://destination.example/','https://destination.example/','active','public_shortener',nextval('smartlink_public_link_number_seq'),true)",
          [invalidAlias],
        ),
        (error) => error.code === "23514",
      );
    }
    await fresh.query(
      "INSERT INTO smartlinks(name,slug,destination_url,fallback_url,status,source,internal_number,is_custom_alias) VALUES('Automatic Cdf3','Cdf3','https://destination.example/','https://destination.example/','active','public_shortener',nextval('smartlink_public_link_number_seq'),false)",
    );
    const freshLink = await fresh.query("SELECT id FROM smartlinks WHERE slug='adjd'");
    const freshServerOnly = await fresh.query(
      "INSERT INTO smartlink_clicks(smartlink_id,click_reference,consent_status,notice_revision,consent_notice,expires_at,raw_user_agent,user_agent,visitor_cookie_hash,request_metadata) VALUES($1,gen_random_uuid(),'server_only',4,'Server-only test',now()+interval '90 days','Mozilla/5.0 Firefox/133.0','Mozilla/5.0 Firefox/133.0',repeat('c',64),'{\"acceptLanguage\":\"en-GB\",\"clientHintHeaders\":{}}'::jsonb) RETURNING id,deep_ua_signals",
      [freshLink.rows[0].id],
    );
    assert.ok(freshServerOnly.rows[0].id);
    assert.deepEqual(freshServerOnly.rows[0].deep_ua_signals, {});
    await assert.rejects(
      fresh.query("UPDATE smartlink_clicks SET deep_ua_signals=$1::jsonb WHERE id=$2", [
        '{"modelCode":"SM-S928B"}',
        freshServerOnly.rows[0].id,
      ]),
      (error) => error.code === "23514",
    );
    await assert.rejects(
      fresh.query(
        "INSERT INTO smartlink_clicks(smartlink_id,consent_status,expires_at,visitor_cookie_hash) VALUES($1,'declined',now()+interval '90 days',repeat('d',64))",
        [freshLink.rows[0].id],
      ),
      (error) => error.code === "23514",
    );
    await assert.rejects(
      fresh.query(
        "INSERT INTO smartlink_clicks(smartlink_id,click_reference,consent_status,notice_revision,consent_notice,expires_at,screen_width) VALUES($1,gen_random_uuid(),'server_only',4,'Server-only test',now()+interval '90 days',1280)",
        [freshLink.rows[0].id],
      ),
      (error) => error.code === "23514",
    );
    await assert.rejects(
      fresh.query(
        "INSERT INTO smartlinks(name,slug,destination_url,fallback_url,status,source,internal_number,is_custom_alias) VALUES('Invalid public','aaaa','https://destination.example/','https://destination.example/','active','public_shortener',nextval('smartlink_public_link_number_seq'),false)",
      ),
      (error) => error.code === "23514",
    );
    await assert.rejects(
      fresh.query(
        "INSERT INTO smartlinks(name,slug,destination_url,fallback_url,status,source,is_custom_alias) VALUES('Missing number','Cdf4','https://destination.example/','https://destination.example/','active','public_shortener',true)",
      ),
      (error) => error.code === "23514",
    );
    await fresh.query(
      `UPDATE smartlink_link_templates
       SET enabled=false,publication_status='blocked'
       WHERE template_id='telegram-native'`,
    );
    await applyMigrations(fresh);
    assert.equal(
      (await fresh.query("SELECT count(*)::int AS count FROM schema_migrations"))
        .rows[0].count,
      22,
    );
    assert.deepEqual(
      (
        await fresh.query(
          `SELECT enabled,publication_status FROM smartlink_link_templates
         WHERE template_id='telegram-native'`,
        )
      ).rows[0],
      { enabled: false, publication_status: "blocked" },
    );
    assert.deepEqual(
      (
        await fresh.query(
          `SELECT column_name FROM information_schema.columns
         WHERE table_schema='public' AND table_name='smartlinks'
           AND column_name IN ('app_link_app','app_link_content_type','app_link_content_id')
         ORDER BY column_name`,
        )
      ).rows.map((row) => row.column_name),
      ["app_link_app", "app_link_content_id", "app_link_content_type"],
    );
    assert.deepEqual(
      (
        await fresh.query(
          "SELECT enabled FROM device_research_sources WHERE source_key='techapi'",
        )
      ).rows[0],
      { enabled: false },
    );
    assert.equal(
      (
        await fresh.query(
          "SELECT count(*)::int AS count FROM smartlink_link_templates WHERE template_id='whatsapp-in-app-browser'",
        )
      ).rows[0].count,
      0,
    );
    assert.equal(
      (
        await fresh.query(
          "SELECT count(*)::int AS count FROM smartlink_link_templates WHERE template_id='whatsapp-share-link'",
        )
      ).rows[0].count,
      1,
    );
    process.stdout.write(
      "Fresh PostgreSQL install, 3.0.0 22-migration schema, reconciled 52-template catalogue, WhatsApp share-link migration, app-link metadata columns, TechAPI disabled-by-default source, 30-field research schema, queue/cache/review and signal-match tables, custom-alias constraints, automatic-slug restrictions, canonical uniqueness, server-only row constraints, migration rerun, cumulative admin audit actions and empty legacy retirement verified.\n",
    );
  } finally {
    await fresh.end();
    await admin.query(`DROP DATABASE ${freshName} WITH (FORCE)`);
  }
  // Upgrade a populated 2.3.2 schema through migrations 0010–0014.
  const prior230 = name + "_230";
  const prior230Url = new URL(local);
  prior230Url.pathname = "/" + prior230;
  await admin.query(`CREATE DATABASE ${prior230}`);
  const previous230 = new pg.Client({ connectionString: prior230Url.href });
  try {
    await previous230.connect();
    await previous230.query(
      "CREATE TABLE schema_migrations(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    const files = [
      "0001_stage2_visitor_collection",
      "0002_stage4_admin",
      "0003_smartlinks",
      "0004_retire_checker",
      "0005_device_intelligence",
      "0006_advanced_device_intelligence",
      "0007_public_shortener",
      "0008_custom_alias_alphanumeric",
      "0009_compact_opening_notice",
    ];
    for (const file of files) {
      await previous230.query(await readFile(`db/migrations/${file}.sql`, "utf8"));
      if (file === "0003_smartlinks")
        await previous230.query(
          "UPDATE smartlink_settings SET retention_days=90 WHERE singleton",
        );
      await previous230.query(
        "INSERT INTO schema_migrations(version) VALUES($1) ON CONFLICT DO NOTHING",
        [file],
      );
    }
    await previous230.query(
      "INSERT INTO smartlinks(name,slug,destination_url,fallback_url,status,source,internal_number,is_custom_alias) VALUES('Existing public link','Cdf3','https://destination.example/','https://destination.example/','active','public_shortener',nextval('smartlink_public_link_number_seq'),true)",
    );
    assert.equal(
      (
        await previous230.query(
          "SELECT revision FROM smartlink_settings WHERE singleton",
        )
      ).rows[0].revision,
      4,
    );
    const oldVisit = await previous230.query(
      "INSERT INTO smartlink_clicks(smartlink_id,consent_status,expires_at) SELECT id,'declined',now()+interval '90 days' FROM smartlinks RETURNING id,expires_at",
    );
    await applyMigrations(previous230);
    await applyMigrations(previous230);
    await assertAdminAuditActionVocabulary(previous230);
    assert.deepEqual(
      (
        await previous230.query(
          "SELECT id,expires_at FROM smartlink_clicks WHERE id=$1",
          [oldVisit.rows[0].id],
        )
      ).rows,
      oldVisit.rows,
    );
    const migrated230 = await previous230.query(
      "SELECT slug,source,is_custom_alias FROM smartlinks WHERE slug='Cdf3'",
    );
    assert.deepEqual(migrated230.rows, [
      { slug: "Cdf3", source: "public_shortener", is_custom_alias: true },
    ]);
    const settings230 = (
      await previous230.query(
        "SELECT retention_days,revision FROM smartlink_settings WHERE singleton",
      )
    ).rows[0];
    assert.deepEqual(settings230, { retention_days: 90, revision: 4 });
    const serverOnly = await previous230.query(
      "INSERT INTO smartlink_clicks(smartlink_id,click_reference,consent_status,notice_revision,consent_notice,expires_at,raw_user_agent,user_agent,visitor_cookie_hash,request_metadata) SELECT id,gen_random_uuid(),'server_only',4,'JavaScript-disabled server request',now()+interval '90 days','Mozilla/5.0 Firefox/133.0','Mozilla/5.0 Firefox/133.0',repeat('a',64),'{\"acceptLanguage\":\"en-GB\",\"clientHintHeaders\":{}}'::jsonb FROM smartlinks RETURNING id,consent_status,visitor_cookie_hash",
    );
    assert.equal(serverOnly.rows[0].consent_status, "server_only");
    assert.equal(serverOnly.rows[0].visitor_cookie_hash, "a".repeat(64));
    await assert.rejects(
      previous230.query(
        "INSERT INTO smartlink_clicks(smartlink_id,consent_status,expires_at,visitor_cookie_hash) SELECT id,'declined',now()+interval '90 days',repeat('b',64) FROM smartlinks",
      ),
      (error) => error.code === "23514",
    );
    await previous230.query(
      "INSERT INTO smartlinks(name,slug,destination_url,fallback_url,status,source,internal_number,is_custom_alias) VALUES('New adjd','adjd','https://destination.example/','https://destination.example/','active','public_shortener',nextval('smartlink_public_link_number_seq'),true),('New Jdjd','Jdjd','https://destination.example/','https://destination.example/','active','public_shortener',nextval('smartlink_public_link_number_seq'),true)",
    );
    await assert.rejects(
      previous230.query(
        "INSERT INTO smartlinks(name,slug,destination_url,fallback_url,status,source,internal_number,is_custom_alias) VALUES('Invalid automatic','aaaa','https://destination.example/','https://destination.example/','active','public_shortener',nextval('smartlink_public_link_number_seq'),false)",
      ),
      (error) => error.code === "23514",
    );
    assert.equal(
      (await previous230.query("SELECT count(*)::int AS count FROM device_catalog"))
        .rows[0].count,
      0,
    );
    process.stdout.write(
      "Populated 2.3.2 to 2.5.0 upgrade, preserved links/retention, server-only row acceptance, cancelled cookie rejection, revised alias rules and no fabricated catalog backfill verified.\n",
    );
  } finally {
    await previous230.end();
    await admin.query(`DROP DATABASE ${prior230} WITH (FORCE)`);
  }

  // Simulate a populated 2.1.0 database with its own choice of retention.
  const prior = name + "_prior";
  const priorUrl = new URL(local);
  priorUrl.pathname = "/" + prior;
  await admin.query(`CREATE DATABASE ${prior}`);
  const previous = new pg.Client({ connectionString: priorUrl.href });
  try {
    await previous.connect();
    for (const file of [
      "0001_stage2_visitor_collection",
      "0002_stage4_admin",
      "0003_smartlinks",
      "0004_retire_checker",
    ])
      await previous.query(await readFile(`db/migrations/${file}.sql`, "utf8"));
    await previous.query(
      "INSERT INTO smartlinks(name,slug,destination_url,status) VALUES('Earlier link','0123456789abcdef','https://destination.example/','active')",
    );
    const legacyExpiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await previous.query(
      "INSERT INTO smartlink_clicks(smartlink_id,click_reference,consent_status,consented_at,notice_revision,consent_notice,client_hints,detection_sources,detection_confidence,availability,expires_at) SELECT id,gen_random_uuid(),'accepted',now(),1,'Original notice','{}','{}','{}','{}',$1 FROM smartlinks",
      [legacyExpiry],
    );
    // The prior installer recorded these ledger entries; apply 0005 to reach the exact 2.1.0 schema.
    await previous.query(
      "INSERT INTO schema_migrations(version) VALUES ('0003_smartlinks'),('0004_retire_checker')",
    );
    await previous.query(
      await readFile("db/migrations/0005_device_intelligence.sql", "utf8"),
    );
    const legacySecurityExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await previous.query(
      "INSERT INTO smartlink_security_counts(bucket_day,reason,request_count,trust_score,risk_level,positive_reasons,negative_reasons,risk_explanation,expires_at) VALUES((now() AT TIME ZONE 'UTC')::date,'invalid_payload',2,45,'Medium','[]','[]','Legacy aggregate',$1)",
      [legacySecurityExpiry],
    );
    await previous.query(
      "UPDATE smartlink_clicks SET trust_score=72,risk_level='Medium',fingerprint_hash=repeat('a',64),fingerprint_version='v1',risk_explanation='Legacy trust assessment' WHERE consent_status='accepted'",
    );
    const declineBeforeUpgrade = await previous.query(
      "INSERT INTO smartlink_clicks(smartlink_id,consent_status,expires_at) SELECT id,'declined',now()+interval '90 days' FROM smartlinks RETURNING id",
    );
    assert.equal(declineBeforeUpgrade.rowCount, 1);
    await applyMigrations(previous);
    await applyMigrations(previous);
    const upgradedLink = await previous.query(
      "SELECT source,canonical_slug,internal_number,status FROM smartlinks WHERE slug='0123456789abcdef'",
    );
    assert.deepEqual(upgradedLink.rows, [
      {
        source: "admin_created",
        canonical_slug: "0123456789abcdef",
        internal_number: null,
        status: "active",
      },
    ]);
    const retained = await previous.query(
      "SELECT retention_days,revision,consent_notice,trust_score,fingerprint_hash,fingerprint_version,trust_score_version,trust_evidence_categories,fingerprint_v2_hash,fingerprint_v2_version,fingerprint_v2_signals,fingerprint_v2_duplicate_candidate,fingerprint_v2_match_count,fingerprint_v2_signal_count,c.expires_at AS expires_at,fallback_url=destination_url same_url FROM smartlink_clicks c JOIN smartlinks s ON c.smartlink_id=s.id CROSS JOIN smartlink_settings WHERE consent_status='accepted'",
    );
    assert.deepEqual(retained.rows, [
      {
        retention_days: 30,
        revision: 4,
        consent_notice: "Original notice",
        trust_score: 72,
        fingerprint_hash: "a".repeat(64),
        fingerprint_version: "v1",
        trust_score_version: "trust-v1-legacy",
        trust_evidence_categories: ["legacy_unclassified"],
        fingerprint_v2_hash: null,
        fingerprint_v2_version: null,
        fingerprint_v2_signals: {},
        fingerprint_v2_duplicate_candidate: false,
        fingerprint_v2_match_count: 0,
        fingerprint_v2_signal_count: 0,
        expires_at: legacyExpiry,
        same_url: true,
      },
    ]);
    const decline = declineBeforeUpgrade;
    await assert.rejects(
      previous.query(
        "UPDATE smartlink_clicks SET advanced_signals='{\"webgl\":{\"available\":true}}'::jsonb,vercel_metadata='{\"ipCountry\":\"US\"}'::jsonb,fingerprint_v2_hash=repeat('b',64),fingerprint_v2_version='v2',fingerprint_v2_signals='{\"osFamily\":\"android\"}'::jsonb,fingerprint_v2_duplicate_candidate=true,fingerprint_v2_match_count=1,fingerprint_v2_signal_count=1,trust_score_version='trust-v2.0',trust_evidence_categories='[\"device_consistency\"]'::jsonb WHERE id=$1",
        [decline.rows[0].id],
      ),
    );
    const declined = await previous.query(
      "SELECT advanced_signals,vercel_metadata,fingerprint_v2_hash,fingerprint_v2_version,fingerprint_v2_signals,fingerprint_v2_duplicate_candidate,fingerprint_v2_match_count,fingerprint_v2_signal_count,trust_score_version,trust_evidence_categories FROM smartlink_clicks WHERE id=$1",
      [decline.rows[0].id],
    );
    assert.deepEqual(declined.rows[0], {
      advanced_signals: {},
      vercel_metadata: {},
      fingerprint_v2_hash: null,
      fingerprint_v2_version: null,
      fingerprint_v2_signals: {},
      fingerprint_v2_duplicate_candidate: false,
      fingerprint_v2_match_count: 0,
      fingerprint_v2_signal_count: 0,
      trust_score_version: null,
      trust_evidence_categories: [],
    });
    const legacySecurity = await previous.query(
      "SELECT request_count,trust_score_version,trust_evidence_categories,expires_at FROM smartlink_security_counts WHERE reason='invalid_payload'",
    );
    assert.equal(legacySecurity.rows[0].request_count, "2");
    assert.equal(legacySecurity.rows[0].trust_score_version, "trust-v1-legacy");
    assert.deepEqual(legacySecurity.rows[0].trust_evidence_categories, [
      "legacy_unclassified",
    ]);
    assert.equal(
      legacySecurity.rows[0].expires_at.getTime(),
      legacySecurityExpiry.getTime(),
    );
    process.stdout.write(
      "Existing 2.1 schema upgrade, retained records and decline zero-intelligence constraint verified.\n",
    );
  } finally {
    await previous.end();
    await admin.query(`DROP DATABASE ${prior} WITH (FORCE)`);
  }
  await admin.query(`CREATE DATABASE ${name}`);
  created = true;
  local.pathname = `/${name}`;
  db = new pg.Client({ connectionString: local.href });
  await db.connect();
  // Upgrade a populated copy of the original schema and prove that the ledger is honored.
  for (const file of ["0001_stage2_visitor_collection", "0002_stage4_admin"])
    await db.query(await readFile(`db/migrations/${file}.sql`, "utf8"));
  await db.query(
    "INSERT INTO visitor_sessions(session_token_hash,consent_version,consented_at,expires_at) VALUES(repeat('a',64),'old',now(),now()+interval '1 day')",
  );
  await db.query(
    "INSERT INTO admin_sessions(token_hash,actor_email,expires_at) VALUES(repeat('a',64),'upgrade@example.test',now()+interval '1 day')",
  );
  await applyMigrations(db);
  await applyMigrations(db);
  assert.equal(
    (await db.query("SELECT count(*) FROM ua_retired.visitor_sessions")).rows[0].count,
    "1",
  );
  assert.equal(
    (await db.query("SELECT count(*) FROM admin_sessions")).rows[0].count,
    "1",
  );
  assert.equal(
    (await db.query("SELECT to_regclass('public.visitor_sessions') AS old")).rows[0]
      .old,
    null,
  );
  await db.query("UPDATE ua_retired.visitor_sessions SET expires_at=now()");
  await db.query("SELECT public.purge_retired_checker_data()");
  await db.query("SELECT public.purge_retired_checker_data()");
  assert.equal(
    (await db.query("SELECT to_regnamespace('ua_retired') AS archive")).rows[0].archive,
    null,
  );
  process.stdout.write(
    "Populated upgrade, original admin session, ledger rerun and legacy expiry verified.\n",
  );
  pool = new pg.Pool({ connectionString: local.href });
  const testPassword = randomBytes(24).toString("hex");
  const url = `postgresql://fixture:${testPassword}@ep-fixture.smartlink.invalid/${name}`;
  // A test-only Neon-compatible HTTP transport. PostgreSQL executes all SQL, locks and constraints.
  server = createServer(async (req, res) => {
    const key = req.headers["neon-connection-string"];
    let permitted = false;
    try {
      const u = new URL(String(key));
      permitted =
        u.hostname === "ep-fixture.smartlink.invalid" &&
        u.password === testPassword &&
        u.pathname === `/${name}`;
    } catch {}
    if (!permitted || req.method !== "POST" || req.url !== "/sql") {
      let connectionHost = null;
      let connectionPath = null;
      try {
        const connection = new URL(String(key));
        connectionHost = connection.hostname;
        connectionPath = connection.pathname;
      } catch {}
      process.stderr.write(
        "[smartlink-test-postgres-transport-rejected] " +
          JSON.stringify({
            method: req.method,
            path: req.url,
            connectionHost,
            connectionPath,
            expectedHost: "ep-fixture.smartlink.invalid",
            expectedPath: `/${name}`,
          }) +
          "\n",
      );
      res.writeHead(403).end();
      return;
    }
    const client = await pool.connect();
    let payload;
    let activeQuery = null;
    let activeQueryIndex = -1;
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      payload = JSON.parse(Buffer.concat(chunks).toString());
      const batch = Array.isArray(payload.queries);
      if (batch) {
        const isolation =
          {
            RepeatableRead: "REPEATABLE READ",
            Serializable: "SERIALIZABLE",
            ReadCommitted: "READ COMMITTED",
          }[req.headers["neon-batch-isolation-level"]] ?? "READ COMMITTED";
        await client.query(
          `BEGIN ISOLATION LEVEL ${isolation} ${req.headers["neon-batch-read-only"] === "true" ? "READ ONLY" : "READ WRITE"}`,
        );
      }
      const results = [];
      const queries = batch ? payload.queries : [payload];
      for (let index = 0; index < queries.length; index++) {
        const query = queries[index];
        activeQuery = query;
        activeQueryIndex = index;
        const result = await client.query({
          text: query.query,
          values: query.params,
          rowMode: "array",
          types: { getTypeParser: () => (s) => s },
        });
        results.push({
          fields: result.fields,
          rows: result.rows,
          rowCount: result.rowCount,
          command: result.command,
        });
      }
      if (batch) await client.query("COMMIT");
      res
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify(batch ? { results } : results[0]));
    } catch (error) {
      await client.query("ROLLBACK");
      const dbError = error && typeof error === "object" ? error : {};
      process.stderr.write(
        "[smartlink-test-postgres-error] " +
          JSON.stringify({
            code: dbError.code ?? null,
            sqlstate:
              typeof dbError.code === "string" && /^[0-9A-Z]{5}$/.test(dbError.code)
                ? dbError.code
                : null,
            severity: dbError.severity ?? null,
            message: dbError.message ?? "Unknown PostgreSQL error",
            detail: dbError.detail ?? null,
            hint: dbError.hint ?? null,
            constraint: dbError.constraint ?? null,
            schema: dbError.schema ?? null,
            table: dbError.table ?? null,
            column: dbError.column ?? null,
            where: dbError.where ?? null,
            position: dbError.position ?? null,
            routine: dbError.routine ?? null,
            queryIndex: activeQueryIndex,
            query:
              typeof activeQuery?.query === "string"
                ? activeQuery.query.slice(0, 1800)
                : null,
          }) +
          "\n",
      );
      res
        .writeHead(400, { "Content-Type": "application/json" })
        .end(JSON.stringify({ message: error.message, code: error.code }));
    } finally {
      client.release();
    }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const preload = resolve("tests/support/loopback-fetch.cjs");
  const loginRateLimitRun = randomUUID();
  const publicShortenerRateLimitRun = randomUUID();
  const childEnvironment = {
    ...process.env,
    SMARTLINK_TEST_DATABASE_URL: url,
    SMARTLINK_TEST_MODE: "1",
    SMARTLINK_TEST_LOGIN_RATE_LIMIT_RUN: loginRateLimitRun,
    SMARTLINK_TEST_PUBLIC_SHORTENER_RATE_LIMIT_RUN: publicShortenerRateLimitRun,
    SMARTLINK_TEST_HTTP_ENDPOINT: `http://127.0.0.1:${server.address().port}/sql`,
    NODE_OPTIONS:
      `${process.env.NODE_OPTIONS ?? ""} --require ${JSON.stringify(preload)}`.trim(),
  };
  for (const key of [
    "ADMIN_PASSWORD",
    "ADMIN_SESSION_SECRET",
    "SESSION_SECRET",
    "RATE_LIMIT_SECRET",
    "CRON_SECRET",
  ]) {
    childEnvironment[`SMARTLINK_TEST_${key}`] ??= randomBytes(32).toString("hex");
  }
  const child = spawn(
    process.execPath,
    ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)],
    {
      stdio: "inherit",
      env: childEnvironment,
    },
  );
  const status = await new Promise((done, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => done(code ?? 1));
  });
  process.exitCode = status;
} finally {
  if (server) await new Promise((done) => server.close(done));
  if (pool) await pool.end();
  if (db) await db.end();
  if (created) await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
  await admin.end();
}
