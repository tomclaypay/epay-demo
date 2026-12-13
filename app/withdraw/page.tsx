"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  controlClass,
  Field,
  MethodPicker,
  useErrorText,
} from "@/components/order-form";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/language-context";
import { notifyBalanceChanged, useBalance } from "@/hooks/use-balance";
import { ApiError, apiService } from "@/lib/api-service";
import { formatNumber, formatVnd } from "@/lib/format";
import {
  addressMatchesChain,
  CHAINS,
  checkAmount,
  limitsFor,
  round2,
  usdToVnd,
  type Chain,
  type Method,
} from "@/lib/orders";

// Các lỗi này không cho biết ePay đã nhận lệnh hay chưa. Mời người dùng thử lại
// ngay thì có thể rút hai lần.
const UNSURE = ["gateway", "network", "server"];

export default function WithdrawPage() {
  const { language, t } = useLanguage();
  const router = useRouter();
  const balance = useBalance();

  const [method, setMethod] = useState<Method>("vietqr");
  const [amount, setAmount] = useState("");
  const [bank, setBank] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [chain, setChain] = useState<Chain>("TRON");
  const [address, setAddress] = useState("");
  const [addressLeft, setAddressLeft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState("");

  const [banks, setBanks] = useState<string[] | null>(null);
  const [banksFailed, setBanksFailed] = useState(false);
  const loadBanks = () => {
    setBanksFailed(false);
    apiService
      .getWithdrawalBanks()
      .then(setBanks)
      .catch(() => setBanksFailed(true));
  };
  useEffect(loadBanks, []);

  const isBank = method === "vietqr";
  const { min, max } = limitsFor("withdraw", method);
  const describe = useErrorText("withdraw", method);
  const invalid = amount
    ? checkAmount("withdraw", method, Number(amount), balance ?? undefined)
    : null;
  const badAddress =
    addressLeft && address && !addressMatchesChain(chain, address.trim());

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!amount || invalid || submitting) return;
    const missing = isBank
      ? !bank || !accountNumber.trim() || !accountName.trim()
      : !address.trim();
    if (missing) return setFailure("missingFields");
    if (!isBank && !addressMatchesChain(chain, address.trim()))
      return setAddressLeft(true);

    setSubmitting(true);
    setFailure("");
    try {
      const order = await apiService.createWithdraw({
        method,
        amount: Number(amount),
        ...(isBank
          ? {
              bankNameDest: bank,
              bankAccountNumberDest: accountNumber,
              bankAccountNameDest: accountName,
            }
          : { chainName: chain, walletAddress: address }),
      });
      notifyBalanceChanged();
      router.push(`/transactions/${encodeURIComponent(order.transactionId)}`);
    } catch (error) {
      setFailure(error instanceof ApiError ? error.code : "server");
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-xl">
      <h1 className="mb-5 text-2xl leading-tight font-semibold tracking-tight">
        {t("withdraw")}
      </h1>
      <MethodPicker
        value={method}
        onChange={(next) => {
          setMethod(next);
          setFailure("");
        }}
        vietqrNote={t("withdrawVietqrTime")}
        cryptoNote={t("withdrawCryptoTime")}
      />
      <form onSubmit={submit} noValidate>
        <Field
          id="amount"
          label={t("withdrawAmount")}
          error={invalid ? describe(invalid) : undefined}
          hint={
            <>
              {isBank && (
                <b>
                  {t("customerReceives", {
                    vnd: formatVnd(usdToVnd(round2(Number(amount))), language),
                  })}
                </b>
              )}
              <span>
                {t("withdrawRange", {
                  min: formatNumber(min, language),
                  max: formatNumber(max, language),
                })}
              </span>
            </>
          }
        >
          <div className="relative">
            <input
              id="amount"
              type="number"
              inputMode={isBank ? "decimal" : "numeric"}
              min={min}
              max={max}
              step={isBank ? "0.01" : "1"}
              autoComplete="off"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              // Lăn chuột trên ô số đang chọn sẽ đổi số tiền.
              onWheel={(event) => event.currentTarget.blur()}
              aria-invalid={Boolean(invalid)}
              aria-describedby={invalid ? "amount-error" : undefined}
              className={`${controlClass} h-16 [appearance:textfield] pr-18 text-[1.75rem] font-semibold tracking-tight [&::-webkit-inner-spin-button]:appearance-none`}
            />
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-lg text-muted-foreground"
            >
              USD
            </span>
          </div>
        </Field>

        {isBank ? (
          <>
            <Field id="bank" label={t("bank")}>
              {banksFailed ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <p className="text-cancel">{t("banksFailed")}</p>
                  <Button
                    id="bank"
                    type="button"
                    variant="outline"
                    className="h-11"
                    onClick={loadBanks}
                  >
                    {t("retry")}
                  </Button>
                </div>
              ) : (
                <select
                  id="bank"
                  value={bank}
                  onChange={(event) => setBank(event.target.value)}
                  disabled={!banks}
                  className={`${controlClass} disabled:text-muted-foreground`}
                >
                  <option value="" disabled>
                    {t(banks ? "selectBank" : "banksLoading")}
                  </option>
                  {banks?.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              )}
            </Field>
            <div className="grid gap-x-4 sm:grid-cols-2">
              <Field id="account-number" label={t("bankAccount")}>
                <input
                  id="account-number"
                  autoComplete="off"
                  value={accountNumber}
                  onChange={(event) => setAccountNumber(event.target.value)}
                  className={controlClass}
                />
              </Field>
              <Field id="account-name" label={t("accountHolder")}>
                <input
                  id="account-name"
                  autoComplete="off"
                  value={accountName}
                  onChange={(event) => setAccountName(event.target.value)}
                  className={controlClass}
                />
              </Field>
            </div>
          </>
        ) : (
          <>
            <Field id="chain" label={t("network")}>
              <select
                id="chain"
                value={chain}
                onChange={(event) => setChain(event.target.value as Chain)}
                className={controlClass}
              >
                {CHAINS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              id="address"
              label={t("walletAddress")}
              error={badAddress ? describe("badAddress") : undefined}
            >
              <input
                id="address"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                onBlur={() => setAddressLeft(true)}
                aria-invalid={Boolean(badAddress)}
                aria-describedby={badAddress ? "address-error" : undefined}
                className={controlClass}
              />
            </Field>
          </>
        )}

        {failure && (
          <p role="alert" className="mb-3 text-cancel">
            {UNSURE.includes(failure)
              ? t("errWithdrawUnsure")
              : describe(failure)}
          </p>
        )}
        <Button
          type="submit"
          disabled={!amount || Boolean(invalid) || submitting}
          className="h-12 w-full text-base font-semibold"
        >
          {t(submitting ? "creating" : "createWithdraw")}
        </Button>
      </form>
    </div>
  );
}
