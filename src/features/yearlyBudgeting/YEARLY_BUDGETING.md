# Yearly Budgeting

Yearly budgeting is a plan for the whole year, compared with what was actually spent and earned the year before. Monthly forecasts, unlike the yearly plan, say how much we expect to spend in one *specific* month. The two are independent: changing one never changes the other.

The goal is to see where the money went last year, and how the next year changes if we pull some levers, like giving up a subscription or reducing some category spendings.

## Naming

The yearly plan consists of year forecasts (`YearForecast`). "Last year" always means the year before the planned one, whichever year is open.

## Actuals of the Last Year

Each category, subcategory and subscription has three actual figures:

- **Total** — all transactions of the year.
- **# of months** — the months with at least one transaction in this row. A transaction that is fully split into components counts only through its components.
- **Per month** — the total divided by "# of months". This way a subscription that started in October, or clothes that we buy every other month, show what we really pay at a time.

Rows that sum up others have no "# of months". Their monthly figure is an average over all months that are over and have at least one transaction in the project. The rows inside can have a different number of months, so their monthly figures can't simply be added up.

Transactions with a `FROM_SAVINGS` category are left out, the same way they are left out of all other totals in the app.

## Plan Figures

Each planned row forecast is calculated as "price per month" * "# of months" + "one time sum". All 3 of these values are editable.

Usually we want to calculate the total by putting in (approx.) a monthly cost and multiplying it by 12 months. But sometimes we have things that happen almost every month. E.g. we put off savings every month but December. We can also use it for things that happen a few times a year, like a haircut. It says how many months there are, but not which ones: the year isn't split into months, so we don't overcomplicate the planning.

"One time sum" is what we expect once in the year, like a tax return or a yearly subscription.

Both sums are stored as **absolute values**, and the sign is applied on read via `adaptCost`, the same way it works for monthly forecasts.

## Rows

Only the lowest level is stored. A year forecast is one of two kinds:

1. A subscription, with `subscriptionName` set.
2. Everything else in a category or subcategory. `subcategoryId` is `null` for a category without subcategories, and for the rest subcategory.

Categories with subcategories, subcategories with subscriptions, the groups (expenses, savings, income) and the grand total are sums of the rows below them, so they can't be edited directly. Their monthly sum is an average over the whole year: a €40 haircut planned for 3 months adds €10 a month to its group. This way it can be compared with the average of the last year, and the rows with a different number of months can still be added up.

A category created after the plan was started has no row yet. It counts as zero, and its row is created on the first edit.

## Starting a Plan

A plan can be started only when every month of the last year is over and has at least one transaction. Otherwise the averages it starts from would be based on an incomplete year. The server checks it too, since server functions are directly callable.

The plan starts with these values:

- **Categories and subcategories** — the monthly figure and the number of months of the last year, without the subscription payments. A category without transactions gets zero for 12 months.
- **Active subscriptions** — the current price, for as many months as it's paid in: 12 for monthly subscriptions, 4 for quarterly, 2 for half-yearly. A yearly subscription goes to `oneTimeSum`.
- **Inactive subscriptions** — only the ones paid last year, with the same values as the active ones, but excluded from the plan. They are there to show what the last year's money was spent on.
- **Savings** — zero, with the number of months of the last year. How much to save is decided once the rest of the plan is clear.

The values are filled in once and saved. From then on the plan belongs to the user: new transactions, price changes and new subscriptions leave it as it is. Following the data would mean tracking which values were typed by hand and which were calculated, and that would overcomplicate both the logic and the usage.

## Resetting a Plan

Resetting replaces the whole plan with fresh starting values, including the comments and the excluded subscriptions. This is also how subscriptions added later get into the plan. It has the same requirements as starting one, and needs the user's confirmation.

## Subscriptions in the Plan

A subscription can be excluded from the plan (`isIncluded`) to see how much giving it up would save. An excluded subscription keeps its sums and only drops out of the totals, so it can be brought back at any time. The subscription itself stays as it is.

Its sums can also be edited, for example when we know the price will change.

Payments are separated from the other spending of the category by the subscription linked to the transaction. A payment without this link counts as regular spending of the category, so its subscription ends up in the starting plan twice: once in the average, and once on its own.

If only a part of a payment belongs to the subscription and the rest is split into components, the components count towards their own categories.

## Deletion

- Deleting a subscription keeps its row in the plan. The reference is cleared, and the row lives on under the `subscriptionName` it was saved with, still editable.
- Deleting a category or subcategory deletes its rows.

## Out of scope

- The whole "cost per month" * No of months + one time payment still doesn't let us model all the use cases. There's rarely only one thing we want to plan in the category over the year, so "one time payment" will most often be a sum of several things. Also, we can only model "this purchase only happens N times per year" if it's the only thing in the category or subcategory. For example, it only works for haircuts as long as we only track haircuts of one person. Or, if we want to track expensive health supplements, which we buy several times per year we have to add them up separately and put only the total sum into "one time payment". There are also no comments for separate fields. For all of these the formulas and composite budgeting, that we have in the monthly budgets, fits much better. But we scoped it out to save time

- We can say if some monthly payments will happen less than 12 months a year, but we can't say which months it will be. This is done of course for simplicity, but also for flexibility. If we expect a haircut to happen 3 times a year, we don't always know which months it will happen. And most of the things we do know the months for are easier modeled with subscriptions anyway.