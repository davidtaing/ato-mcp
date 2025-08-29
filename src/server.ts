#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import Decimal from "decimal.js";

// Tax calculation types and interfaces
interface TaxBracket {
  min: number;
  max: number | null;
  rate: number;
  baseAmount: number;
}

interface TaxCalculationResult {
  taxableIncome: Decimal;
  incomeTax: Decimal;
  medicareLevy: Decimal;
  totalTax: Decimal;
  netIncome: Decimal;
}

// Australian tax brackets for 2024-25 (to be updated with user-provided rates)
const DEFAULT_TAX_BRACKETS: TaxBracket[] = [
  { min: 0, max: 18200, rate: 0, baseAmount: 0 },
  { min: 18201, max: 45000, rate: 0.19, baseAmount: 0 },
  { min: 45001, max: 120000, rate: 0.325, baseAmount: 0 },
  { min: 120001, max: 180000, rate: 0.37, baseAmount: 0 },
  { min: 180001, max: null, rate: 0.45, baseAmount: 0 },
];

// Medicare levy constants
const MEDICARE_LEVY_RATE = new Decimal(0.02);
const MEDICARE_LEVY_THRESHOLD_SINGLE = new Decimal(27222);
const MEDICARE_LEVY_REDUCTION_THRESHOLD_SINGLE = new Decimal(34027);

// Helper function to format Decimal as Australian currency
function formatAUD(value: Decimal): string {
  return value.toNumber().toLocaleString('en-AU', { 
    minimumFractionDigits: 2, 
    maximumFractionDigits: 2 
  });
}

// Helper function to format Decimal as whole number
function formatNumber(value: Decimal): string {
  return value.toNumber().toLocaleString('en-AU');
}

class ATOTaxCalculator {
  private taxBrackets: TaxBracket[];

  constructor(taxBrackets: TaxBracket[] = DEFAULT_TAX_BRACKETS) {
    this.taxBrackets = taxBrackets;
  }

  calculateIncomeTax(taxableIncome: number): Decimal {
    const income = new Decimal(taxableIncome);
    if (income.lte(0)) return new Decimal(0);

    let tax = new Decimal(0);

    for (const bracket of this.taxBrackets) {
      const minAmount = new Decimal(bracket.min);
      const maxAmount = bracket.max ? new Decimal(bracket.max) : null;
      const rate = new Decimal(bracket.rate);

      if (income.gt(minAmount)) {
        const taxableAtBracket = maxAmount === null ? 
          income.minus(minAmount) : 
          Decimal.min(income, maxAmount).minus(minAmount);
        
        if (taxableAtBracket.gt(0)) {
          tax = tax.plus(taxableAtBracket.times(rate));
        }
        
        // If we've reached the bracket containing this income, we're done
        if (maxAmount === null || income.lte(maxAmount)) {
          break;
        }
      }
    }

    return tax;
  }

  calculateMedicareLevy(taxableIncome: number): Decimal {
    const income = new Decimal(taxableIncome);
    
    if (income.lte(MEDICARE_LEVY_THRESHOLD_SINGLE)) {
      return new Decimal(0);
    }

    if (income.lte(MEDICARE_LEVY_REDUCTION_THRESHOLD_SINGLE)) {
      // Reduced Medicare levy calculation
      const reductionAmount = MEDICARE_LEVY_REDUCTION_THRESHOLD_SINGLE.minus(income).times(0.1);
      const fullLevy = income.times(MEDICARE_LEVY_RATE);
      return Decimal.max(0, fullLevy.minus(reductionAmount));
    }

    return income.times(MEDICARE_LEVY_RATE);
  }

  calculateFullTax(taxableIncome: number): TaxCalculationResult {
    const income = new Decimal(taxableIncome);
    const incomeTax = this.calculateIncomeTax(taxableIncome);
    const medicareLevy = this.calculateMedicareLevy(taxableIncome);
    const totalTax = incomeTax.plus(medicareLevy);
    const netIncome = income.minus(totalTax);

    return {
      taxableIncome: income,
      incomeTax,
      medicareLevy,
      totalTax,
      netIncome,
    };
  }
}

// Initialize the MCP server
const server = new Server(
  {
    name: "ato-tax-calculator",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Create tax calculator instance
const taxCalculator = new ATOTaxCalculator();

// Input validation schemas
const TaxableIncomeSchema = z.object({
  taxableIncome: z.number().min(0, "Taxable income must be non-negative"),
  isResident: z.boolean().default(true).optional(),
});

const TaxRefundSchema = z.object({
  taxableIncome: z.number().min(0, "Taxable income must be non-negative"),
  taxWithheld: z.number().min(0, "Tax withheld must be non-negative"),
  isResident: z.boolean().default(true).optional(),
});

// Register tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "calculate_income_tax",
        description: "Calculate Australian income tax based on taxable income for 2024-25 tax year",
        inputSchema: {
          type: "object",
          properties: {
            taxableIncome: {
              type: "number",
              description: "Taxable income in AUD",
              minimum: 0,
            },
            isResident: {
              type: "boolean",
              description: "Whether the taxpayer is an Australian resident for tax purposes",
              default: true,
            },
          },
          required: ["taxableIncome"],
        },
      },
      {
        name: "calculate_medicare_levy",
        description: "Calculate Medicare levy based on taxable income",
        inputSchema: {
          type: "object",
          properties: {
            taxableIncome: {
              type: "number",
              description: "Taxable income in AUD",
              minimum: 0,
            },
          },
          required: ["taxableIncome"],
        },
      },
      {
        name: "calculate_total_tax",
        description: "Calculate total tax liability including income tax and Medicare levy",
        inputSchema: {
          type: "object",
          properties: {
            taxableIncome: {
              type: "number",
              description: "Taxable income in AUD",
              minimum: 0,
            },
            isResident: {
              type: "boolean",
              description: "Whether the taxpayer is an Australian resident for tax purposes",
              default: true,
            },
          },
          required: ["taxableIncome"],
        },
      },
      {
        name: "estimate_tax_refund",
        description: "Estimate tax refund or amount owing based on income and tax withheld",
        inputSchema: {
          type: "object",
          properties: {
            taxableIncome: {
              type: "number",
              description: "Taxable income in AUD",
              minimum: 0,
            },
            taxWithheld: {
              type: "number",
              description: "Total tax withheld during the year in AUD",
              minimum: 0,
            },
            isResident: {
              type: "boolean",
              description: "Whether the taxpayer is an Australian resident for tax purposes",
              default: true,
            },
          },
          required: ["taxableIncome", "taxWithheld"],
        },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "calculate_income_tax": {
        const { taxableIncome } = TaxableIncomeSchema.parse(args);
        const incomeTax = taxCalculator.calculateIncomeTax(taxableIncome);
        
        return {
          content: [
            {
              type: "text",
              text: `Income Tax Calculation (2024-25):
Taxable Income: $${taxableIncome.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
Income Tax: $${formatAUD(incomeTax)}

This calculation is based on Australian resident tax rates for the 2024-25 financial year.`,
            },
          ],
        };
      }

      case "calculate_medicare_levy": {
        const { taxableIncome } = TaxableIncomeSchema.parse(args);
        const medicareLevy = taxCalculator.calculateMedicareLevy(taxableIncome);
        
        return {
          content: [
            {
              type: "text",
              text: `Medicare Levy Calculation:
Taxable Income: $${taxableIncome.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
Medicare Levy: $${formatAUD(medicareLevy)}

Medicare Levy Rate: ${MEDICARE_LEVY_RATE.times(100).toNumber()}%
Threshold (Singles): $${formatNumber(MEDICARE_LEVY_THRESHOLD_SINGLE)}`,
            },
          ],
        };
      }

      case "calculate_total_tax": {
        const { taxableIncome } = TaxableIncomeSchema.parse(args);
        const result = taxCalculator.calculateFullTax(taxableIncome);
        
        return {
          content: [
            {
              type: "text",
              text: `Complete Tax Calculation (2024-25):
Taxable Income: $${formatAUD(result.taxableIncome)}
Income Tax: $${formatAUD(result.incomeTax)}
Medicare Levy: $${formatAUD(result.medicareLevy)}
Total Tax: $${formatAUD(result.totalTax)}
Net Income: $${formatAUD(result.netIncome)}

Effective Tax Rate: ${result.totalTax.dividedBy(result.taxableIncome).times(100).toFixed(2)}%`,
            },
          ],
        };
      }

      case "estimate_tax_refund": {
        const { taxableIncome, taxWithheld } = TaxRefundSchema.parse(args);
        const result = taxCalculator.calculateFullTax(taxableIncome);
        const withheldDecimal = new Decimal(taxWithheld);
        const refundAmount = withheldDecimal.minus(result.totalTax);
        
        return {
          content: [
            {
              type: "text",
              text: `Tax Refund/Debt Estimate:
Taxable Income: $${formatAUD(result.taxableIncome)}
Total Tax Liability: $${formatAUD(result.totalTax)}
Tax Withheld: $${formatAUD(withheldDecimal)}

${refundAmount.gte(0) 
  ? `Expected Refund: $${formatAUD(refundAmount)}`
  : `Amount Owing: $${formatAUD(refundAmount.abs())}`
}

Note: This is an estimate only. Actual refund may differ based on other factors such as deductions, offsets, and other income sources.`,
            },
          ],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new Error(`Invalid input: ${error.errors.map(e => e.message).join(", ")}`);
    }
    throw error;
  }
});

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Server error:", error);
  process.exit(1);
});