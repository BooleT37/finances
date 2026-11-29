import { Anchor, Collapse, Fieldset, Group, Stack } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { SubscriptionFormType } from './subscriptionFormValues';
import {
  CurrentPriceRow,
  HistoricalPriceRow,
} from './SubscriptionPriceHistoryRows';

interface Props {
  form: SubscriptionFormType;
}

export function SubscriptionPriceHistory({ form }: Props) {
  const { t } = useTranslation('subscriptions');
  const [opened, setOpened] = useState(false);
  const [bordered, setBordered] = useState(false);
  const rows = form.values.priceHistory;

  if (rows.length === 0 && !opened) {
    return null;
  }

  const toggle = (
    <Anchor
      component="button"
      type="button"
      size="xs"
      aria-expanded={opened}
      onClick={() => {
        if (!opened) {
          setBordered(true);
        }
        setOpened(!opened);
      }}
    >
      <Group gap={4} wrap="nowrap">
        <IconChevronRight
          size={14}
          style={{
            transform: opened ? 'rotate(90deg)' : undefined,
            transition: 'transform 150ms ease',
          }}
        />
        {t('priceHistory.title')}
      </Group>
    </Anchor>
  );

  return (
    <Fieldset
      legend={toggle}
      variant={bordered ? 'default' : 'unstyled'}
      px={0}
      pt={bordered ? 4 : 0}
      pb={bordered ? 'xs' : 0}
      styles={{
        legend: {
          marginLeft: opened ? 'var(--mantine-spacing-xs)' : 0,
          transition: 'margin-left 200ms ease',
        },
      }}
    >
      <Collapse
        expanded={opened}
        onTransitionEnd={() => {
          if (!opened) {
            setBordered(false);
          }
        }}
      >
        <Stack gap="xs" px="xs">
          <CurrentPriceRow form={form} />
          {rows
            .map((_, index) => index)
            .reverse()
            .map((index) => (
              <HistoricalPriceRow key={index} form={form} index={index} />
            ))}
        </Stack>
      </Collapse>
    </Fieldset>
  );
}
