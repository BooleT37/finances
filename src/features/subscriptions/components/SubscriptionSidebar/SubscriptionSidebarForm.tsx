import { Alert, Button, Input, Select, Stack, TextInput } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useDebouncedCallback } from '@mantine/hooks';
import { useQuery } from '@tanstack/react-query';
import { useMolecule } from 'bunshi/react';
import dayjs from 'dayjs';
import { useAtomValue, useSetAtom, useStore } from 'jotai';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import {
  buildCategorySubcategoryId,
  parseCategorySubcategoryId,
} from '~/features/categories/categorySubcategoryId';
import { renderCategoryTreeNodeTitle } from '~/features/categories/components/renderCategoryTreeNodeTitle';
import { useCategoryTreeData } from '~/features/categories/facets/categoryTreeData';
import { useOrderedSources } from '~/features/sources/facets/orderedSources';
import { DatePickerWithTodayInput } from '~/shared/components/DatePickerWithTodayInput';
import { TreeSelect } from '~/shared/components/TreeSelect';
import { DATE_FORMAT, ISO_DATE_FORMAT } from '~/shared/constants';
import { TableFlash, useFlashTrigger } from '~/shared/hooks/useTableFlash';

import {
  getSubscriptionsQueryOptions,
  useCreateSubscription,
  useUpdateSubscription,
} from '../../queries';
import type { Subscription } from '../../schema';
import { useOpenChangeSubscriptionPriceModal } from '../ChangeSubscriptionPriceModal/ChangeSubscriptionPriceModal';
import type {
  SubscriptionFormValues,
  ValidatedSubscriptionFormValues,
} from './subscriptionFormValues';
import { SubscriptionPriceHistory } from './SubscriptionPriceHistory';
import { toPriceHistoryInput } from './SubscriptionPriceHistory.utils';
import { SubscriptionPriceInput } from './SubscriptionPriceInput';
import { SubscriptionSidebarMolecule } from './subscriptionSidebarMolecule';

function subscriptionToFormValues(s: Subscription): SubscriptionFormValues {
  return {
    name: s.name,
    cost: s.cost.abs().toString(),
    period: String(s.period) as SubscriptionFormValues['period'],
    categoryId: buildCategorySubcategoryId({
      categoryId: s.categoryId,
      subcategoryId: s.subcategoryId,
    }),
    firstDate: s.firstDate.format(ISO_DATE_FORMAT),
    sourceId: s.sourceId !== null ? String(s.sourceId) : null,
    priceHistory: toPriceHistoryInput(s),
  };
}

export function SubscriptionSidebarForm() {
  const { editingIdAtom, isNewSubscriptionAtom, formRefAtom, closeAtom } =
    useMolecule(SubscriptionSidebarMolecule);
  const editingId = useAtomValue(editingIdAtom);
  const isNew = useAtomValue(isNewSubscriptionAtom);
  const setFormRef = useSetAtom(formRefAtom);
  const close = useSetAtom(closeAtom);
  const triggerFlash = useFlashTrigger(TableFlash.Subscriptions);
  const store = useStore();
  const { t } = useTranslation('subscriptions');

  const { data: subscriptions } = useQuery(getSubscriptionsQueryOptions());
  const currentSubscription = useMemo(
    () => subscriptions?.find((s) => s.id === editingId) ?? null,
    [subscriptions, editingId],
  );

  const categoryTreeData = useCategoryTreeData();
  const orderedSources = useOrderedSources();

  const sourceOptions = useMemo(
    () =>
      (orderedSources ?? []).map((s) => ({
        value: String(s.id),
        label: s.name,
      })),
    [orderedSources],
  );

  const updateSubscription = useUpdateSubscription();
  const createSubscription = useCreateSubscription();
  const openChangePriceModal = useOpenChangeSubscriptionPriceModal();

  const initialValues = useMemo((): SubscriptionFormValues => {
    if (currentSubscription) {
      return subscriptionToFormValues(currentSubscription);
    }
    return {
      name: '',
      cost: '',
      period: '1',
      categoryId: null,
      firstDate: null,
      sourceId: null,
      priceHistory: [],
    };
  }, [currentSubscription]);

  const debouncedSave = useDebouncedCallback(
    async (values: SubscriptionFormValues) => {
      const f = store.get(formRefAtom);
      if (
        editingId == null ||
        currentSubscription === null ||
        !f?.isValid() ||
        !f?.isDirty()
      ) {
        return;
      }
      if (!values.categoryId || !values.firstDate) {
        return;
      }

      const { categoryId, subcategoryId } = parseCategorySubcategoryId(
        values.categoryId,
      );

      await updateSubscription.mutateAsync({
        id: editingId,
        name: values.name,
        cost: currentSubscription.cost.abs().toString(),
        period: Number(values.period),
        firstDate: values.firstDate,
        categoryId,
        subcategoryId,
        sourceId: values.sourceId !== null ? Number(values.sourceId) : null,
        active: currentSubscription.active,
        priceHistory: f.isDirty('priceHistory')
          ? values.priceHistory
          : undefined,
      });
      f.resetDirty();
    },
    600,
  );

  const form = useForm<SubscriptionFormValues>({
    initialValues,
    validateInputOnBlur: true,
    onValuesChange: (values) => debouncedSave(values),
    validate: {
      name: (value) =>
        value.trim().length === 0 ? t('form.errors.nameRequired') : null,
      cost: (value) =>
        value.trim().length === 0 || isNaN(Number(value))
          ? t('form.errors.priceRequired')
          : null,
      categoryId: (value) =>
        value === null ? t('form.errors.categoryRequired') : null,
      firstDate: (value) =>
        value === null ? t('form.errors.firstDateRequired') : null,
      priceHistory: {
        untilDate: (value, values, path) => {
          const index = Number(path.split('.')[1]);
          const previous =
            index === 0
              ? values.firstDate
              : values.priceHistory[index - 1].untilDate;
          if (previous !== null && !dayjs(value).isAfter(previous, 'day')) {
            return t('form.errors.priceFromAfter', {
              date: dayjs(previous).format(DATE_FORMAT),
            });
          }
          return null;
        },
        cost: (value) =>
          value.trim().length === 0 || isNaN(Number(value))
            ? t('form.errors.priceRequired')
            : null,
      },
    },
  });

  useEffect(() => {
    setFormRef(form);
    return () => setFormRef(null);
  }, [form, setFormRef]);

  const handleSubmit = form.onSubmit(async (values) => {
    const validatedValues = values as ValidatedSubscriptionFormValues;
    const { categoryId, subcategoryId } = parseCategorySubcategoryId(
      validatedValues.categoryId,
    );
    createSubscription.mutate(
      {
        name: validatedValues.name,
        cost: validatedValues.cost,
        period: Number(validatedValues.period),
        firstDate: validatedValues.firstDate,
        categoryId,
        subcategoryId,
        sourceId:
          validatedValues.sourceId !== null
            ? Number(validatedValues.sourceId)
            : null,
        active: true,
      },
      {
        onSuccess: (result) => {
          form.reset();
          close();
          triggerFlash([{ id: String(result.id) }]);
        },
      },
    );
  });

  const costValue =
    form.values.cost === '' ? '' : (Number(form.values.cost) as number | '');

  return (
    <form aria-label={t('form.ariaLabel')} onSubmit={handleSubmit}>
      <Stack gap="sm" pr={16}>
        <TextInput
          label={t('form.name')}
          required
          {...form.getInputProps('name')}
        />

        {isNew ? (
          <SubscriptionPriceInput
            min={0}
            value={costValue}
            onChange={(val) =>
              form.setFieldValue('cost', val === '' ? '' : String(val))
            }
            error={form.errors.cost}
            period={form.values.period}
            onPeriodChange={(period) => form.setFieldValue('period', period)}
          />
        ) : (
          currentSubscription && (
            <SubscriptionPriceInput
              readOnly
              value={currentSubscription.cost.abs().toNumber()}
              onClick={() => openChangePriceModal(currentSubscription)}
              styles={{ input: { cursor: 'pointer' } }}
              period={form.values.period}
              onPeriodChange={(period) => form.setFieldValue('period', period)}
            />
          )
        )}
        {!isNew && <SubscriptionPriceHistory form={form} />}

        <Input.Wrapper
          label={t('form.category')}
          required
          error={form.errors.categoryId}
        >
          <TreeSelect
            treeData={categoryTreeData ?? []}
            titleRender={renderCategoryTreeNodeTitle}
            searchProp="searchValue"
            {...form.getInputProps('categoryId')}
          />
        </Input.Wrapper>

        <DatePickerWithTodayInput
          label={t('form.firstDate')}
          required
          valueFormat="DD.MM.YYYY"
          {...form.getInputProps('firstDate')}
          onChange={(value) => {
            form.setFieldValue('firstDate', value);
            if (form.values.priceHistory.length > 0) {
              form.validate();
            }
          }}
          error={form.errors.firstDate}
        />

        <Select
          label={t('form.source')}
          data={sourceOptions}
          clearable
          {...form.getInputProps('sourceId')}
        />

        {!isNew && Object.keys(form.errors).length > 0 && (
          <Alert color="yellow" p="xs">
            {t('form.unsavedChanges')}
          </Alert>
        )}

        {isNew && (
          <Button type="submit" mt="sm" disabled={!form.isDirty()}>
            {t('form.add')}
          </Button>
        )}
      </Stack>
    </form>
  );
}
