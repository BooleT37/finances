import { createFileRoute } from '@tanstack/react-router';

import { BudgetingPage } from '~/features/budgeting/components/BudgetingPage/BudgetingPage';
import { YearlyBudgetingPage } from '~/features/yearlyBudgeting/components/YearlyBudgetingPage';

export const Route = createFileRoute('/_authenticated/budgeting')({
  component: PlanningPage,
});

function PlanningPage() {
  return <BudgetingPage yearView={<YearlyBudgetingPage />} />;
}
