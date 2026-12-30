# Subscriptions

Subscriptions is an auxiliary feature for tracking and planning recurrent expenses.

## Structure

A subscription is structured similarly to a transaction: it has a **name**, **cost**, **category** (and optionally a **subcategory**), **source**, and a **date** (the date of the first payment). It also has a **period** property.

## Period

Period is an integer representing the number of months between payments. Subscriptions that occur more frequently than once a month are not supported. The supported periods in the UI are: every month, every quarter, twice a year, once a year.

By repeatedly adding the period to the first payment date, we generate a stream of payment dates used throughout the app.

## Payment Schedule

Using the first date and the period, we can always unambiguously determine whether a subscription is due in any given month, and if so, when. This information is shown during the planning flow. We can also automatically fill each category's forecast from its due subscriptions — see Composite Plan and Subscription Auto-Population in [Budgeting](../budgeting/BUDGETING.md) for how that fill turns into forecast line items. Additionally, using the source property, we can calculate how much money needs to be available on each specific bank account to cover all upcoming subscriptions.

## Linking to Transactions

By assigning a subscription to a transaction, we mark that subscription as paid. A subscription that's due in a month and has no such transaction is still pending.

A monthly subscription has to be paid in the month it's due. Any other can also be paid in the month before or the month after, since the money is often withdrawn a bit earlier or later than the due date. For example, a yearly subscription due on April 2nd can be linked to a transaction from March, April or May. Whichever month it's paid in, the payment belongs to the due date, so in April the subscription counts as paid. Each due date can have only one payment.

Subscriptions also simplify adding new transactions: a transaction can be linked to any pending subscription of its category. This marks the subscription as paid and fills in the name, cost (at the transaction's date) and source, if the transaction doesn't have them yet.

## Price History

Prices of subscriptions change over time (unfortunately, almost always up), so besides its current price a subscription keeps the prices it had before, mostly for journaling purposes, together with the date.

We don't show the dates the same way as we store them:
- What we store is the date, **until** which the price was valid, not **from**. It's easier because then each history entry has exactly one paired date. The first's entry *from* date is anyway stored separately as subsctiprion's starting date, and the current price, for which there's not *until* date, is also not a part of the history.
- But what we show is the **from** date, because for human readers it's more natural. We calculate it as the previous's history entry's *until* date. This brings its own problems: the first history entry *until* date now doesn't have a history entry to pair with, so it has to be shown separately, and the first history entry's *from* date duplicates the subscription's overall starting date. We decided to overcome these problems with a bit more UI clutter instead of showing the less intuitive *until* date with every entry.

The *until* date doesn't have to exactly match a payment date nor does it have to match exactly the day the price officially changed. It only means that a payment on that date or later has the next price. Several prices within the same month are allowed, several prices on the same day are not.

The price on a given date is the first past price whose end date comes after it, or the current price if there's none. Everywhere a specific payment is involved, its price on that payment's date is used: during the planning flow, for upcoming payments and when a transaction is linked to the subscription.

The period ("monthly", "yearly", etc) belongs to the subscription, not to each price. Changing it doesn't touch the history: the past prices simply count as prices for the new period. That will most often render history incorrect (10 EUR per month is not the same as 10 EUR per quarter), but the user can manually adjust the numbers. A subscription that really switches to a different period would also need a new first date, so it's better tracked as a new subscription. It's such a rare case that I decided not to automate it to keep things simple.

A new subscription starts with only its current price and no history.

## Changing the Price

When the price of a subscription changes, the user chooses whether to keep the previous price in the history, from a given date, or to overwrite the price directly, for when it was just entered wrong. The history can also be edited by hand.

## Price Changes from Transactions

When a transaction linked to a subscription has a different amount than the subscription's price on the transaction's date, the app offers to update the subscription's price from that date, keeping the previous price in the history. Otherwise the subscription's price stays as it is. We do not offer to directly overwrite the subscription price at this case as there's no use case for this

## Active / Inactive

A subscription can be marked as **inactive** in settings, which stops it from being due and prevents new transactions from being assigned to it.
