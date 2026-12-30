import { Group } from '@mantine/core';
import { IconRepeat } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useMemo } from 'react';

import { buildCategorySubcategoryId } from '~/features/categories/categorySubcategoryId';
import { CategoryIconComp } from '~/features/categories/components/categoryIcons/CategoryIconComp';
import { NameWithOptionalIcon } from '~/features/categories/components/NameWithOptionalIcon';
import { categorySearchValue } from '~/features/categories/facets/categoryTreeData';
import { useExpenseCategories } from '~/features/categories/facets/expenseCategories';
import { useIncomeCategories } from '~/features/categories/facets/incomeCategories';
import type { Category } from '~/features/categories/schema';
import {
  groupImportedTransactionCategoryOptions,
  type ImportedTransactionCategoryGroup,
} from '~/features/import/importedTransactionCategoryOptions';
import { buildSubscriptionValue } from '~/features/import/importedTransactionCategoryValue';
import { useLinkableSubscriptions } from '~/features/subscriptions/facets/availableSubscriptions';
import type { Subscription } from '~/features/subscriptions/schema';
import type { TreeNode } from '~/shared/components/TreeSelect';

// ── Renderers ─────────────────────────────────────────────────────────────────

function renderSelection(icons: ReactNode, text: string): ReactNode {
  return (
    <Group gap={4} style={{ display: 'inline-flex', flexWrap: 'nowrap' }}>
      {icons}
      <span>{text}</span>
    </Group>
  );
}

function subscriptionDropdownTitle(name: string): ReactNode {
  return (
    <Group gap={4} style={{ display: 'inline-flex', flexWrap: 'nowrap' }}>
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '1.25em',
          height: '1.25em',
          flexShrink: 0,
        }}
      >
        <IconRepeat size={14} />
      </span>
      <span>{name}</span>
    </Group>
  );
}

// ── Tree builder ────────────────────────────────────────────────────────────

function subscriptionNode(
  category: Category,
  subscription: Subscription,
): TreeNode {
  return {
    value: buildSubscriptionValue(subscription.id),
    title: subscriptionDropdownTitle(subscription.name),
    searchValue: `${categorySearchValue(category)} ${subscription.name}`,
    selectionTitle: renderSelection(
      <>
        {category.icon ? <CategoryIconComp value={category.icon} /> : null}
        <IconRepeat size={14} />
      </>,
      subscription.name,
    ),
  };
}

function categoryToTreeNode({
  category,
  subscriptions,
}: ImportedTransactionCategoryGroup<Category, Subscription>): TreeNode {
  const categoryIcon = category.icon ? (
    <CategoryIconComp value={category.icon} />
  ) : null;

  const subcategoryNodes: TreeNode[] = category.subcategories.map((sub) => {
    const subSubscriptions = subscriptions.filter(
      (s) => s.subcategoryId === sub.id,
    );
    return {
      value: buildCategorySubcategoryId({
        categoryId: category.id,
        subcategoryId: sub.id,
      }),
      title: <NameWithOptionalIcon name={sub.name} reserveIconSpace />,
      searchValue: `${categorySearchValue(category)} ${sub.name}`,
      selectionTitle: renderSelection(
        categoryIcon,
        `${category.shortname} - ${sub.name}`,
      ),
      children: subSubscriptions.map((s) => subscriptionNode(category, s)),
    };
  });

  const categorySubscriptionNodes: TreeNode[] = subscriptions
    .filter((s) => s.subcategoryId === null)
    .map((s) => subscriptionNode(category, s));

  const children = [...subcategoryNodes, ...categorySubscriptionNodes];

  return {
    value: buildCategorySubcategoryId({ categoryId: category.id }),
    title: (
      <NameWithOptionalIcon
        name={category.shortname}
        icon={category.icon}
        reserveIconSpace
      />
    ),
    searchValue: categorySearchValue(category),
    selectionTitle: renderSelection(categoryIcon, category.shortname),
    ...(children.length > 0 ? { children } : {}),
  };
}

/** The subscriptions the picker offers: those a payment of the selected period can still be linked to. */
export function useOfferedSubscriptions(): Subscription[] | undefined {
  const linkableSubscriptions = useLinkableSubscriptions();

  return useMemo(
    () =>
      linkableSubscriptions
        ?.filter((a) => a.transactionId === null)
        .map((a) => a.subscription),
    [linkableSubscriptions],
  );
}

export function useImportedTransactionCategoryTree(options: {
  isIncome: boolean;
}): TreeNode[] | undefined {
  const expenseCategories = useExpenseCategories();
  const incomeCategories = useIncomeCategories();
  const offeredSubscriptions = useOfferedSubscriptions();

  return useMemo(() => {
    if (!expenseCategories || !incomeCategories || !offeredSubscriptions) {
      return undefined;
    }
    return groupImportedTransactionCategoryOptions({
      categories: options.isIncome ? incomeCategories : expenseCategories,
      subscriptions: offeredSubscriptions,
      isIncome: options.isIncome,
    }).map(categoryToTreeNode);
  }, [
    expenseCategories,
    incomeCategories,
    offeredSubscriptions,
    options.isIncome,
  ]);
}
