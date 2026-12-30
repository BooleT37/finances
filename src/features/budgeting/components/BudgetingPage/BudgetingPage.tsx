import { useAtom } from 'jotai';
import { type ReactNode, useEffect } from 'react';

import { FeatureOnboardingTour } from '~/features/onboarding/components/FeatureOnboardingTour';
import { useFeatureOnboarding } from '~/features/onboarding/useFeatureOnboarding';
import { viewModeAtom } from '~/stores/month';

import { useBudgetingOnboardingSteps } from '../../onboarding/useBudgetingOnboardingSteps';
import { BudgetingTable } from './BudgetingTable/BudgetingTable';

interface Props {
  yearView: ReactNode;
}

export function BudgetingPage({ yearView }: Props) {
  const [viewMode, setViewMode] = useAtom(viewModeAtom);
  const steps = useBudgetingOnboardingSteps();
  const { started: isTourStarted } = useFeatureOnboarding('budgeting');

  // The tour points at the monthly table's columns
  useEffect(() => {
    if (isTourStarted) {
      setViewMode('month');
    }
  }, [isTourStarted, setViewMode]);

  return (
    <FeatureOnboardingTour featureKey="budgeting" steps={steps}>
      {viewMode === 'year' && !isTourStarted ? yearView : <BudgetingTable />}
    </FeatureOnboardingTour>
  );
}
