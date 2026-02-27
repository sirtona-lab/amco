import { Injectable } from '@nestjs/common';

export interface BudgetEntry {
  id: string;
  label: string;
  value: number;
}

export interface BudgetSection {
  id: string;
  title: string;
  kind: 'income' | 'expense';
  entries: BudgetEntry[];
}

@Injectable()
export class BudgetService {
  private readonly sections: BudgetSection[] = [
    {
      id: 'income',
      title: 'Income',
      kind: 'income',
      entries: [
        { id: 'inc-hibret-new', label: 'New branch works - Hibret bank', value: 21_000_000 },
        { id: 'inc-hibret-reloc', label: 'Relocation - Hibret bank', value: 15_000_000 },
        { id: 'inc-abay-new', label: 'New branch works - Abay bank', value: 18_000_000 },
        { id: 'inc-others', label: 'Others', value: 18_000_000 },
      ],
    },
    {
      id: 'manufacturing',
      title: 'Cost of Manufacturing',
      kind: 'expense',
      entries: [
        { id: 'm-material', label: 'Material cost', value: 38_400_000 },
        { id: 'm-allowance', label: 'Allowance', value: 1_362_000 },
        { id: 'm-incentive', label: 'Incentive', value: 930_000 },
        { id: 'm-outsource', label: 'Outsource payment', value: 660_000 },
        { id: 'm-cargo', label: 'Cargo transport', value: 2_520_000 },
        { id: 'm-labor', label: 'Labor transport', value: 486_000 },
        { id: 'm-misc', label: 'Miscellaneous expenses', value: 1_825_200 },
      ],
    },
    {
      id: 'overhead',
      title: 'Overhead Costs',
      kind: 'expense',
      entries: [
        { id: 'o-incentive', label: 'Incentive', value: 480_000 },
        { id: 'o-depreciation', label: 'Depreciation Expense', value: 681_450 },
        { id: 'o-rent', label: 'Rent Expense', value: 3_218_400 },
        { id: 'o-electric', label: 'Electricity Expense', value: 57_600 },
        { id: 'o-water', label: 'Water Expense', value: 19_200 },
        { id: 'o-telecom', label: 'Telephone / Fax / Internet Expense', value: 136_869 },
        { id: 'o-maint-mach', label: 'Maintenance of Machinery & Equipment', value: 36_000 },
        { id: 'o-maint-building', label: 'Maintenance of Building', value: 15_000 },
        { id: 'o-misc', label: 'Miscellaneous Expense', value: 90_000 },
        { id: 'o-uniform', label: 'Uniform & Safety Cost', value: 60_000 },
      ],
    },
    {
      id: 'admin',
      title: 'General & Administrative Expenses',
      kind: 'expense',
      entries: [
        { id: 'a-salary', label: 'Salary', value: 11_828_484.624 },
        { id: 'a-pension', label: 'Pension Contribution Expense', value: 1_088_651.80237 },
        { id: 'a-meal', label: 'Staff meal cost sharing', value: 24_000 },
        { id: 'a-benefits', label: 'Other staff related benefits', value: 1_154_400 },
        { id: 'a-maint-veh', label: 'Maintenance of Vehicles', value: 84_000 },
        { id: 'a-maint-gen', label: 'General Maintenance', value: 36_000 },
        { id: 'a-car-rental', label: 'Car rental', value: 703_800 },
        { id: 'a-fuel', label: 'Fuel For Vehicles', value: 738_000 },
        { id: 'a-bank-interest', label: 'Bank Interest Expense', value: 528_000 },
        { id: 'a-bank-charge', label: 'Bank Service Charge', value: 23_000 },
        { id: 'a-consultancy', label: 'Consultancy Fee', value: 50_000 },
        { id: 'a-advertising', label: 'Advertising & Promotion', value: 1_356_312 },
        { id: 'a-branding', label: 'Branding', value: 60_000 },
        { id: 'a-subscription', label: 'Subscription & News Paper', value: 24_000 },
        { id: 'a-stationery', label: 'Stationery & printing Expense', value: 206_760 },
        { id: 'a-travel', label: 'Travel & Transport Expense', value: 84_000 },
        { id: 'a-cleaning', label: 'Cleaning Material', value: 71_779.12 },
        { id: 'a-office', label: 'Office related costs', value: 60_000 },
        { id: 'a-supplies', label: 'Supplies & material rent Expense', value: 15_000 },
        { id: 'a-parking', label: 'Parking Fee', value: 36_000 },
        { id: 'a-license', label: 'Trade And License Fee', value: 25_000 },
        { id: 'a-audit', label: 'Audit Fee', value: 35_000 },
        { id: 'a-medical', label: 'Medical Expense', value: 40_000 },
        { id: 'a-social', label: 'Social welfare and donations', value: 25_000 },
        { id: 'a-loading', label: 'Loading & other Expenses', value: 36_000 },
        { id: 'a-gps', label: 'GPS Expense', value: 8_039.88 },
        { id: 'a-training', label: 'Staff Training Cost', value: 120_000 },
      ],
    },
  ];

  private readonly requests: BudgetRequest[] = [
    {
      id: 'REQ-1',
      fromId: 'm-material',
      toId: 'a-training',
      amount: 250_000,
      reason: 'Shift savings from materials to staff upskilling.',
      raisedBy: 'finance@amco.com',
      status: 'Pending',
      history: [
        { at: '2025-11-13', by: 'finance@amco.com', action: 'Requested' },
      ],
    },
  ];

  getSections() {
    return this.sections;
  }

  getSummary() {
    const revenue = this.totalByKind('income');
    const expense = this.totalByKind('expense');
    const profitBeforeTax = revenue - expense;
    const profitTax = profitBeforeTax * 0.34325; // derived from provided data
    const netProfit = profitBeforeTax - profitTax;
    const contingency = profitBeforeTax * 0.02;
    return {
      revenue,
      expense,
      profitBeforeTax,
      profitTax,
      netProfit,
      contingency,
    };
  }

  getRequests() {
    return this.requests;
  }

  private totalByKind(kind: 'income' | 'expense') {
    return this.sections
      .filter((section) => section.kind === kind)
      .flatMap((section) => section.entries)
      .reduce((sum, entry) => sum + entry.value, 0);
  }
}

export interface BudgetRequest {
  id: string;
  fromId: string;
  toId: string;
  amount: number;
  reason: string;
  raisedBy: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  history: { at: string; by: string; action: string }[];
}
