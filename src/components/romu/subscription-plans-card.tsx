"use client";

import React from "react";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { useApiQuery } from "@/hooks/use-api-query";
import { settingsApi } from "@/lib/api/settings";
import { errorMessage } from "@/lib/api/errors";
import type { SubscriptionPlan } from "@/types/api";

// Settings → Subscription plans (S4). Read-only by decision B3: the values
// come from the backend's static plan config and the real prices are set in
// App Store Connect and Google Play Console, so there is no Save.

const PLAN_LABEL: Record<SubscriptionPlan["plan"], string> = { monthly: "Monthly", yearly: "Yearly" };
const PERIOD_LABEL: Record<SubscriptionPlan["period"], string> = { month: "per month", year: "per year" };

const formatPrice = (amount: number, currency: string) => {
  try {
    return new Intl.NumberFormat("en-IE", { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`; // unknown currency code
  }
};

// Looks like the design's input but can't be focused or edited.
function ReadOnlyValue({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      aria-readonly="true"
      className={cn(
        "bg-[#FAF8F5] border border-[#E2DDD5] rounded-xl px-3 py-2 text-sm font-bold text-stone-900 cursor-default select-text",
        className
      )}
    >
      {children}
    </div>
  );
}

function PlanSkeleton() {
  return (
    <div className="bg-[#FAF8F5] border border-[#EAE5DD] rounded-2xl p-4.5 space-y-3">
      <div className="h-3 w-16 rounded bg-stone-200/70 animate-pulse" />
      <div className="h-9 w-32 rounded-xl bg-stone-200/70 animate-pulse" />
      <div className="h-2.5 w-36 rounded bg-stone-200/70 animate-pulse" />
    </div>
  );
}

function PlanCard({ plan, currency }: { plan: SubscriptionPlan; currency: string }) {
  const highlighted = plan.period === "year";
  return (
    <div
      className={cn(
        "rounded-2xl p-4.5 space-y-2",
        highlighted ? "bg-white border-2 border-stone-800 shadow-2xs" : "bg-[#FAF8F5] border border-[#EAE5DD]"
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-stone-900">{PLAN_LABEL[plan.plan] ?? plan.plan}</span>
        {plan.savePercent != null && plan.savePercent > 0 && (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F9EDE4] text-[#B2533B]">
            SAVE {plan.savePercent}%
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        <ReadOnlyValue className={cn("min-w-32", highlighted && "bg-white")}>
          {formatPrice(plan.price, currency)}
        </ReadOnlyValue>
        <span className="text-xs text-stone-500">
          {PERIOD_LABEL[plan.period] ?? plan.period}
          {plan.pricePerMonth != null && (
            <>
              <span className="mx-1">·</span>
              {formatPrice(plan.pricePerMonth, currency)} / month
            </>
          )}
        </span>
      </div>

      <p className="text-[11px] text-stone-400 font-mono pt-1">
        Product ID <span className="text-stone-500">{plan.productId}</span>
      </p>
    </div>
  );
}

export function SubscriptionPlansCard() {
  const { data, error, refetch } = useApiQuery((signal) => settingsApi.getPlans(signal), []);

  return (
    <div className="md:col-span-5 bg-white rounded-2xl border border-[#EAE5DD] p-6 shadow-2xs space-y-5">
      <div>
        <h2 className="text-base font-bold text-stone-900 leading-tight">Subscription plans</h2>
        <p className="text-xs text-stone-400 mt-0.5">Prices shown on the paywall</p>
      </div>

      {!data && error ? (
        <div className="py-10 text-center space-y-2">
          <p className="text-sm text-stone-600">{errorMessage(error, "Couldn't load the subscription plans.")}</p>
          <button
            type="button"
            onClick={refetch}
            className="text-xs font-semibold text-[#D4704B] hover:text-[#b85b37] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : !data ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading subscription plans">
          <PlanSkeleton />
          <PlanSkeleton />
          <div className="h-12 rounded-xl bg-stone-100 animate-pulse" />
        </div>
      ) : (
        <div className="space-y-4">
          {data.plans.map((plan) => (
            <PlanCard key={plan.plan} plan={plan} currency={data.currency} />
          ))}

          <div className="space-y-1.5 pt-1">
            <span className="text-xs font-bold text-stone-900 block">Free trial</span>
            <div className="flex items-center gap-3">
              <ReadOnlyValue className="min-w-32 text-xs font-semibold text-stone-800">
                {data.trialDays > 0 ? `${data.trialDays} ${data.trialDays === 1 ? "day" : "days"}` : "None"}
              </ReadOnlyValue>
              <span className="text-xs text-stone-500">Applies to both plans.</span>
            </div>
          </div>

          <div className="bg-[#FEF7E8] border border-[#FCE3B4] rounded-xl p-3 flex items-start gap-2.5 text-xs text-[#7A4E15]">
            <Info className="size-4 shrink-0 text-[#9E641B] mt-0.5" />
            <p className="leading-snug">
              Read-only. Plans are managed in App Store Connect, Google Play Console and the backend config.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
