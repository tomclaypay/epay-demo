"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { controlClass, Field, MethodPicker } from "@/components/order-form";
import { Timeline } from "@/components/timeline";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/contexts/language-context";
import { notifyBalanceChanged } from "@/hooks/use-balance";
import { usePoll } from "@/hooks/use-poll";
import { ApiError, apiService, errorKey } from "@/lib/api-service";
import { caretAfterFormat, formatNumber, formatUsd, parseVnd } from "@/lib/format";
import {
  CHAINS,
  checkAmount,
  limitsFor,
  USD_VND_RATE,
  vndToUsd,
  type Chain,
  type Method,
} from "@/lib/orders";

export default function DepositPage() {
  const { t } = useLanguage();
  const [method, setMethod] = useState<Method>("vietqr");

  return (
    <div className="max-w-xl">
      <h1 className="mb-5 text-2xl leading-tight font-semibold tracking-tight">
        {t("deposit")}
      </h1>
      <MethodPicker
        value={method}
        onChange={setMethod}
        vietqrNote={t("depositVietqrTime")}
        cryptoNote={t("depositCryptoTime")}
      />
      {/* Giữ form VietQR khi xem crypto để không mất số đã nhập. */}
      <div hidden={method !== "vietqr"}>
        <VietqrDeposit />
      </div>
      {method === "crypto" && <CryptoDeposit />}
    </div>
  );
}

function VietqrDeposit() {
  const { language, t } = useLanguage();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  // caret: số chữ số đứng trước con trỏ, để đặt lại sau khi thêm dấu phân cách.
  const [{ amount, caret }, setField] = useState({ amount: 0, caret: 0 });
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState("");

  const text = amount ? formatNumber(amount, language) : "";
  useLayoutEffect(() => {
    if (document.activeElement !== input.current) return;
    const position = caretAfterFormat(text, caret);
    input.current?.setSelectionRange(position, position);
  }, [text, caret, amount]);

  const { min, max, unit } = limitsFor("deposit", "vietqr");
  const invalid = amount ? checkAmount("deposit", "vietqr", amount) : null;
  const describe = (code: string) =>
    t(errorKey(code), {
      min: formatNumber(min, language),
      max: formatNumber(max, language),
      unit,
    });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!amount || invalid || submitting) return;
    setSubmitting(true);
    setFailure("");
    try {
      const order = await apiService.createDeposit({ method: "vietqr", amount });
      // Trình duyệt có thể chặn tab này, trang lệnh có nút mở lại.
      window.open(
        `${process.env.NEXT_PUBLIC_PAYMENT_URL}${order.hashId}`,
        "_blank",
        "noreferrer"
      );
      router.push(`/transactions/${encodeURIComponent(order.transactionId)}`);
    } catch (error) {
      setFailure(error instanceof ApiError ? error.code : "server");
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <Field
        id="amount"
        label={t("amount")}
        error={invalid ? describe(invalid) : undefined}
        hint={
          <>
            <span>
              <b>{t("receiveUsd", { usd: formatUsd(vndToUsd(amount), language) })}</b>
            </span>
            <span>
              {t("rateFree", { rate: formatNumber(USD_VND_RATE, language) })}
            </span>
          </>
        }
      >
        <div className="relative">
          <input
            ref={input}
            id="amount"
            inputMode="numeric"
            autoComplete="off"
            value={text}
            onChange={({ target: { value, selectionStart } }) =>
              setField({
                amount: parseVnd(value),
                caret: value
                  .slice(0, selectionStart ?? value.length)
                  .replace(/\D/g, "").length,
              })
            }
            aria-invalid={Boolean(invalid)}
            aria-describedby={invalid ? "amount-error" : undefined}
            className={`${controlClass} h-16 pr-18 text-[1.75rem] font-semibold tracking-tight`}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-lg text-muted-foreground"
          >
            VND
          </span>
        </div>
      </Field>
      {failure && (
        <p role="alert" className="mb-3 text-cancel">
          {describe(failure)}
        </p>
      )}
      <Button
        type="submit"
        disabled={!amount || Boolean(invalid) || submitting}
        className="h-12 w-full text-base font-semibold"
      >
        {t(submitting ? "creating" : "createDeposit")}
      </Button>
    </form>
  );
}

function CryptoDeposit() {
  const { t } = useLanguage();
  const router = useRouter();
  const [chain, setChain] = useState<Chain>("TRON");
  const [wallet, setWallet] = useState<{
    chain: Chain;
    address: string;
    qr: string;
    readyAt: string;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stale = false;
    setFailed(false);
    apiService
      .getWalletAddress(chain)
      .then((next) => {
        if (!stale)
          setWallet({ chain, ...next, readyAt: new Date().toISOString() });
      })
      .catch(() => {
        if (!stale) setFailed(true);
      });
    return () => {
      stale = true;
    };
  }, [chain, attempt]);

  // Lệnh nạp crypto chỉ xuất hiện khi callback về. Lần đầu ghi nhớ lệnh mới
  // nhất đang có, sau đó thấy lệnh khác nghĩa là tiền vừa về.
  const known = useRef<string | null | undefined>(undefined);
  usePoll(async () => {
    const { transactions } = await apiService.getTransactions({
      page: 1,
      limit: 1,
      type: "deposit",
      method: "crypto",
    });
    const newest = transactions[0]?.transactionId ?? null;
    if (known.current === undefined) known.current = newest;
    else if (newest && newest !== known.current) {
      known.current = newest;
      notifyBalanceChanged();
      router.push(`/transactions/${encodeURIComponent(newest)}`);
    }
  }, true);

  // Gửi nhầm mạng là mất tiền: chỉ hiện địa chỉ của đúng mạng đang chọn.
  const current = wallet?.chain === chain ? wallet : null;
  const chainLabel = CHAINS.find((c) => c.value === chain)!.label;

  const copy = async (address: string) => {
    try {
      await navigator.clipboard.writeText(address);
      toast.success(t("addressCopied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  };

  return (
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

      {current ? (
        <>
          <div className="mb-4.5 grid justify-items-center gap-5.5 text-center sm:grid-cols-[172px_1fr] sm:items-center sm:justify-items-start sm:text-left">
            <img
              src={current.qr}
              alt={t("qrAlt")}
              width={172}
              height={172}
              className="rounded-[0.625rem] border p-2"
            />
            <div className="min-w-0">
              <p className="mb-1.5 font-medium">{t("walletAddress")}</p>
              <p className="mb-3 text-base font-medium wrap-anywhere">
                {current.address}
              </p>
              <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11"
                  onClick={() => copy(current.address)}
                >
                  {t("copyAddress")}
                </Button>
                <Button asChild variant="outline" className="h-11">
                  <a href={current.qr} download={`epay-${chain}.png`}>
                    {t("downloadQr")}
                  </a>
                </Button>
              </div>
            </div>
          </div>
          <p className="mb-6.5 rounded-lg bg-waiting-bg px-4 py-3 text-waiting">
            {t("networkWarning", { chain: chainLabel })}
          </p>
          <Timeline
            steps={[
              { label: "stepAddressReady", state: "done", time: current.readyAt },
              { label: "stepWaitCoin", state: "now", note: "noteAutoUpdate" },
              { label: "stepCallback", state: "todo" },
              { label: "stepCredit", state: "todo" },
            ]}
          />
        </>
      ) : failed ? (
        <div role="alert">
          <p className="mb-4">{t("addressFailed")}</p>
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => setAttempt((n) => n + 1)}
          >
            {t("retry")}
          </Button>
        </div>
      ) : (
        <div role="status">
          <span className="sr-only">{t("addressLoading")}</span>
          <Skeleton className="mx-auto size-43 sm:mx-0" />
        </div>
      )}
    </>
  );
}
