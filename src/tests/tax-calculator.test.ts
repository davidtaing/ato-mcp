import { describe, it, expect, beforeEach } from 'vitest'
import Decimal from 'decimal.js'

// Import the tax calculator class from the main server file
// We need to extract it to make it testable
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

// Copy of the ATOTaxCalculator class for testing
class ATOTaxCalculator {
  private taxBrackets: TaxBracket[];

  constructor(taxBrackets: TaxBracket[] = [
    { min: 0, max: 18200, rate: 0, baseAmount: 0 },
    { min: 18201, max: 45000, rate: 0.19, baseAmount: 0 },
    { min: 45001, max: 120000, rate: 0.325, baseAmount: 0 },
    { min: 120001, max: 180000, rate: 0.37, baseAmount: 0 },
    { min: 180001, max: null, rate: 0.45, baseAmount: 0 },
  ]) {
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
    const MEDICARE_LEVY_RATE = new Decimal(0.02);
    const MEDICARE_LEVY_THRESHOLD_SINGLE = new Decimal(27222);
    const MEDICARE_LEVY_REDUCTION_THRESHOLD_SINGLE = new Decimal(34027);
    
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

describe('ATOTaxCalculator', () => {
  let calculator: ATOTaxCalculator;

  beforeEach(() => {
    calculator = new ATOTaxCalculator();
  });

  describe('calculateIncomeTax', () => {
    it('should return 0 for income at tax-free threshold', () => {
      const result = calculator.calculateIncomeTax(18200);
      expect(result.toNumber()).toBe(0);
    });

    it('should return 0 for negative income', () => {
      const result = calculator.calculateIncomeTax(-1000);
      expect(result.toNumber()).toBe(0);
    });

    it('should calculate correct tax for income in first taxable bracket', () => {
      const result = calculator.calculateIncomeTax(30000);
      // Income over 18,200 = 11,800
      // Tax = 11,800 * 0.19 = 2,242
      expect(result.toNumber()).toBeCloseTo(2242, 2);
    });

    it('should calculate correct tax for income in second bracket', () => {
      const result = calculator.calculateIncomeTax(80000);
      // Tax-free: $18,200
      // First bracket: $26,800 * 0.19 = $5,092
      // Second bracket: $35,000 * 0.325 = $11,375
      // Total = $16,467
      expect(result.toNumber()).toBeCloseTo(16467, 2);
    });

    it('should calculate correct tax for high income', () => {
      const result = calculator.calculateIncomeTax(200000);
      // Should be in the highest bracket
      // Base amount: $51,667 + (200,000 - 180,000) * 0.45
      // = $51,667 + $9,000 = $60,667
      expect(result.toNumber()).toBeCloseTo(60667, 2);
    });

    it('should handle precise decimal calculations', () => {
      const result = calculator.calculateIncomeTax(45000.50);
      // Income over 18,200 = 26,800.50
      // Tax = 26,800.50 * 0.19 = 5,092.095
      const expected = new Decimal(26800.50).times(0.19);
      expect(result.toNumber()).toBeCloseTo(expected.toNumber(), 2);
    });
  });

  describe('calculateMedicareLevy', () => {
    it('should return 0 for income below threshold', () => {
      const result = calculator.calculateMedicareLevy(25000);
      expect(result.toNumber()).toBe(0);
    });

    it('should return 0 for income at threshold', () => {
      const result = calculator.calculateMedicareLevy(27222);
      expect(result.toNumber()).toBe(0);
    });

    it('should calculate reduced levy for income in reduction range', () => {
      const result = calculator.calculateMedicareLevy(30000);
      // Reduced levy calculation applies
      const fullLevy = new Decimal(30000).times(0.02);
      const reduction = new Decimal(34027 - 30000).times(0.1);
      const expected = fullLevy.minus(reduction);
      expect(result.toNumber()).toBeCloseTo(expected.toNumber(), 2);
    });

    it('should calculate full levy for income above reduction threshold', () => {
      const result = calculator.calculateMedicareLevy(50000);
      const expected = new Decimal(50000).times(0.02);
      expect(result.toNumber()).toBe(expected.toNumber());
    });

    it('should handle precise decimal calculations', () => {
      const result = calculator.calculateMedicareLevy(34027.01);
      const expected = new Decimal(34027.01).times(0.02);
      expect(result.toNumber()).toBeCloseTo(expected.toNumber(), 4);
    });
  });

  describe('calculateFullTax', () => {
    it('should calculate comprehensive tax for typical income', () => {
      const result = calculator.calculateFullTax(80000);
      
      expect(result.taxableIncome.toNumber()).toBe(80000);
      expect(result.incomeTax.toNumber()).toBeCloseTo(16467, 2);
      expect(result.medicareLevy.toNumber()).toBeCloseTo(1600, 2);
      expect(result.totalTax.toNumber()).toBeCloseTo(18067, 2);
      expect(result.netIncome.toNumber()).toBeCloseTo(61933, 2);
    });

    it('should handle low income scenarios', () => {
      const result = calculator.calculateFullTax(20000);
      
      expect(result.taxableIncome.toNumber()).toBe(20000);
      expect(result.incomeTax.toNumber()).toBeCloseTo(342, 2); // (20000 - 18200) * 0.19
      expect(result.medicareLevy.toNumber()).toBe(0); // Below Medicare levy threshold
      expect(result.totalTax.toNumber()).toBeCloseTo(342, 2);
      expect(result.netIncome.toNumber()).toBeCloseTo(19658, 2);
    });

    it('should handle high income scenarios', () => {
      const result = calculator.calculateFullTax(250000);
      
      expect(result.taxableIncome.toNumber()).toBe(250000);
      // High bracket calculation
      const expectedIncomeTax = 51667 + (70000 * 0.45);
      expect(result.incomeTax.toNumber()).toBeCloseTo(expectedIncomeTax, 2);
      expect(result.medicareLevy.toNumber()).toBeCloseTo(5000, 2); // 250000 * 0.02
      expect(result.totalTax.equals(result.incomeTax.plus(result.medicareLevy))).toBe(true);
      expect(result.netIncome.equals(result.taxableIncome.minus(result.totalTax))).toBe(true);
    });

    it('should maintain precision with decimal inputs', () => {
      const result = calculator.calculateFullTax(45000.75);
      
      // All calculations should be precise
      expect(result.taxableIncome.toNumber()).toBe(45000.75);
      expect(result.netIncome.equals(result.taxableIncome.minus(result.totalTax))).toBe(true);
      expect(result.totalTax.equals(result.incomeTax.plus(result.medicareLevy))).toBe(true);
    });
  });

  describe('Edge Cases', () => {
    it('should handle zero income', () => {
      const result = calculator.calculateFullTax(0);
      
      expect(result.taxableIncome.toNumber()).toBe(0);
      expect(result.incomeTax.toNumber()).toBe(0);
      expect(result.medicareLevy.toNumber()).toBe(0);
      expect(result.totalTax.toNumber()).toBe(0);
      expect(result.netIncome.toNumber()).toBe(0);
    });

    it('should handle very small income amounts', () => {
      const result = calculator.calculateFullTax(0.01);
      
      expect(result.taxableIncome.toNumber()).toBe(0.01);
      expect(result.incomeTax.toNumber()).toBe(0);
      expect(result.medicareLevy.toNumber()).toBe(0);
      expect(result.totalTax.toNumber()).toBe(0);
      expect(result.netIncome.toNumber()).toBe(0.01);
    });

    it('should handle bracket boundary values exactly', () => {
      const testCases = [18200, 18201, 45000, 45001, 120000, 120001, 180000, 180001];
      
      testCases.forEach(income => {
        const result = calculator.calculateFullTax(income);
        expect(result.taxableIncome.toNumber()).toBe(income);
        expect(result.totalTax.gte(0)).toBe(true);
        expect(result.netIncome.lte(result.taxableIncome)).toBe(true);
      });
    });
  });

  describe('Tax Refund Scenarios', () => {
    it('should calculate correct refund when tax withheld exceeds liability', () => {
      const result = calculator.calculateFullTax(45000);
      const taxWithheld = new Decimal(8000);
      const refund = taxWithheld.minus(result.totalTax);
      
      expect(refund.gt(0)).toBe(true); // Should be a refund
      // Total tax for 45000 = 5092 + 900 = 5992
      // Refund = 8000 - 5992 = 2008
      expect(refund.toNumber()).toBeCloseTo(2008, 2);
    });

    it('should calculate correct amount owing when liability exceeds withheld', () => {
      const result = calculator.calculateFullTax(80000);
      const taxWithheld = new Decimal(15000);
      const amountOwing = result.totalTax.minus(taxWithheld);
      
      expect(amountOwing.gt(0)).toBe(true); // Should owe money
      expect(amountOwing.toNumber()).toBeCloseTo(3067, 2); // Approximate amount owing
    });
  });
})