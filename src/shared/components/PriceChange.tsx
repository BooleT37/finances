import { Group, Text } from '@mantine/core';
import { IconArrowRight } from '@tabler/icons-react';
import type Decimal from 'decimal.js';

import { costToString } from '~/shared/utils/costToString';

interface Props {
  from: Decimal;
  to: Decimal;
}

export function PriceChange({ from, to }: Props) {
  return (
    <Group component="span" gap={4} wrap="nowrap" display="inline-flex">
      <Text component="span" fw={600} inherit>
        {costToString(from)}
      </Text>
      <IconArrowRight size={14} />
      <Text component="span" fw={600} inherit>
        {costToString(to)}
      </Text>
    </Group>
  );
}
