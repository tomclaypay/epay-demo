"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowDownToLine, ArrowUpFromLine, History } from "lucide-react";
import { useLanguage } from "@/contexts/language-context";
import { useBalance } from "@/hooks/use-balance";
import { formatUsd } from "@/lib/format";

const NAV = [
  { href: "/deposit", label: "deposit", icon: ArrowDownToLine },
  { href: "/withdraw", label: "withdraw", icon: ArrowUpFromLine },
  { href: "/transactions", label: "navHistory", icon: History },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { language, setLanguage, t } = useLanguage();
  const balance = useBalance();
  const pathname = usePathname();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-14 items-center gap-2 border-b px-4 sm:gap-3 md:h-16 md:gap-5 md:px-7">
        {/* Đủ logo, nhãn và số dư 8 chữ số cần 500px; hẹp hơn chỉ hiện phần VA. */}
        <Link
          href="/deposit"
          aria-label="VASpeedpay demo"
          className="flex h-11 shrink-0 items-center gap-2"
        >
          <img
            src="/brand/vaspeedpay-mark.png"
            alt=""
            width={51}
            height={28}
            className="h-7 w-auto min-[500px]:hidden"
          />
          <img
            src="/brand/vaspeedpay-logo.png"
            alt=""
            width={155}
            height={28}
            className="hidden h-7 w-auto min-[500px]:block"
          />
          <span className="text-sm text-muted-foreground max-[500px]:hidden">
            demo
          </span>
        </Link>
        <p className="ml-auto text-right text-sm leading-tight md:text-base">
          <span className="whitespace-nowrap max-[500px]:sr-only">
            {t("balanceLabel")}
          </span>{" "}
          <b className="font-semibold">
            {balance === null ? "…" : formatUsd(balance, language)}
          </b>
        </p>
        <button
          type="button"
          onClick={() => setLanguage(language === "vi" ? "en" : "vi")}
          aria-label={t("switchLanguage")}
          className="h-11 min-w-11 cursor-pointer rounded-lg border px-2.5 text-sm hover:bg-muted lg:h-9"
        >
          {language.toUpperCase()}
        </button>
      </header>

      <div className="flex flex-1">
        {/* Dưới 768px là thanh cạnh dưới (thấp lại khi xoay ngang), từ 768px là cột trái. */}
        <nav
          aria-label={t("mainMenu")}
          className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-3 border-t bg-background pb-[env(safe-area-inset-bottom)] md:static md:flex md:w-54 md:shrink-0 md:flex-col md:gap-1 md:border-t-0 md:border-r md:px-3 md:py-4.5"
        >
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname.startsWith(href) ? "page" : undefined}
              className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg text-xs hover:bg-muted [@media(max-height:500px)]:min-h-11 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:gap-2 aria-[current]:font-semibold aria-[current]:text-primary md:min-h-11 md:flex-row md:justify-start md:gap-3 md:px-3.5 md:text-[0.9375rem] md:aria-[current]:bg-accent"
            >
              <Icon className="size-4.5 shrink-0" aria-hidden />
              {t(label)}
            </Link>
          ))}
        </nav>
        <main className="min-w-0 flex-1 *:mx-auto px-4.5 pt-5.5 pb-28 md:px-9 md:pt-7.5 md:pb-10">
          {children}
        </main>
      </div>
    </div>
  );
}
