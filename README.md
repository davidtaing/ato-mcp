# ATO MCP Server

A Model Context Protocol (MCP) server for Australian Tax Office tax calculations, built with TypeScript. This server provides AI applications like Claude with the ability to perform Australian tax calculations for the 2024-25 financial year.

## Overview

This MCP server enables AI assistants to calculate Australian income tax, Medicare levy, and estimate tax refunds/debts. It's designed to support the ATO's vision of making tax compliance seamless and proactive.

## Features

- **Income Tax Calculation**: Calculate Australian income tax based on current tax brackets
- **Medicare Levy**: Calculate Medicare levy with proper thresholds and reductions  
- **Total Tax Liability**: Combined calculation of income tax and Medicare levy
- **Tax Refund Estimation**: Estimate refunds or amounts owing based on income and tax withheld
- **Input Validation**: Comprehensive validation using Zod schemas
- **Australian Formatting**: Currency formatting in Australian dollars

## Installation

1. Clone or download this repository
2. Install dependencies:
```bash
npm install
```

3. Build the project:
```bash
npm run build
```

## Usage

### Starting the Server

```bash
npm start
```

Or for development with hot reload:
```bash
npm run dev
```

### Testing the Server

You can test the server using the MCP Inspector:
```bash
npm run inspect
```

Or test manually using JSON-RPC:
```bash
echo '{"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}}' | node dist/server.js
```

## Available Tools

### 1. `calculate_income_tax`
Calculate Australian income tax for the 2024-25 tax year.

**Parameters:**
- `taxableIncome` (number, required): Taxable income in AUD
- `isResident` (boolean, optional): Whether taxpayer is Australian resident (default: true)

**Example:**
```json
{
  "name": "calculate_income_tax",
  "arguments": {
    "taxableIncome": 75000
  }
}
```

### 2. `calculate_medicare_levy`
Calculate Medicare levy based on taxable income.

**Parameters:**
- `taxableIncome` (number, required): Taxable income in AUD

**Example:**
```json
{
  "name": "calculate_medicare_levy", 
  "arguments": {
    "taxableIncome": 75000
  }
}
```

### 3. `calculate_total_tax`
Calculate total tax liability including income tax and Medicare levy.

**Parameters:**
- `taxableIncome` (number, required): Taxable income in AUD
- `isResident` (boolean, optional): Whether taxpayer is Australian resident (default: true)

**Example:**
```json
{
  "name": "calculate_total_tax",
  "arguments": {
    "taxableIncome": 75000
  }
}
```

### 4. `estimate_tax_refund`
Estimate tax refund or amount owing.

**Parameters:**
- `taxableIncome` (number, required): Taxable income in AUD
- `taxWithheld` (number, required): Total tax withheld during the year
- `isResident` (boolean, optional): Whether taxpayer is Australian resident (default: true)

**Example:**
```json
{
  "name": "estimate_tax_refund",
  "arguments": {
    "taxableIncome": 75000,
    "taxWithheld": 18000
  }
}
```

## Tax Rates (2024-25)

The server uses the following default Australian tax brackets:
- $0 - $18,200: 0%
- $18,201 - $45,000: 19%
- $45,001 - $120,000: 32.5% 
- $120,001 - $180,000: 37%
- $180,001+: 45%

**Medicare Levy**: 2% of taxable income
- Threshold (singles): $27,222
- Reduction threshold (singles): $34,027

## Integrating with Claude Desktop

To use this server with Claude Desktop, add the following configuration to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "ato-tax-calculator": {
      "command": "node",
      "args": ["/path/to/ato-mcp-server/dist/server.js"]
    }
  }
}
```

## Development

### Project Structure
```
ato-mcp/
├── src/
│   └── server.ts          # Main server implementation
├── dist/                  # Compiled JavaScript
├── package.json           # Dependencies and scripts
├── tsconfig.json          # TypeScript configuration
└── README.md             # This file
```

### Scripts
- `npm run build`: Compile TypeScript to JavaScript
- `npm run dev`: Start development server with hot reload
- `npm start`: Start the compiled server
- `npm run inspect`: Launch MCP Inspector for testing

### Customizing Tax Rates

Tax brackets can be customized by modifying the `DEFAULT_TAX_BRACKETS` constant in `src/server.ts`. The user can provide updated tax rates as needed.

## Alignment with ATO Goals

This MCP server supports the ATO's strategic objectives:

- **Proactive Tax Experience**: Enables AI assistants to provide immediate tax calculations
- **Reduce Compliance Effort**: Automates complex tax calculations
- **Digital-First Approach**: Integrates with modern AI workflows
- **Data-Driven Insights**: Provides detailed tax breakdowns and effective tax rates
- **Accessibility**: Makes tax calculations available through natural language

## Limitations

- Calculations are estimates only and may not reflect your actual tax liability
- Does not account for deductions, offsets, or other adjustments
- Currently supports Australian residents only (non-resident rates not implemented)
- Medicare levy surcharge not included
- No integration with actual ATO data systems

## License

MIT License - See LICENSE file for details.

## Contributing

This project was created as part of the ATO's AI challenge. Contributions welcome to enhance functionality and align with ATO requirements.

## Disclaimer

This tool provides estimates only. For official tax advice, consult a qualified tax professional or use the ATO's official calculators and resources.