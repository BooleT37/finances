# Yearly Budgeting

Yearly budgeting is a plan for the whole year, compared with what was actually spent and earned the year before. Monthly forecasts, unlike the yearly plan, say how much we expect to spend in one *specific* month. The two are independent: changing one never changes the other.

The goal is to see where the money went last year, and how the next year changes if we pull some levers, like giving up a subscription or reducing some category spendings.

## Naming

The yearly plan consists of year forecasts (`YearForecast`). "Last year" always means the year before the planned one, whichever year is open.

## Actuals of the Last Year

Each category, subcategory and subscription has two actual figures:

- **Total** — all transactions of the year.
- **Average per month** — based only on the months that are over and have at least one transaction in the project. A month without spending in one category still counts as zero for it, so the averages of the categories add up to the average of their group.

Transactions with a `FROM_SAVINGS` category are left out, the same way they are left out of all other totals in the app.

## Plan Figures

Each planned row has two sums:

- **`monthlySum`** — what we expect every month.
- **`oneTimeSum`** — what we expect once in the year, like a tax return or a yearly subscription.

The total for the year is `monthlySum × 12 + oneTimeSum`. It's calculated every time it's needed. The year isn't split into months, so we don't overcomplicate the planning.

Both sums are stored as **absolute values**, and the sign is applied on read via `adaptCost`, the same way it works for monthly forecasts.

## Rows

Only the lowest level is stored. A year forecast is one of two kinds:

1. A subscription, with `subscriptionName` set.
2. Everything else in a category or subcategory. `subcategoryId` is `null` for a category without subcategories, and for the rest subcategory.

Categories with subcategories, subcategories with subscriptions, the groups (expenses, savings, income) and the grand total are sums of the rows below them, so they can't be edited directly.

A category created after the plan was started has no row yet. It counts as zero, and its row is created on the first edit.

## Starting a Plan

A plan can be started only when every month of the last year is over and has at least one transaction. Otherwise the averages it starts from would be based on an incomplete year. The server checks it too, since server functions are directly callable.

The plan starts with these values:

- **Categories and subcategories** — the monthly average of the last year, without the subscription payments.
- **Active subscriptions** — the current price. A yearly subscription goes to `oneTimeSum`, the rest are spread evenly over the months.
- **Savings** — zero. How much to save is decided once the rest of the plan is clear.

The values are filled in once and saved. From then on the plan belongs to the user: new transactions, price changes and new subscriptions leave it as it is. Following the data would mean tracking which values were typed by hand and which were calculated, and that would overcomplicate both the logic and the usage.

## Resetting a Plan

Resetting replaces the whole plan with fresh starting values, including the comments and the excluded subscriptions. This is also how subscriptions added later get into the plan. It has the same requirements as starting one, and needs the user's confirmation.

## Subscriptions in the Plan

A subscription can be excluded from the plan (`isIncluded`) to see how much giving it up would save. An excluded subscription keeps its sums and only drops out of the totals, so it can be brought back at any time. The subscription itself stays active.

Its sums can also be edited, for example when we know the price will change.

Payments are separated from the other spending of the category by the subscription linked to the transaction. A payment without this link counts as regular spending of the category, so its subscription ends up in the starting plan twice: once in the average, and once on its own.

If only a part of a payment belongs to the subscription and the rest is split into components, the components count towards their own categories.

## Deletion

- Deleting a subscription keeps its row in the plan. The reference is cleared, and the row lives on under the `subscriptionName` it was saved with, still editable.
- Deleting a category or subcategory deletes its rows.
