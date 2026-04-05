export const formatPreviewResponse = (invoice: any) => {
  let credit = 0;
  let prorationCharge = 0;
  let nextBillingAmount = 0;
  let planName = "";

  invoice.lines.data.forEach((item: any) => {
    const amount = item.amount / 100;

    const isProration =
      item.proration === true ||
      item.subscription_item_details?.proration === true ||
      item.parent?.subscription_item_details?.proration === true ||
      (item.description && (item.description.includes('Unused') || item.description.includes('Remaining')));

    // 🔻 CREDIT (negative)
    if (isProration && amount < 0) {
      credit += Math.abs(amount);
    }

    // 🔺 PRORATION CHARGE (positive)
    else if (isProration && amount > 0) {
      prorationCharge += amount;
    }

    // 🔮 FUTURE BILLING (not proration)
    else if (!isProration) {
      nextBillingAmount += amount;

      // extract plan name
      if (!planName && item.description) {
        planName = item.description;
      }
    }
  });

  const netCredit = credit - prorationCharge;

  return {
    payNow: Math.max(0, invoice.amount_due / 100), // 🔥 always trust this
    currency: invoice.currency.toUpperCase(),
    credit: Number(netCredit > 0 ? netCredit.toFixed(2) : 0),
    prorationCharge: Number(prorationCharge.toFixed(2)),
    nextBillingAmount: Number(nextBillingAmount.toFixed(2)),
    nextBillingDate: new Date(invoice.period_end * 1000),
    planName,
  };
};