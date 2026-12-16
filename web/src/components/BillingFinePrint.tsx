import { SITE_EMBED } from "../lib/embed";

interface Props {
  annualPrice?: number;
  className?: string;
  /** One-line summary for mobile — full terms on the legal page. */
  compact?: boolean;
}

function legalPage(page: string) {
  return SITE_EMBED ? `/terminal/?page=${page}` : `/?page=${page}`;
}

export function BillingFinePrint({
  annualPrice: _annualPrice,
  className = "",
  compact = false,
}: Props) {
  if (compact) {
    return (
      <p className={`billing-fine-print billing-fine-print-compact ${className}`.trim()}>
        Monthly plans cancel anytime at the end of the paid period.{" "}
        <a href={legalPage("terms")} className="disclaimer-more-link">
          Billing terms
        </a>
      </p>
    );
  }

  return (
    <p className={`billing-fine-print ${className}`.trim()}>
      New subscriptions are monthly. Cancellation takes effect at the end of the current billing
      period. Existing annual subscriptions retain their original billing terms. Manage your
      subscription and review its price and renewal date in Account.
    </p>
  );
}
