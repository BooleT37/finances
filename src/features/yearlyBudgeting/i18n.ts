import en from './locales/en/yearlyBudgeting.json' with { type: 'json' };
import ru from './locales/ru/yearlyBudgeting.json' with { type: 'json' };

export const i18nResources = {
  en: { yearlyBudgeting: en },
  ru: { yearlyBudgeting: ru },
} as const;
