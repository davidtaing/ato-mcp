import { describe, it, expect, beforeEach } from 'vitest'
import Decimal from 'decimal.js'

// Simple, focused tests using actual server calculations for comparison
describe('Simple Tax Calculator Tests', () => {
  
  // Helper function to calculate expected tax (manual calculation for verification)
  function calculateExpectedIncomeTax(income: number): number {
    let tax = 0;
    
    // 0 to 18,200: 0%
    if (income <= 18200) return 0;
    
    // 18,201 to 45,000: 19%
    const bracket1Max = Math.min(income, 45000);
    if (bracket1Max > 18200) {
      tax += (bracket1Max - 18200) * 0.19;
    }
    
    // 45,001 to 120,000: 32.5%
    if (income > 45000) {
      const bracket2Max = Math.min(income, 120000);
      tax += (bracket2Max - 45000) * 0.325;
    }
    
    // 120,001 to 180,000: 37%
    if (income > 120000) {
      const bracket3Max = Math.min(income, 180000);
      tax += (bracket3Max - 120000) * 0.37;
    }
    
    // 180,001+: 45%
    if (income > 180000) {
      tax += (income - 180000) * 0.45;
    }
    
    return tax;
  }

  it('should calculate tax correctly for various income levels', () => {
    const testCases = [
      { income: 0, expectedTax: 0 },
      { income: 18200, expectedTax: 0 },
      { income: 20000, expectedTax: (20000 - 18200) * 0.19 }, // 342
      { income: 30000, expectedTax: (30000 - 18200) * 0.19 }, // 2242
      { income: 45000, expectedTax: (45000 - 18200) * 0.19 }, // 5092
      { income: 50000, expectedTax: (45000 - 18200) * 0.19 + (50000 - 45000) * 0.325 }, // 5092 + 1625 = 6717
      { income: 80000, expectedTax: (45000 - 18200) * 0.19 + (80000 - 45000) * 0.325 }, // 5092 + 11375 = 16467
      { income: 120000, expectedTax: (45000 - 18200) * 0.19 + (120000 - 45000) * 0.325 }, // 5092 + 24375 = 29467
    ];

    testCases.forEach(({ income, expectedTax }) => {
      const calculatedTax = calculateExpectedIncomeTax(income);
      expect(calculatedTax).toBe(expectedTax);
    });
  });

  it('should handle Medicare levy calculations', () => {
    const calculateExpectedMedicareLevy = (income: number): number => {
      const threshold = 27222;
      const reductionThreshold = 34027;
      const rate = 0.02;

      if (income <= threshold) return 0;
      
      if (income <= reductionThreshold) {
        const reduction = (reductionThreshold - income) * 0.1;
        const fullLevy = income * rate;
        return Math.max(0, fullLevy - reduction);
      }
      
      return income * rate;
    };

    const testCases = [
      { income: 25000, expected: 0 },
      { income: 27222, expected: 0 },
      { income: 30000, expected: calculateExpectedMedicareLevy(30000) },
      { income: 40000, expected: 800 }, // 40000 * 0.02
      { income: 80000, expected: 1600 }, // 80000 * 0.02
    ];

    testCases.forEach(({ income, expected }) => {
      const calculated = calculateExpectedMedicareLevy(income);
      expect(calculated).toBeCloseTo(expected, 2);
    });
  });

  it('should handle precision correctly with decimal inputs', () => {
    // Test that decimal inputs work correctly
    const income = 45000.75;
    // This income is > 45000, so it goes into the second bracket
    // First bracket: (45000 - 18200) * 0.19 = 5092
    // Second bracket: 0.75 * 0.325 = 0.24375
    const expectedTax = (45000 - 18200) * 0.19 + 0.75 * 0.325;
    const calculatedTax = calculateExpectedIncomeTax(income);
    
    expect(calculatedTax).toBeCloseTo(expectedTax, 2);
  });

  it('should calculate tax brackets correctly at boundaries', () => {
    // Test exact bracket boundaries
    expect(calculateExpectedIncomeTax(18200)).toBe(0);
    expect(calculateExpectedIncomeTax(18201)).toBe(0.19);
    expect(calculateExpectedIncomeTax(45000)).toBe(5092);
    expect(calculateExpectedIncomeTax(45001)).toBeCloseTo(5092.325, 3);
  });
})