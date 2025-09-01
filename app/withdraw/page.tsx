"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowLeftIcon, CreditCardIcon, CoinsIcon } from "lucide-react";
import { Header } from "@/components/header";
import { Sidebar } from "@/components/sidebar";
import { useLanguage } from "@/contexts/language-context";
import { apiService } from "@/lib/api-service";
import { TransactionSuccessModal } from "@/components/transaction-success-modal";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { epayAPI } from "@/lib/epay-api";
import { set } from "date-fns";

export default function WithdrawPage() {
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [selectedCrypto, setSelectedCrypto] = useState("TRON");
  const [amount, setAmount] = useState("");
  const [vndAmount, setVndAmount] = useState("");
  const [address, setAddress] = useState("");
  const [bankNameDest, setBankNameDest] = useState("");
  const [bankAccountNumberDest, setBankAccountNumberDest] = useState("");
  const [bankAccountNameDest, setBankAccountNameDest] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [successTransaction, setSuccessTransaction] = useState<any>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [banks, setBanks] = useState([]);

  const { t } = useLanguage();
  const router = useRouter();

  useEffect(() => {
    const fetchWithdrawalBanks = async () => {
      try {
        const withdrawalBanks = await epayAPI.getWithdrawalBanks();
        if (withdrawalBanks && withdrawalBanks.withdrawalBanks.length > 0) {
          setBanks(withdrawalBanks.withdrawalBanks);
          setBankNameDest(withdrawalBanks.withdrawalBanks[0]);
        }
      } catch (error) {
        console.error("Error fetching withdrawal banks:", error);
      }
    };
    fetchWithdrawalBanks();
  }, []);

  const withdrawOptions = [
    {
      id: "vietqr",
      name: "VietQR Bank",
      icon: CreditCardIcon,
      description: t("withdrawViaBankTransfer"),
      processingTime: "1 - 3 " + t("workingDays"),
      fee: t("free"),
      limits: "50 - 50,000 USD",
    },
    {
      id: "crypto",
      name: "Crypto",
      icon: CoinsIcon,
      description: t("withdrawViaCrypto"),
      processingTime: "10 - 60 " + t("minutes"),
      fee: t("free"),
      limits: "20 - 100,000 USD",
    },
  ];

  const cryptoOptions = [
    { value: "BSC", label: "BNB Smart Chain (BEP20)" },
    { value: "TRON", label: "Tron (TRC20)" },
    { value: "ETHEREUM", label: "Ethereum (ERC20)" },
  ];

  const handleOptionSelect = (optionId: string) => {
    setSelectedOption(optionId);
  };

  const handleBack = () => {
    setSelectedOption(null);
    setAmount("");
    setSelectedCrypto("");
    setAddress("");
    setShowSuccessModal(false);
  };

  const onSubmit = async () => {
    setIsLoading(true);
    try {
      if (selectedOption === "vietqr") {
        if (!amount || Number(amount) <= 0) {
          toast.warning(t("enterWithdrawalAmount"));
          setIsLoading(false);
          return;
        }

        if (!bankNameDest || !bankAccountNumberDest || !bankAccountNameDest) {
          toast.warning(t("enterAllBankDetails"));
          setIsLoading(false);
          return;
        }

        // Handle VietQR withdrawal
        await apiService.createWithdraw({
          method: selectedOption || "vietqr",
          amount: Number(amount),
          bankAccountNameDest,
          bankAccountNumberDest,
          bankNameDest,
        });
      } else {
        // Handle crypto withdrawal
        if (!amount || Number(amount) <= 0) {
          toast.warning(t("enterWithdrawalAmount"));
          setIsLoading(false);
          return;
        }

        if (!address) {
          toast.warning(t("enterCryptoAddress"));
          setIsLoading(false);
          return;
        }

        await apiService.createWithdraw({
          method: selectedOption || "crypto",
          amount: Number(amount),
          walletAddress: address,
          chainName: selectedCrypto,
        });
      }
      setSuccessTransaction({
        method: selectedOption,
        amount: Number(amount),
        walletAddress: address,
        chainName: selectedCrypto,
        type: "withdraw",
      });
      setShowSuccessModal(true);
      setAmount("");
      setSelectedCrypto("TRON");
      setAddress("");
      setSelectedOption(null);
      setIsLoading(false);
    } catch (error) {
      console.error(error);
    }
  };

  const handleCloseSuccessModal = () => {
    setShowSuccessModal(false);
    setSuccessTransaction(null);
  };

  const handleViewHistory = () => {
    router.push("/transactions");
  };

  const renderWithdrawForm = () => {
    const option = withdrawOptions.find((opt) => opt.id === selectedOption);
    if (!option) return null;

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4 mb-6">
          <Button variant="ghost" size="sm" onClick={handleBack}>
            <ArrowLeftIcon className="h-4 w-4 mr-2" />
            {t("backToOptions")}
          </Button>
          <div className="flex items-center gap-3">
            <option.icon className="h-6 w-6 text-primary" />
            <h2 className="text-xl font-semibold">{option.name}</h2>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t("withdrawInfo")}</CardTitle>
            <CardDescription>
              {t("processingTime")}: {option.processingTime} • {t("fee")}:{" "}
              {option.fee} • {t("limits")}: {option.limits}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedOption === "crypto" && (
              <div className="space-y-2">
                <Label htmlFor="crypto-select">
                  {t("network")} <span className="text-rose-500">(*)</span>
                </Label>
                <Select
                  value={selectedCrypto}
                  onValueChange={setSelectedCrypto}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("selectNetwork")} />
                  </SelectTrigger>
                  <SelectContent>
                    {cryptoOptions.map((crypto) => (
                      <SelectItem key={crypto.value} value={crypto.value}>
                        {crypto.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="amount">
                {t("withdrawAmount")} <span className="text-rose-500">(*)</span>
              </Label>
              <Input
                id="amount"
                type="number"
                placeholder={
                  selectedOption === "crypto"
                    ? t("enterCryptoAmount")
                    : t("enterVNDAmount")
                }
                value={amount}
                onChange={(e) => {
                  const value = e.target.value;
                  setAmount(value);
                  if (selectedOption === "vietqr") {
                    const vndAmount = Number(value) * 23000;
                    setVndAmount(vndAmount.toFixed(0));
                  }
                }}
              />
            </div>

            {selectedOption === "vietqr" && (
              <div className="space-y-2">
                <Label htmlFor="amount">
                  {t("withdrawAmount")} VND{" "}
                  <span className="text-rose-500">(*)</span>
                </Label>
                <Input
                  id="amount"
                  type="number"
                  placeholder={t("enterVNDAmount")}
                  value={vndAmount}
                  disabled
                />
              </div>
            )}

            {selectedOption === "crypto" ? (
              <div className="space-y-2">
                <Label htmlFor="address">
                  {t("walletAddress")}{" "}
                  <span className="text-rose-500">(*)</span>
                </Label>
                <Input
                  id="address"
                  placeholder={t("enterCryptoAddress")}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="bank">
                    {t("bank")} <span className="text-rose-500">(*)</span>
                  </Label>
                  <Select value={bankNameDest} onValueChange={setBankNameDest}>
                    <SelectTrigger>
                      <SelectValue placeholder={t("selectBank")} />
                    </SelectTrigger>
                    <SelectContent>
                      {banks.map((bank: any) => (
                        <SelectItem key={bank} value={bank}>
                          {bank}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="account-number">
                    {t("bankAccount")}{" "}
                    <span className="text-rose-500">(*)</span>
                  </Label>
                  <Input
                    id="account-number"
                    placeholder={t("enterBankAccount")}
                    value={bankAccountNumberDest}
                    onChange={(e) => setBankAccountNumberDest(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="account-name">
                    {t("accountHolder")}{" "}
                    <span className="text-rose-500">(*)</span>
                  </Label>
                  <Input
                    id="account-name"
                    placeholder={t("enterAccountHolder")}
                    value={bankAccountNameDest}
                    onChange={(e) => setBankAccountNameDest(e.target.value)}
                  />
                </div>
              </>
            )}

            <Button
              disabled={isLoading}
              onClick={onSubmit}
              className="w-full"
              size="lg"
            >
              {isLoading && (
                <div className="animate-spin rounded-full h-2 w-2 border-b-2"></div>
              )}
              {t("confirmWithdraw")}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  };

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <Header />
        <main className="flex-1 p-6">
          {!selectedOption ? (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold mb-2">
                  {t("withdrawTitle")}
                </h1>
                <p className="text-muted-foreground">
                  {t("selectWithdrawMethod")}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {withdrawOptions.map((option) => (
                  <Card
                    key={option.id}
                    className="cursor-pointer hover:shadow-md transition-shadow border-2 hover:border-primary/50"
                    onClick={() => handleOptionSelect(option.id)}
                  >
                    <CardHeader>
                      <div className="flex items-center gap-3">
                        <option.icon className="h-8 w-8 text-primary" />
                        <div>
                          <CardTitle className="text-lg">
                            {option.name}
                          </CardTitle>
                          <CardDescription>
                            {option.description}
                          </CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            {t("processingTime")}:
                          </span>
                          <span>{option.processingTime}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            {t("fee")}:
                          </span>
                          <span className="text-orange-600">{option.fee}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            {t("limits")}:
                          </span>
                          <span>{option.limits}</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ) : (
            renderWithdrawForm()
          )}
        </main>
      </div>
      <TransactionSuccessModal
        isOpen={showSuccessModal}
        onClose={handleCloseSuccessModal}
        transaction={successTransaction}
        onViewHistory={handleViewHistory}
        onBack={handleBack}
      />
    </div>
  );
}
