import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import {
  createPasswordSignIn,
  type FlowError,
  type PasswordAttempts,
  type SignInView,
} from "@/features/auth/password-sign-in";

type Reply = {
  readonly errorCode: string | null;
  readonly signInStatus: string;
  readonly signUpStatus: string;
};

type Step =
  | { readonly kind: "submit-credentials" }
  | { readonly kind: "forgot-password" }
  | { readonly kind: "submit-code" }
  | { readonly kind: "resend-code" }
  | { readonly kind: "submit-new-password" }
  | { readonly kind: "restart" }
  | { readonly kind: "reply"; readonly reply: Reply };

type HeldCall = {
  readonly name: string;
  readonly duringResend: boolean;
  readonly resolve: (outcome: { readonly error: FlowError | null }) => void;
};

const SENDERS = new Set([
  "signUp.sendEmailCode",
  "signIn.mfa.sendEmailCode",
  "signIn.reset.sendCode",
]);

const replyArbitrary: fc.Arbitrary<Reply> = fc.record({
  errorCode: fc.oneof(
    { weight: 4, arbitrary: fc.constant(null) },
    {
      weight: 2,
      arbitrary: fc.constantFrom(
        "form_identifier_not_found",
        "strategy_for_user_invalid",
        "form_code_incorrect",
        "too_many_requests",
      ),
    },
  ),
  signInStatus: fc.constantFrom(
    "complete",
    "needs_client_trust",
    "needs_second_factor",
    "needs_new_password",
    "needs_identifier",
  ),
  signUpStatus: fc.constantFrom("complete", "missing_requirements"),
});

const stepArbitrary: fc.Arbitrary<Step> = fc.oneof(
  { weight: 3, arbitrary: replyArbitrary.map((reply) => ({ kind: "reply" as const, reply })) },
  fc.constantFrom<Step>(
    { kind: "submit-credentials" },
    { kind: "forgot-password" },
    { kind: "submit-code" },
    { kind: "resend-code" },
    { kind: "submit-new-password" },
    { kind: "restart" },
  ),
  fc.constant<Step>({ kind: "resend-code" }),
);

const settle = async () => {
  for (let tick = 0; tick < 20; tick += 1) await Promise.resolve();
};

function createWorld() {
  const held: HeldCall[] = [];
  const claimsWithoutSend: SignInView[] = [];
  let signInStatus = "needs_identifier";
  let signUpStatus = "missing_requirements";
  let activeResends = 0;
  let resentSinceClaim = 0;
  let mostHeld = 0;
  let wasCodeResent = false;

  const call = (name: string) =>
    new Promise<{ readonly error: FlowError | null }>((resolve) => {
      held.push({ name, duringResend: activeResends > 0, resolve });
      mostHeld = Math.max(mostHeld, held.length);
    });

  const attempts: PasswordAttempts = {
    signIn: {
      get status() {
        return signInStatus;
      },
      password: () => call("signIn.password"),
      create: () => call("signIn.create"),
      mfa: {
        sendEmailCode: () => call("signIn.mfa.sendEmailCode"),
        verifyEmailCode: () => call("signIn.mfa.verifyEmailCode"),
      },
      resetPasswordEmailCode: {
        sendCode: () => call("signIn.reset.sendCode"),
        verifyCode: () => call("signIn.reset.verifyCode"),
        submitPassword: () => call("signIn.reset.submitPassword"),
      },
      finalize: () => call("signIn.finalize"),
    },
    signUp: {
      get status() {
        return signUpStatus;
      },
      missingFields: [],
      password: () => call("signUp.password"),
      verifications: {
        sendEmailCode: () => call("signUp.sendEmailCode"),
        verifyEmailCode: () => call("signUp.verifyEmailCode"),
      },
      finalize: () => call("signUp.finalize"),
    },
  };

  const flow = createPasswordSignIn({
    loadAttempts: () => Promise.resolve(attempts),
    goHome: () => {},
    show: (view) => {
      if (view.wasCodeResent && !wasCodeResent) {
        if (resentSinceClaim === 0) claimsWithoutSend.push(view);

        resentSinceClaim = 0;
      }

      wasCodeResent = view.wasCodeResent;
    },
  });

  const answer = (reply: Reply) => {
    const oldest = held.shift();

    if (oldest === undefined) return;

    signInStatus = reply.signInStatus;
    signUpStatus = reply.signUpStatus;

    if (reply.errorCode === null && oldest.duringResend && SENDERS.has(oldest.name)) {
      resentSinceClaim += 1;
    }

    oldest.resolve({
      error:
        reply.errorCode === null
          ? null
          : { message: reply.errorCode, errors: [{ code: reply.errorCode, message: "" }] },
    });
  };

  const start = (step: Step) => {
    switch (step.kind) {
      case "submit-credentials":
        return flow.submitCredentials("ada@example.com", "correct horse battery");
      case "forgot-password":
        return flow.forgotPassword("ada@example.com");
      case "submit-code":
        return flow.submitCode("123456");
      case "resend-code":
        activeResends += 1;

        return flow.resendCode().finally(() => {
          activeResends -= 1;
        });
      case "submit-new-password":
        return flow.submitNewPassword("another correct horse");
      case "restart":
        return flow.restart();
      case "reply":
        return answer(step.reply);
    }
  };

  const run = async (step: Step) => {
    void start(step);
    await settle();
  };

  return { run, claimsWithoutSend: () => claimsWithoutSend, mostHeld: () => mostHeld };
}

describe("a0482ad: the code step only says a new code went out when one did", () => {
  test("every 'we sent a new code' follows a resend that Clerk accepted", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(stepArbitrary, { maxLength: 60, size: "max" }), async (steps) => {
        const world = createWorld();

        for (const step of steps) await world.run(step);

        expect(world.claimsWithoutSend()).toEqual([]);
      }),
      { numRuns: 1000 },
    );
  });

  test("a busy form never starts a second Clerk call", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(stepArbitrary, { maxLength: 60, size: "max" }), async (steps) => {
        const world = createWorld();

        for (const step of steps) await world.run(step);

        expect(world.mostHeld()).toBeLessThanOrEqual(1);
      }),
      { numRuns: 1000 },
    );
  });
});
