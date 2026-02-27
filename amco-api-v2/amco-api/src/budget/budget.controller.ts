import { Controller, Get } from '@nestjs/common';
import { BudgetService, BudgetSection, BudgetRequest } from './budget.service';

@Controller('budget')
export class BudgetController {
  constructor(private readonly budgetService: BudgetService) {}

  @Get('sections')
  getSections(): BudgetSection[] {
    return this.budgetService.getSections();
  }

  @Get('summary')
  getSummary() {
    return this.budgetService.getSummary();
  }

  @Get('requests')
  getRequests(): BudgetRequest[] {
    return this.budgetService.getRequests();
  }
}
