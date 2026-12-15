
import {
  EmailDeliveryError,
  validateEmailRecipient,
} from "../modules/notifications/email.service.js";

const scenarios = [
  {
    name: "Accepted recipient",
    info: {
      accepted: ["customer@example.test"],
      rejected: [],
      rejectedErrors: [],
    },
    expected: "SUCCESS",
  },
  {
    name: "Permanent recipient rejection",
    info: {
      accepted: [],
      rejected: ["customer@example.test"],
      rejectedErrors: [
        Object.assign(new Error("Mailbox unavailable"), {
          responseCode: 550,
        }),
      ],
    },
    expected: "REJECTED",
  },
  {
    name: "Temporary recipient rejection",
    info: {
      accepted: [],
      rejected: ["customer@example.test"],
      rejectedErrors: [
        Object.assign(new Error("Mailbox temporarily unavailable"), {
          responseCode: 450,
        }),
      ],
    },
    expected: "RETRYABLE",
  },
  {
    name: "Rejection without response details",
    info: {
      accepted: [],
      rejected: ["customer@example.test"],
      rejectedErrors: [],
    },
    expected: "UNCERTAIN",
  },
  {
    name: "No recipient confirmation",
    info: {
      accepted: [],
      rejected: [],
      rejectedErrors: [],
    },
    expected: "UNCERTAIN",
  },
];

for (const scenario of scenarios) {
  let actual = "SUCCESS";

  try {
    validateEmailRecipient(
      scenario.info,
      "customer@example.test"
    );
  } catch (error) {
    if (error instanceof EmailDeliveryError) {
      actual = error.outcome;
    } else {
      throw error;
    }
  }

  console.log({
    scenario: scenario.name,
    expected: scenario.expected,
    actual,
  });

  if (actual !== scenario.expected) {
    throw new Error(
      `${scenario.name}: expected ${scenario.expected}, received ${actual}`
    );
  }
}

console.log(
  "SUCCESS: All Nodemailer recipient-response scenarios passed."
);

