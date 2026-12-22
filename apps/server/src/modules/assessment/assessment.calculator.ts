
/**
 * BLUMS - Financial Assessment Calculator
 * Part B: Decision & Analytics
 */

import type {
  FinancialAssessmentInput,
  FinancialAssessmentResult,
  FinancialAssessmentMetrics,
  FinancialAssessmentFlag,
} from "@blums/shared";

const INCOME_VARIANCE_THRESHOLD = 15;

const round = (value: number): number =>
  Math.round(value * 100) / 100;

const sum = (values: readonly number[]): number =>
  values.reduce((total, value) => total + value, 0);

const percentage = (
  numerator: number,
  denominator: number,
): number => {
  if (denominator <= 0) {
    throw new RangeError("Income must be greater than zero");
  }

  return round((numerator / denominator) * 100);
};

export const calculateFinancialAssessment = (
  input: FinancialAssessmentInput,
): FinancialAssessmentResult => {
  const {
    applicationId,
    income,
    expenses,
    assets,
    liabilities,
    proposedEMI,
  } = input;

  const flags: FinancialAssessmentFlag[] = [];

  // Income and expenses
  const totalMonthlyIncome = round(
    income.netMonthlyIncome + income.otherMonthlyIncome,
  );

  const totalMonthlyExpenses = round(
    sum(Object.values(expenses)),
  );

  // Existing loan obligations
  const totalExistingEMI = round(
    sum(liabilities.existingLoans.map(({ monthlyEMI }) => monthlyEMI)),
  );

  const totalMonthlyDebtPayments = round(
    totalExistingEMI +
      liabilities.creditCardMonthlyPayment +
      liabilities.otherMonthlyDebtPayments,
  );

  const totalMonthlyObligations = round(
    totalMonthlyDebtPayments + proposedEMI,
  );

  // Financial ratios
  const disposableIncome = round(
    totalMonthlyIncome -
      totalMonthlyExpenses -
      totalMonthlyDebtPayments,
  );

  const foir = percentage(
    totalMonthlyObligations,
    totalMonthlyIncome,
  );

  const dti = percentage(
    totalMonthlyDebtPayments,
    income.grossMonthlyIncome,
  );

  const savingsRatio = percentage(
    totalMonthlyIncome - totalMonthlyExpenses,
    totalMonthlyIncome,
  );

  // Assets and liabilities
  const totalAssets = round(sum(Object.values(assets)));

  const totalLiabilities = round(
    sum(
      liabilities.existingLoans.map(
        ({ outstandingAmount }) => outstandingAmount,
      ),
    ) +
      liabilities.creditCardOutstanding +
      liabilities.otherLiabilities,
  );

  const netWorth = round(totalAssets - totalLiabilities);

  // Financial review flags
  if (disposableIncome < 0) {
    flags.push({
      code: "NEGATIVE_DISPOSABLE_INCOME",
      message: "Monthly expenses and debts exceed income.",
      severity: "CRITICAL",
    });
  }

  if (disposableIncome < proposedEMI) {
    flags.push({
      code: "INSUFFICIENT_EMI_CAPACITY",
      message: "Disposable income cannot cover the proposed EMI.",
      severity: "CRITICAL",
    });
  }

  if (netWorth < 0) {
    flags.push({
      code: "NEGATIVE_NET_WORTH",
      message: "Total liabilities exceed total assets.",
      severity: "WARNING",
    });
  }

  const declaredIncome = income.declaredMonthlyIncome;

  if (declaredIncome !== undefined && declaredIncome > 0) {
    const variance =
      (Math.abs(declaredIncome - income.netMonthlyIncome) /
        declaredIncome) *
      100;

    if (variance > INCOME_VARIANCE_THRESHOLD) {
      flags.push({
        code: "INCOME_VARIANCE",
        message: `Declared and verified net income differ by ${round(variance)}%.`,
        severity: "WARNING",
      });
    }
  }

  // Assessment metrics
  const metrics: FinancialAssessmentMetrics = {
    totalMonthlyIncome,
    totalMonthlyExpenses,
    totalExistingEMI,
    totalMonthlyDebtPayments,
    totalMonthlyObligations,
    disposableIncome,
    foir,
    dti,
    savingsRatio,
    totalAssets,
    totalLiabilities,
    netWorth,
  };

  return {
    applicationId,
    metrics,
    status: flags.length ? "REQUIRES_REVIEW" : "COMPLETED",
    flags,
  };
};
