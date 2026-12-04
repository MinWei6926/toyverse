const QR_IMAGE_ORIGIN = "https://img.vietqr.io/image";

export interface TransferPaymentInstructions {
  bankId: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  amountVND: number;
  orderCode: string;
  qrImageUrl: string;
}

export function getTransferAccount() {
  const bankId = process.env.TOYVERSE_TRANSFER_BANK_ID?.trim();
  const accountNumber = process.env.TOYVERSE_TRANSFER_ACCOUNT_NO?.trim();
  const accountName = process.env.TOYVERSE_TRANSFER_ACCOUNT_NAME?.trim();
  if (!bankId || !accountNumber || !accountName) return null;
  // VietQR accepts a NAPAS BIN or bank shorthand. Keep the value operator supplied.
  if (!/^[A-Za-z0-9-]{2,20}$/.test(bankId) || !/^\d{6,20}$/.test(accountNumber)) return null;
  return { bankId, bankName: bankId === "970415" || bankId.toUpperCase() === "ICB" ? "VietinBank" : bankId, accountNumber, accountName };
}

export function createTransferInstructions(order: { orderCode: string; total: number }): TransferPaymentInstructions | null {
  const account = getTransferAccount();
  if (!account || !Number.isSafeInteger(order.total) || order.total < 1) return null;
  const params = new URLSearchParams({
    amount: String(order.total),
    addInfo: order.orderCode,
    accountName: account.accountName,
  });
  const qrImageUrl = `${QR_IMAGE_ORIGIN}/${encodeURIComponent(account.bankId)}-${encodeURIComponent(account.accountNumber)}-qr_only.svg?${params.toString()}`;
  return { ...account, amountVND: order.total, orderCode: order.orderCode, qrImageUrl };
}
