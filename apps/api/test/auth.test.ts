import test from "node:test";
import assert from "node:assert/strict";
import { SqliteRepository } from "../src/store/sqlite.ts";
import { AuthService } from "../src/auth/principal.ts";
test("signup makes real empty account and hashed credentials; session persists and revoked token denied", async () => {
  const repo = new SqliteRepository(":memory:");
  const auth = new AuthService(repo, {
    mode: "local",
  });
  const session = await auth.signup({
    email: "a@example.test",
    password: "long-enough-secret",
    displayName: "Alice",
  });
  assert.equal(
    (await auth.verifyBearer(session.token)).userId,
    session.user.id,
  );
  assert.ok(
    !JSON.stringify(await repo.list("social")).includes("long-enough-secret"),
  );
  const auth2 = new AuthService(repo, {
    mode: "local",
  });
  assert.equal(
    (await auth2.verifyBearer(session.token)).userId,
    session.user.id,
  );
  await assert.rejects(
    auth.login({ email: "a@example.test", password: "wrong" }),
  );
  await auth.logout(session.token);
  await assert.rejects(auth.verifyBearer(session.token));
  repo.close();
});
test("OIDC rejects unsigned and misconfigured tokens without accepting local passwords", async () => {
  const auth = new AuthService(new SqliteRepository(":memory:"), {
    mode: "oidc",
  });
  await assert.rejects(
    auth.signup({
      email: "a@example.test",
      password: "long-enough-secret",
      displayName: "Alice",
    }),
  );
  await assert.rejects(
    auth.verifyBearer("eyJhbGciOiJub25lIn0.eyJzdWIiOiJhIn0."),
  );
});
test("OIDC verifies RS256 issuer audience expiry and automatic subject binding using a local JWKS", async () => {
  const { generateKeyPair, exportJWK, SignJWT } = await import("jose");
  const { createServer } = await import("node:http");
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  jwk.kid = "test-key";
  const server = createServer((_req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ keys: [jwk] }));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  const issuer = "https://identity.example.test/tenant/v2.0";
  const repo = new SqliteRepository(":memory:");
  const auth = new AuthService(repo, {
    mode: "oidc",
    issuer,
    audience: "ludex-test-api",
    jwksUrl: `http://127.0.0.1:${port}/jwks`,
  });
  const token = async (
    iss = issuer,
    aud = "ludex-test-api",
    exp = "5m",
    sub = "new-subject",
  ) =>
    new SignJWT({ name: "Alice", roles: ["moderator"] })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer(iss)
      .setAudience(aud)
      .setSubject(sub)
      .setIssuedAt()
      .setExpirationTime(exp)
      .sign(privateKey);
  const first = await auth.verifyBearer(await token());
  assert.deepEqual(first.roles, ["user"]);
  assert.equal((await auth.me(first)).displayName, "Alice");
  assert.equal((await auth.verifyBearer(await token())).userId, first.userId);
  await assert.rejects(auth.verifyBearer(await token("https://wrong.test")));
  await assert.rejects(
    auth.verifyBearer(await token(issuer, "wrong-audience")),
  );
  await assert.rejects(
    auth.verifyBearer(await token(issuer, "ludex-test-api", "-1s")),
  );
  const second = await auth.verifyBearer(await token(issuer, "ludex-test-api", "5m", "other"));
  assert.notEqual(second.userId, first.userId);
  assert.equal((await repo.list("social", "account:")).length, 2);
  await new Promise<void>((r) => server.close(() => r()));
  repo.close();
});
