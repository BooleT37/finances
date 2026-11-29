import { Button, Checkbox, Group, Modal, Stack, Text } from '@mantine/core';
import type { Dayjs } from 'dayjs';
import type Decimal from 'decimal.js';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PriceChange } from '~/shared/components/PriceChange';
import { DATE_FORMAT } from '~/shared/constants';

export interface SubscriptionPriceUpdate {
  key: string;
  subscriptionId: number;
  subscriptionName: string;
  date: Dayjs;
  oldCost: Decimal;
  newCost: Decimal;
}

interface Props {
  updates: SubscriptionPriceUpdate[];
  importing: boolean;
  onUpdate: (selected: SubscriptionPriceUpdate[]) => void;
  onSkip: () => void;
  onCancel: () => void;
}

export function SubscriptionPriceUpdatesModal({
  updates,
  importing,
  onUpdate,
  onSkip,
  onCancel,
}: Props) {
  const { t } = useTranslation('import');
  const [selectedKeys, setSelectedKeys] = useState(
    () => new Set(updates.map((update) => update.key)),
  );
  const [pending, setPending] = useState<'update' | 'skip' | null>(null);
  const selected = updates.filter((update) => selectedKeys.has(update.key));
  const allSelected = selected.length === updates.length;

  const toggle = (key: string) =>
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });

  return (
    <Modal
      opened
      onClose={onCancel}
      title={t('subscriptionPrices.title')}
      size={560}
      centered
    >
      <Stack gap="sm">
        <Text size="sm">{t('subscriptionPrices.message')}</Text>
        <Stack gap="xs">
          {updates.map((update) => (
            <Checkbox
              key={update.key}
              checked={selectedKeys.has(update.key)}
              onChange={() => toggle(update.key)}
              label={
                <Group gap="xs" wrap="nowrap">
                  <Text size="sm">
                    {t('subscriptionPrices.row', {
                      name: update.subscriptionName,
                      date: update.date.format(DATE_FORMAT),
                    })}
                  </Text>
                  <Text size="sm" component="span">
                    <PriceChange
                      from={update.oldCost.abs()}
                      to={update.newCost.abs()}
                    />
                  </Text>
                </Group>
              }
            />
          ))}
        </Stack>
        <Text size="sm" c="dimmed">
          {t('subscriptionPrices.note')}
        </Text>
        <Group justify="flex-end" gap="xs" mt="sm">
          <Button variant="default" disabled={importing} onClick={onCancel}>
            {t('subscriptionPrices.cancel')}
          </Button>
          <Button
            variant="default"
            loading={importing && pending === 'skip'}
            disabled={importing && pending !== 'skip'}
            onClick={() => {
              setPending('skip');
              onSkip();
            }}
          >
            {t('subscriptionPrices.skip')}
          </Button>
          <Button
            loading={importing && pending === 'update'}
            disabled={
              selected.length === 0 || (importing && pending !== 'update')
            }
            onClick={() => {
              setPending('update');
              onUpdate(selected);
            }}
          >
            {allSelected
              ? t('subscriptionPrices.updateAll')
              : t('subscriptionPrices.updateSelected')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
