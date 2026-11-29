import { Group, HoverCard, Text } from '@mantine/core';
import { IconClock } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';

import { CostList } from '~/shared/components/CostList';
import { DATE_FORMAT } from '~/shared/constants';
import { costToString } from '~/shared/utils/costToString';

import type { Subscription } from '../../../schema';
import { toPricePeriods } from '../../../utils/priceHistory';

interface Props {
  subscription: Subscription;
  periodLabel: string;
}

export function SubscriptionPriceCell({ subscription, periodLabel }: Props) {
  const { t } = useTranslation('subscriptions');
  const price = `${costToString(subscription.cost.abs())} / ${periodLabel}`;

  if (subscription.priceHistory.length === 0) {
    return price;
  }

  const periods = toPricePeriods(subscription).reverse();

  return (
    <Group gap="xs" justify="space-between" wrap="nowrap" w="100%">
      {price}
      <HoverCard width={240} position="bottom-end" withArrow shadow="md">
        <HoverCard.Target>
          <Text
            component="span"
            c="dimmed"
            lh={0}
            aria-label={t('priceHistory.title')}
          >
            <IconClock size={14} />
          </Text>
        </HoverCard.Target>
        <HoverCard.Dropdown>
          <CostList
            title={t('priceHistory.title')}
            items={periods.map((period, index) => {
              const since = t('priceHistory.sinceDate', {
                date: period.from.format(DATE_FORMAT),
              });
              return {
                key: period.from.format(DATE_FORMAT),
                name:
                  index === 0 ? `${since} ${t('priceHistory.current')}` : since,
                cost: period.cost.abs(),
              };
            })}
          />
        </HoverCard.Dropdown>
      </HoverCard>
    </Group>
  );
}
