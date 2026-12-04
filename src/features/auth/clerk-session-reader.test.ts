import { expect, test } from "bun:test";
import { createSign, generateKeyPairSync } from "node:crypto";
import { readClerkSession } from "@/features/auth/clerk-session-reader";

const SESSION_TOKEN_CATEGORY = "cl_B7d4PD111AAA";
const FRONTEND_API = "clerk.traviz.test";
const publishableKey = `pk_live_${Buffer.from(`${FRONTEND_API}$`).toString("base64")}`;
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwtKey = publicKey.export({ type: "spki", format: "pem" }).toString();

type TokenPart = Readonly<Record<string, string | number>>;

function encode(value: TokenPart): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function sessionRequest(userId: string): Request {
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: "RS256", kid: "ins_traviz", cat: SESSION_TOKEN_CATEGORY });

  const payload = encode({
    sub: userId,
    sid: "sess_traviz",
    azp: "https://traviz.test",
    iss: `https://${FRONTEND_API}`,
    iat: now - 5,
    nbf: now - 10,
    exp: now + 60,
  });

  const signature = createSign("RSA-SHA256")
    .update(`${header}.${payload}`)
    .sign(privateKey)
    .toString("base64url");

  return new Request("https://traviz.test/", {
    headers: {
      accept: "text/html",
      "sec-fetch-dest": "document",
      cookie: `__session=${header}.${payload}.${signature}; __client_uat=${now - 5}`,
    },
  });
}

test("a JWT key verifies the session token alone, so a secret key Clerk would refuse never matters", async () => {
  const readSession = readClerkSession({ secretKey: "sk_live_traviz", publishableKey, jwtKey }, [
    "https://traviz.test",
  ]);

  const session = await readSession(sessionRequest("user_traviz"));

  expect(session.userId).toBe("user_traviz");
});

test("a JWT key refuses a session token that another key signed", async () => {
  const otherKey = generateKeyPairSync("rsa", { modulusLength: 2048 })
    .publicKey.export({ type: "spki", format: "pem" })
    .toString();

  const readSession = readClerkSession(
    { secretKey: "sk_live_traviz", publishableKey, jwtKey: otherKey },
    ["https://traviz.test"],
  );

  expect((await readSession(sessionRequest("user_traviz"))).userId).toBeNull();
});
