import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import sharp from "sharp";
import ts from "typescript";

const require = createRequire(import.meta.url);
const admin = { state: "active", staff: { id: "admin", last_login_at: "2026-12-06" }, isAdmin: true, needsMfa: false };
const bucket = "https://storage.example.invalid/brand-assets/";

function artworkFixture() {
  let identity = admin;
  let setting = null;
  let failWrite = false;
  let loseWriteResponse = false;
  let failRead = false;
  const objects = new Map();
  const revalidated = [];
  const storage = {
    from(name) {
      assert.equal(name, "brand-assets");
      return {
        async upload(path, image, options) {
          assert.match(path, /^erp\/sign-in\/chandelier-[\da-f-]+\.webp$/);
          assert.deepEqual(options, { contentType: "image/webp", upsert: false });
          assert.ok(!objects.has(path));
          objects.set(path, image);
          return { error: null };
        },
        async remove(paths) {
          for (const path of paths) objects.delete(path);
          return { error: null };
        },
        getPublicUrl(path) {
          return { data: { publicUrl: bucket + path } };
        },
      };
    },
  };
  function db() {
    return {
      storage,
      from(table) {
        assert.equal(table, "system_setting");
        let operation = "read";
        let values;
        let version;
        return {
          select() { return this; },
          eq(field, value) {
            if (field === "setting_key") assert.equal(value, "erp_sign_in_appearance");
            if (field === "updated_at") version = value;
            return this;
          },
          insert(input) { operation = "insert"; values = input; return this; },
          update(input) { operation = "update"; values = input; return this; },
          async maybeSingle() {
            if (operation === "read") return failRead ? { error: true } : { data: setting, error: null };
            if (failWrite) return { data: null, error: { code: "fixture_failure" } };
            if (operation === "insert" && setting) return { data: null, error: { code: "23505" } };
            if (operation === "update" && version !== setting?.updated_at) return { data: null, error: null };
            setting = values;
            return loseWriteResponse ? { data: null, error: { code: "fixture_failure" } } : { data: setting, error: null };
          },
        };
      },
    };
  }

  const mocks = {
    "server-only": {},
    "next/cache": { revalidatePath: (path) => revalidated.push(path) },
    "@/lib/staff-access": { loadStaffIdentity: async () => identity },
    "@/lib/supabase/admin": { createSupabaseAdminClient: db },
  };
  function load(path) {
    const exports = {};
    const { outputText } = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
      fileName: path,
      compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    });
    new Function("require", "exports", outputText)((name) => mocks[name] ?? require(name), exports);
    return exports;
  }
  const appearance = load("src/lib/sign-in-appearance.ts");
  mocks["@/lib/sign-in-appearance"] = appearance;
  const { saveSignInAppearance } = load("src/components/admin/sign-in-appearance-actions.ts");
  return {
    objects, revalidated, save: saveSignInAppearance, read: appearance.getSignInAppearance,
    as(user) { identity = user; },
    failWrite() { failWrite = true; },
    loseWriteResponse() { loseWriteResponse = true; },
    failRead() { failRead = true; },
  };
}

function draft(operation, revision, file) {
  const form = new FormData();
  form.set("operation", operation);
  form.set("revision", revision ?? "");
  if (file) form.set("chandelier_artwork", file);
  return form;
}

async function artworkImage(format = "png", transparent = true) {
  const pixels = new Uint8Array([30, 60, 80, 255, 30, 60, 80, transparent ? 0 : 255]);
  const image = await sharp(pixels, { raw: { width: 2, height: 1, channels: 4 } }).toFormat(format).toBuffer();
  return new File([image], "chandelier." + format, { type: "image/" + format });
}

test("verified admins can upload, replace and remove artwork that public sign-in can read", async () => {
  const fixture = artworkFixture();
  assert.equal((await fixture.read()).artworkUrl, null);
  const first = await fixture.save(draft("upload", null, await artworkImage()));
  assert.equal(first.notice, "Sign-in artwork saved.");
  assert.equal(fixture.objects.size, 1);
  const published = fixture.objects.get(first.artworkUrl.slice(bucket.length));
  assert.equal((await sharp(published).metadata()).format, "webp");
  assert.equal((await sharp(published).stats()).isOpaque, false);
  fixture.as({ state: "signed-out" });
  assert.equal((await fixture.read()).artworkUrl, first.artworkUrl);
  assert.match((await fixture.save(draft("remove", first.revision))).error, /System Admin/);
  fixture.as({ ...admin, isAdmin: false });
  assert.match((await fixture.save(draft("remove", first.revision))).error, /System Admin/);
  fixture.as({ ...admin, needsMfa: true });
  assert.match((await fixture.save(draft("remove", first.revision))).error, /verified|MFA/);
  fixture.as(admin);
  const second = await fixture.save(draft("upload", first.revision, await artworkImage("webp")));
  assert.notEqual(second.artworkUrl, first.artworkUrl);
  assert.equal(fixture.objects.size, 1);
  assert.equal(fixture.objects.has(first.artworkUrl.slice(bucket.length)), false);
  assert.match((await fixture.save(draft("remove", first.revision))).error, /Another change/);
  assert.equal((await fixture.read()).artworkUrl, second.artworkUrl);
  const removed = await fixture.save(draft("remove", second.revision));
  assert.equal(removed.notice, "Sign-in artwork removed.");
  assert.equal((await fixture.read()).artworkUrl, null);
  assert.equal(fixture.objects.size, 0);
  assert.deepEqual(fixture.revalidated, ["/", "/sign-in", "/", "/sign-in", "/", "/sign-in"]);
});

test("invalid artwork and failed saves preserve the current artwork", async () => {
  const fixture = artworkFixture();
  const first = await fixture.save(draft("upload", null, await artworkImage()));
  const invalidChoices = [
    await artworkImage("png", false),
    new File(["not an image"], "broken.png", { type: "image/png" }),
    new File(["<svg/>"], "incorrect.svg", { type: "image/svg+xml" }),
    new File([new Uint8Array(10 * 1024 * 1024 + 1)], "large.png", { type: "image/png" }),
  ];
  for (const file of invalidChoices) assert.ok((await fixture.save(draft("upload", first.revision, file))).error);
  fixture.failWrite();
  assert.ok((await fixture.save(draft("upload", first.revision, await artworkImage()))).error);
  assert.equal((await fixture.read()).artworkUrl, first.artworkUrl);
  assert.equal(fixture.objects.size, 1);
  fixture.failRead();
  assert.equal((await fixture.read()).artworkUrl, null);
});

test("a confirmed save with a lost database response keeps the new artwork available", async () => {
  const fixture = artworkFixture();
  const first = await fixture.save(draft("upload", null, await artworkImage()));
  fixture.loseWriteResponse();
  const second = await fixture.save(draft("upload", first.revision, await artworkImage()));
  assert.equal(second.notice, "Sign-in artwork saved.");
  assert.equal((await fixture.read()).artworkUrl, second.artworkUrl);
  assert.equal(fixture.objects.size, 1);
});
