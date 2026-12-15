"use client";

import type { ReactNode } from "react";
import { useLanguage } from "@/contexts/language-context";
import { errorKey } from "@/lib/api-service";
import { formatNumber } from "@/lib/format";
import { limitsFor, type Method, type OrderType } from "@/lib/orders";
import { cn } from "@/lib/utils";

/** Ô nhập và danh sách gốc của trình duyệt. Chữ 16px để iOS không tự phóng to. */
export const controlClass =
  "h-12 w-full min-w-0 rounded-lg border border-input bg-background px-3.5 text-base outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/25 aria-invalid:border-cancel aria-invalid:focus-visible:ring-cancel/25";

/** Đổi mã lỗi thành câu, điền sẵn hạn mức của loại lệnh. */
export function useErrorText(type: OrderType, method: Method) {
  const { language, t } = useLanguage();
  const { min, max, unit } = limitsFor(type, method);
  return (code: string) =>
    t(errorKey(code), {
      min: formatNumber(min, language),
      max: formatNumber(max, language),
      unit,
    });
}

export function MethodPicker({
  value,
  onChange,
  vietqrNote,
  cryptoNote,
}: {
  value: Method;
  onChange: (method: Method) => void;
  vietqrNote: string;
  cryptoNote: string;
}) {
  const { t } = useLanguage();
  const options = [
    { method: "vietqr", name: "VietQR", note: vietqrNote },
    { method: "crypto", name: "Crypto", note: cryptoNote },
  ] as const;

  return (
    <fieldset className="mb-6.5">
      <legend className="sr-only">{t("paymentMethod")}</legend>
      <div className="grid grid-cols-2 overflow-hidden rounded-[0.625rem] border border-input">
        {options.map(({ method, name, note }) => (
          <label
            key={method}
            className="relative cursor-pointer border-input px-3.5 py-3 first:border-r hover:bg-muted has-checked:bg-accent has-checked:after:absolute has-checked:after:inset-x-0 has-checked:after:bottom-0 has-checked:after:h-[3px] has-checked:after:bg-linear-to-r has-checked:after:from-brand-cyan has-checked:after:to-brand-blue has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ring sm:px-4.5 sm:py-3.5"
          >
            <input
              type="radio"
              name="method"
              value={method}
              checked={value === method}
              onChange={() => onChange(method)}
              className="sr-only"
            />
            <span className="block text-base font-semibold">{name}</span>
            <span className="text-sm text-muted-foreground">{note}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Ô nhập bên trong cần id và, khi có lỗi, aria-describedby={`${id}-error`}. */
export function Field({
  id,
  label,
  hint,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("mb-5", className)}>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-cancel">
          {error}
        </p>
      ) : (
        hint && (
          <div className="mt-1.5 flex flex-wrap justify-between gap-x-4 gap-y-0.5 text-sm text-muted-foreground [&_b]:font-semibold [&_b]:text-foreground">
            {hint}
          </div>
        )
      )}
    </div>
  );
}
