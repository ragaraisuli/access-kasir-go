"use client";

import Image from "next/image";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  checkoutSale,
  previewCheckoutSale,
  searchPosMembers,
} from "@/app/actions/pos";
import type {
  CheckoutInput,
  CheckoutPreview,
  CheckoutReceipt,
  PosMember,
  PosCategory,
  PosProduct,
  PosPromo,
} from "@/lib/pos-types";

const fieldClassName =
  "min-h-12 w-full rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-base text-[#5C0012] outline-none focus:border-[#5C0012] focus:ring-2 focus:ring-[#5C0012]/15";

const buttonClassName =
  "inline-flex min-h-12 items-center justify-center rounded-xl bg-[#5C0012] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#720018] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-50";

const paymentLabels: Record<CheckoutInput["paymentMethod"], string> = {
  cash: "Tunai",
  qris: "QRIS",
  transfer: "Transfer / Debit",
  debt: "Belum lunas / Utang",
};

type CartLine = {
  product: PosProduct;
  quantity: number;
};

type CheckoutPricingRequest = Pick<
  CheckoutInput,
  | "items"
  | "paymentMethod"
  | "promoId"
  | "promoCode"
  | "memberId"
  | "pointsToRedeem"
>;

type PosTerminalProps = {
  categories: PosCategory[];
  products: PosProduct[];
  activePromos: PosPromo[];
};

function formatRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID").format(amount);
}

function parseCurrency(value: string) {
  const digits = value.replace(/\D/g, "");
  const number = Number(digits || 0);
  return Number.isSafeInteger(number) ? number : 0;
}

function subscribeToOrigin(onStoreChange: () => void) {
  window.addEventListener("popstate", onStoreChange);
  return () => window.removeEventListener("popstate", onStoreChange);
}

function getBrowserOrigin() {
  return window.location.origin;
}

function getServerOrigin() {
  return "";
}

function createFeedbackUrl(origin: string, token: string) {
  return new URL(`/feedback/${encodeURIComponent(token)}`, origin).toString();
}

function CurrencyInput({
  disabled = false,
  label,
  onChange,
  value,
}: {
  disabled?: boolean;
  label: string;
  onChange: (value: number) => void;
  value: number;
}) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <span className="mt-2 flex min-h-12 items-center rounded-xl border border-[#5C0012]/20 bg-white focus-within:border-[#5C0012] focus-within:ring-2 focus-within:ring-[#5C0012]/15">
        <span className="pl-4 text-sm text-[#5C0012]/60">Rp</span>
        <input
          className="min-w-0 flex-1 bg-transparent px-3 py-3 text-base outline-none"
          inputMode="numeric"
          disabled={disabled}
          value={value > 0 ? formatRupiah(value) : ""}
          onChange={(event) => onChange(parseCurrency(event.currentTarget.value))}
          aria-label={label}
        />
      </span>
    </label>
  );
}

function ReceiptDialog({
  receipt,
  onClose,
}: {
  receipt: CheckoutReceipt;
  onClose: () => void;
}) {
  const createdAt = new Date(receipt.createdAt);
  const [copyToPrint, setCopyToPrint] = useState<"customer" | "store">(
    "customer"
  );
  const [printStage, setPrintStage] = useState<
    "ready" | "customer-printed" | "store-printed"
  >("ready");
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState(false);
  const origin = useSyncExternalStore(
    subscribeToOrigin,
    getBrowserOrigin,
    getServerOrigin
  );
  const feedbackUrl =
    origin && receipt.store.publicFeedbackToken
      ? createFeedbackUrl(origin, receipt.store.publicFeedbackToken)
      : null;

  function printCopy(copy: "customer" | "store") {
    setCopyToPrint(copy);
    setPrinting(true);
    setPrintError(false);

    window.requestAnimationFrame(() => {
      try {
        window.print();
        setPrintStage(
          copy === "customer" ? "customer-printed" : "store-printed"
        );
      } catch {
        setPrintError(true);
      } finally {
        setPrinting(false);
      }
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#220008]/45 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="presentation"
    >
      <section
        aria-labelledby="receipt-heading"
        aria-modal="true"
        className="receipt-print max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-[#F5F2ED] p-5 shadow-2xl sm:max-w-md sm:rounded-3xl sm:p-7"
        role="dialog"
      >
        <header className="text-center">
          {receipt.store.logoUrl ? (
            <Image
              src={receipt.store.logoUrl}
              alt={`Logo ${receipt.store.name}`}
              width={88}
              height={88}
              loading="eager"
              className="mx-auto mb-2 h-16 w-16 object-contain"
            />
          ) : null}
          <h2 className="text-lg font-bold">{receipt.store.name}</h2>
          {receipt.store.address ? (
            <p className="mt-1 whitespace-pre-line text-xs text-[#5C0012]/70">
              {receipt.store.address}
            </p>
          ) : null}
          {receipt.store.phone ? (
            <p className="mt-1 text-xs text-[#5C0012]/70">
              {receipt.store.phone}
            </p>
          ) : null}
          <p className="mt-3 border-y border-dashed border-[#5C0012]/25 py-2 text-xs font-bold uppercase tracking-wide">
            {copyToPrint === "customer"
              ? "Rangkap Pelanggan"
              : "Rangkap Rekapan Toko"}
          </p>
        </header>

        <div className="text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-100 text-xl text-emerald-800">
            ✓
          </div>
          <h2 id="receipt-heading" className="mt-3 text-xl font-bold">
            Transaksi berhasil
          </h2>
          <p className="mt-1 text-sm text-[#5C0012]/65">
            Struk transaksi Anda
          </p>
        </div>

        <div className="mt-5 border-y border-dashed border-[#5C0012]/25 py-4 text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-[#5C0012]/65">Kode</span>
            <strong>{receipt.shortCode}</strong>
          </div>
          <div className="mt-2 flex justify-between gap-3">
            <span className="text-[#5C0012]/65">Waktu</span>
            <span>{createdAt.toLocaleString("id-ID")}</span>
          </div>
          <div className="mt-2 flex justify-between gap-3">
            <span className="text-[#5C0012]/65">Kasir</span>
            <span>{receipt.cashierName}</span>
          </div>
          <div className="mt-2 flex justify-between gap-3">
            <span className="text-[#5C0012]/65">Pembayaran</span>
            <span>
              {receipt.status === "unpaid"
                ? "Belum lunas / Utang"
                : paymentLabels[receipt.paymentMethod]}
            </span>
          </div>
          {receipt.debtCustomerName ? (
            <div className="mt-2 flex justify-between gap-3">
              <span className="text-[#5C0012]/65">Pelanggan</span>
              <span>{receipt.debtCustomerName}</span>
            </div>
          ) : null}
        </div>

        <ul className="space-y-3 py-4 text-sm">
          {receipt.items.map((item, index) => (
            <li
              key={`${item.productName}-${index}`}
              className="flex justify-between gap-3"
            >
              <span className="min-w-0">
                {item.productName}
                <span className="block text-xs text-[#5C0012]/60">
                  {item.quantity} × Rp{formatRupiah(item.unitPrice)}
                </span>
              </span>
              <strong className="shrink-0">
                Rp{formatRupiah(item.lineTotal)}
              </strong>
            </li>
          ))}
        </ul>

        <div className="space-y-2 border-t border-dashed border-[#5C0012]/25 pt-4 text-sm">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>Rp{formatRupiah(receipt.subtotal)}</span>
          </div>
          {receipt.promoDiscount > 0 ? (
            <div className="flex justify-between">
              <span>Diskon promo</span>
              <span>- Rp{formatRupiah(receipt.promoDiscount)}</span>
            </div>
          ) : null}
          {receipt.pointsDiscount > 0 ? (
            <div className="flex justify-between">
              <span>Tukar {receipt.pointsRedeemed} poin</span>
              <span>- Rp{formatRupiah(receipt.pointsDiscount)}</span>
            </div>
          ) : null}
          <div className="flex justify-between text-base font-bold">
            <span>{receipt.status === "unpaid" ? "Total utang" : "Total"}</span>
            <span>Rp{formatRupiah(receipt.totalAmount)}</span>
          </div>
          {receipt.pointsEarned > 0 ? (
            <div className="flex justify-between text-emerald-800">
              <span>Poin didapat</span>
              <span>{receipt.pointsEarned} poin</span>
            </div>
          ) : null}
          {receipt.paymentMethod === "cash" ? (
            <>
              <div className="flex justify-between">
                <span>Uang diterima</span>
                <span>Rp{formatRupiah(receipt.cashReceived)}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>Kembalian</span>
                <span>Rp{formatRupiah(receipt.cashChange)}</span>
              </div>
            </>
          ) : null}
        </div>

        <div className="mt-5 border-t border-dashed border-[#5C0012]/25 pt-4 text-center">
          {feedbackUrl ? (
            <>
              <p className="text-sm font-semibold">Kritik & saran</p>
              <p className="mt-1 text-xs text-[#5C0012]/65">
                Pindai QR untuk berbagi masukan tentang toko kami.
              </p>
              <div className="mx-auto mt-3 w-fit bg-white p-2">
                <QRCodeSVG
                  value={feedbackUrl}
                  size={160}
                  level="M"
                  includeMargin
                  title="QR kritik dan saran toko"
                />
              </div>
            </>
          ) : (
            <p className="text-xs text-[#5C0012]/65">
              QR kritik dan saran belum tersedia.
            </p>
          )}
          <p className="mt-3 text-xs font-semibold">Terima kasih atas kunjungan Anda.</p>
        </div>

        {printStage !== "ready" ? (
          <p
            role="status"
            aria-live="polite"
            className="receipt-print-actions mt-4 text-center text-sm font-medium"
          >
            {printStage === "customer-printed"
              ? "Rangkap Pelanggan telah dicetak. Lanjut untuk mencetak salinan toko."
              : "Rangkap Rekapan Toko telah dicetak."}
          </p>
        ) : null}
        {printError ? (
          <p role="alert" className="receipt-print-actions mt-3 text-center text-sm text-red-800">
            Dialog cetak tidak dapat dibuka. Silakan coba lagi.
          </p>
        ) : null}

        <div className="receipt-print-actions mt-6 flex flex-col gap-2 sm:flex-row">
          {printStage === "ready" ? (
            <button
              type="button"
              onClick={() => printCopy("customer")}
              disabled={printing}
              className={`${buttonClassName} flex-1`}
            >
              Cetak struk
            </button>
          ) : printStage === "customer-printed" ? (
            <button
              type="button"
              onClick={() => printCopy("store")}
              disabled={printing}
              className={`${buttonClassName} flex-1`}
            >
              Lanjut
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-sm font-semibold text-[#5C0012] transition-colors hover:bg-[#5C0012]/5"
          >
            Tutup
          </button>
        </div>
      </section>
    </div>
  );
}

export function PosTerminal({
  categories,
  products,
  activePromos,
}: PosTerminalProps) {
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] =
    useState<CheckoutInput["paymentMethod"]>("cash");
  const [selectedPromoId, setSelectedPromoId] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [memberOptions, setMemberOptions] = useState<PosMember[]>([]);
  const [selectedMember, setSelectedMember] = useState<PosMember | null>(null);
  const [memberLookupPending, setMemberLookupPending] = useState(false);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [checkoutPricingState, setCheckoutPricingState] = useState<{
    request: CheckoutPricingRequest;
    revision: number;
    pricing: CheckoutPreview;
  } | null>(null);
  const [pricingRevision, setPricingRevision] = useState(0);
  const [pricingPendingState, setPricingPendingState] = useState<{
    request: CheckoutPricingRequest;
    revision: number;
  } | null>(null);
  const [priceOverrides, setPriceOverrides] = useState<Record<number, number>>(
    {}
  );
  const [cashReceived, setCashReceived] = useState(0);
  const [debtCustomerName, setDebtCustomerName] = useState("");
  const [debtCustomerPhone, setDebtCustomerPhone] = useState("");
  const [debtCustomerNote, setDebtCustomerNote] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<CheckoutReceipt | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID()
  );
  const [isOnline, setIsOnline] = useState<boolean | null>(null);

  useEffect(() => {
    const updateStatus = () => setIsOnline(navigator.onLine);
    updateStatus();
    window.addEventListener("online", updateStatus);
    window.addEventListener("offline", updateStatus);
    return () => {
      window.removeEventListener("online", updateStatus);
      window.removeEventListener("offline", updateStatus);
    };
  }, []);

  const pricingRequest = useMemo<CheckoutPricingRequest>(
    () => ({
      items: cart.map((line) => ({
        productId: line.product.id,
        quantity: line.quantity,
      })),
      paymentMethod,
      promoId: selectedPromoId ? Number(selectedPromoId) : null,
      promoCode,
      memberId: selectedMember?.id ?? null,
      pointsToRedeem,
    }),
    [
      cart,
      paymentMethod,
      pointsToRedeem,
      promoCode,
      selectedMember?.id,
      selectedPromoId,
    ]
  );
  const checkoutPricing =
    checkoutPricingState?.request === pricingRequest &&
    checkoutPricingState.revision === pricingRevision
      ? checkoutPricingState.pricing
      : null;
  const pricingPending =
    isOnline !== false &&
    pricingPendingState?.request === pricingRequest &&
    pricingPendingState.revision === pricingRevision;

  useEffect(() => {
    let cancelled = false;

    if (pricingRequest.items.length === 0 || isOnline === false) {
      return;
    }

    const timeout = window.setTimeout(async () => {
      if (cancelled) {
        return;
      }

      setPricingPendingState({
        request: pricingRequest,
        revision: pricingRevision,
      });
      try {
        const result = await previewCheckoutSale(pricingRequest);
        if (cancelled) {
          return;
        }

        if (!result.success) {
          setCheckoutPricingState(null);
          setMessage(result.message);
          return;
        }

        setPriceOverrides((current) => {
          const next = { ...current };
          for (const product of result.pricing.productPrices) {
            next[product.productId] = product.sellPrice;
          }
          return next;
        });
        setCheckoutPricingState({
          request: pricingRequest,
          revision: pricingRevision,
          pricing: result.pricing,
        });
      } catch {
        if (!cancelled) {
          setCheckoutPricingState(null);
          setMessage("Harga belum dapat diperbarui. Periksa koneksi, lalu coba lagi.");
        }
      } finally {
        if (!cancelled) {
          setPricingPendingState((current) =>
            current?.request === pricingRequest &&
            current.revision === pricingRevision
              ? null
              : current
          );
        }
      }
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [isOnline, pricingRequest, pricingRevision]);

  const visibleProducts = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("id-ID");

    return products.filter((product) => {
      const matchesCategory =
        categoryId === "" || product.categoryId === Number(categoryId);
      const matchesSearch =
        normalizedSearch === "" ||
        [product.name, product.sku ?? "", product.barcode ?? ""].some((value) =>
          value.toLocaleLowerCase("id-ID").includes(normalizedSearch)
        );

      return matchesCategory && matchesSearch;
    });
  }, [categoryId, products, search]);

  function getSellPrice(product: PosProduct) {
    return priceOverrides[product.id] ?? product.sellPrice;
  }

  const cartSubtotal = cart.reduce(
    (sum, line) => sum + getSellPrice(line.product) * line.quantity,
    0
  );
  const subtotal = checkoutPricing?.subtotal ?? cartSubtotal;
  const promoDiscount = checkoutPricing?.promoDiscount ?? 0;
  const pointsDiscount = checkoutPricing?.pointsDiscount ?? 0;
  const total =
    checkoutPricing?.totalAmount ??
    Math.max(0, subtotal - promoDiscount - pointsDiscount);
  const change = Math.max(0, cashReceived - total);
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);

  function addProduct(product: PosProduct) {
    setMessage(null);
    const existing = cart.find((line) => line.product.id === product.id);
    if (existing && existing.quantity >= product.stock) {
      setMessage(`Stok ${product.name} hanya ${product.stock}.`);
      return;
    }

    if (!existing && product.stock < 1) {
      setMessage(`${product.name} sedang habis.`);
      return;
    }

    setCart((currentCart) => {
      const currentLine = currentCart.find(
        (line) => line.product.id === product.id
      );

      if (currentLine) {
        return currentCart.map((line) =>
          line.product.id === product.id
            ? { ...line, quantity: line.quantity + 1 }
            : line
        );
      }

      return [...currentCart, { product, quantity: 1 }];
    });
  }

  function changeQuantity(productId: number, difference: number) {
    const line = cart.find((item) => item.product.id === productId);
    if (!line) {
      return;
    }

    if (line.quantity + difference > line.product.stock) {
      setMessage(`Stok ${line.product.name} hanya ${line.product.stock}.`);
      return;
    }

    setMessage(null);
    setCart((currentCart) =>
      currentCart.flatMap((line) => {
        if (line.product.id !== productId) {
          return [line];
        }

        const quantity = line.quantity + difference;
        if (quantity < 1) {
          return [];
        }

        return [{ ...line, quantity }];
      })
    );
  }

  async function findMembers() {
    if (memberLookupPending) {
      return;
    }

    setMemberLookupPending(true);
    setMessage(null);
    try {
      const result = await searchPosMembers(memberSearch);
      if (!result.success) {
        setMemberOptions([]);
        setMessage(result.message);
        return;
      }
      setMemberOptions(result.members);
      if (result.members.length === 0) {
        setMessage("Tidak ada member aktif yang cocok dengan pencarian.");
      }
    } catch {
      setMessage("Daftar member belum dapat dimuat. Silakan coba lagi.");
    } finally {
      setMemberLookupPending(false);
    }
  }

  async function submitCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || cart.length === 0 || !isOnline) {
      return;
    }
    if (!checkoutPricing) {
      setMessage("Harga transaksi sedang diperbarui. Tunggu sebentar.");
      return;
    }
    if (paymentMethod === "debt" && !debtCustomerName.trim()) {
      setMessage("Nama pelanggan wajib diisi untuk transaksi utang.");
      return;
    }

    setPending(true);
    setMessage(null);

    try {
      const result = await checkoutSale({
        items: cart.map((line) => ({
          productId: line.product.id,
          quantity: line.quantity,
        })),
        idempotencyKey,
        paymentMethod,
        promoId: selectedPromoId ? Number(selectedPromoId) : null,
        promoCode,
        memberId: selectedMember?.id ?? null,
        pointsToRedeem,
        quotedTotal: checkoutPricing.totalAmount,
        cashReceived: paymentMethod === "cash" ? cashReceived : null,
        debtCustomerName,
        debtCustomerPhone,
        debtCustomerNote,
      });

      if (!result.success) {
        setCheckoutPricingState(null);
        setMessage(result.message);
        setPricingRevision((revision) => revision + 1);
        return;
      }

      setCart([]);
      setSelectedPromoId("");
      setPromoCode("");
      setSelectedMember(null);
      setMemberSearch("");
      setMemberOptions([]);
      setPointsToRedeem(0);
      setCheckoutPricingState(null);
      setCashReceived(0);
      setDebtCustomerName("");
      setDebtCustomerPhone("");
      setDebtCustomerNote("");
      setCartOpen(false);
      setIdempotencyKey(crypto.randomUUID());
      setReceipt(result.receipt);
    } catch {
      setMessage(
        "Transaksi belum dapat dikonfirmasi. Periksa koneksi, lalu coba lagi; pengiriman ulang aman."
      );
      setCheckoutPricingState(null);
      setPricingRevision((revision) => revision + 1);
    } finally {
      setPending(false);
    }
  }

  const cartContents = (
    <>
      {cart.length === 0 ? (
        <p className="rounded-xl bg-[#F5F2ED] px-4 py-6 text-center text-sm text-[#5C0012]/65">
          Keranjang masih kosong.
        </p>
      ) : (
        <ul className="space-y-3">
          {cart.map((line) => (
            <li
              key={line.product.id}
              className="rounded-2xl border border-[#5C0012]/10 bg-[#F5F2ED] p-3"
            >
              <div className="flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{line.product.name}</p>
                  <p className="mt-1 text-sm text-[#5C0012]/65">
                    Rp{formatRupiah(getSellPrice(line.product))}
                  </p>
                </div>
                <strong className="shrink-0 text-sm">
                  Rp{formatRupiah(getSellPrice(line.product) * line.quantity)}
                </strong>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  aria-label={`Kurangi ${line.product.name}`}
                  onClick={() => changeQuantity(line.product.id, -1)}
                  disabled={pending}
                  className="grid h-11 w-11 place-items-center rounded-xl border border-[#5C0012]/20 bg-white text-lg font-bold"
                >
                  −
                </button>
                <span className="min-w-8 text-center font-bold">
                  {line.quantity}
                </span>
                <button
                  type="button"
                  aria-label={`Tambah ${line.product.name}`}
                  onClick={() => changeQuantity(line.product.id, 1)}
                  disabled={pending || line.quantity >= line.product.stock}
                  className="grid h-11 w-11 place-items-center rounded-xl border border-[#5C0012]/20 bg-white text-lg font-bold disabled:opacity-40"
                >
                  +
                </button>
                <span className="ml-auto text-xs text-[#5C0012]/60">
                  Stok {line.product.stock}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <label className="block text-sm font-semibold">
        Promo
        <select
          className={`${fieldClassName} mt-2`}
          value={selectedPromoId}
          disabled={pending}
          onChange={(event) => {
            setSelectedPromoId(event.currentTarget.value);
            setPromoCode("");
            setMessage(null);
          }}
        >
          <option value="">Tanpa promo</option>
          {activePromos.map((promo) => (
            <option key={promo.id} value={promo.id}>
              {promo.name}
              {promo.code ? ` · Kode ${promo.code}` : ""}
            </option>
          ))}
        </select>
      </label>

      {activePromos.find((promo) => String(promo.id) === selectedPromoId)
        ?.code ? (
        <label className="block text-sm font-semibold">
          Kode promo
          <input
            className={`${fieldClassName} mt-2`}
            value={promoCode}
            disabled={pending}
            onChange={(event) => {
              setPromoCode(event.currentTarget.value.toUpperCase());
              setMessage(null);
            }}
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={80}
            placeholder="Masukkan kode promo"
          />
        </label>
      ) : null}

      <section className="space-y-3 rounded-2xl bg-[#F5F2ED] p-4">
        <h3 className="font-semibold">Member & poin</h3>
        {selectedMember ? (
          <div className="flex items-start justify-between gap-3 rounded-xl bg-white p-3">
            <div>
              <p className="font-semibold">{selectedMember.name}</p>
              <p className="mt-1 text-xs text-[#5C0012]/65">
                {selectedMember.phone} ·{" "}
                {checkoutPricing?.availablePoints ?? selectedMember.totalPoints}{" "}
                poin
              </p>
            </div>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setSelectedMember(null);
                setPointsToRedeem(0);
                setMessage(null);
              }}
              className="min-h-10 rounded-lg border border-[#5C0012]/15 px-3 text-sm font-semibold"
            >
              Hapus
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <input
              className={`${fieldClassName} min-w-0`}
              value={memberSearch}
              disabled={pending}
              onChange={(event) => {
                setMemberSearch(event.currentTarget.value);
                setMemberOptions([]);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void findMembers();
                }
              }}
              placeholder="Cari nama atau nomor HP"
              maxLength={100}
            />
            <button
              type="button"
              className={`${buttonClassName} shrink-0 px-3`}
              onClick={() => void findMembers()}
              disabled={pending || memberLookupPending || !memberSearch.trim()}
            >
              {memberLookupPending ? "Mencari..." : "Cari"}
            </button>
          </div>
        )}

        {!selectedMember && memberOptions.length > 0 ? (
          <ul className="max-h-40 space-y-2 overflow-y-auto">
            {memberOptions.map((member) => (
              <li key={member.id}>
                <button
                  type="button"
                  className="w-full rounded-xl border border-[#5C0012]/10 bg-white p-3 text-left"
                  disabled={pending}
                  onClick={() => {
                    setSelectedMember(member);
                    setMemberOptions([]);
                    setMemberSearch("");
                    setPointsToRedeem(0);
                    setMessage(null);
                  }}
                >
                  <span className="block font-semibold">{member.name}</span>
                  <span className="mt-1 block text-xs text-[#5C0012]/65">
                    {member.phone} · {member.totalPoints} poin
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {selectedMember ? (
          <label className="block text-sm font-semibold">
            Poin yang ditukar
            <input
              className={`${fieldClassName} mt-2`}
              type="number"
              inputMode="numeric"
              min={0}
              max={
                checkoutPricing?.availablePoints ?? selectedMember.totalPoints
              }
              step={1}
              value={pointsToRedeem}
              disabled={paymentMethod === "debt" || pending}
              onChange={(event) => {
                const value = Number(event.currentTarget.value);
                setPointsToRedeem(
                  Number.isSafeInteger(value) && value >= 0 ? value : 0
                );
                setMessage(null);
              }}
            />
            {paymentMethod === "debt" ? (
              <span className="mt-1 block text-xs font-normal text-[#5C0012]/65">
                Poin tidak dapat ditukar pada transaksi utang.
              </span>
            ) : null}
          </label>
        ) : null}
      </section>

      <label className="block text-sm font-semibold">
        Metode pembayaran
        <select
          className={`${fieldClassName} mt-2`}
          value={paymentMethod}
          disabled={pending}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (
              value === "cash" ||
              value === "qris" ||
              value === "transfer" ||
              value === "debt"
            ) {
              setPaymentMethod(value);
              if (value === "debt") {
                setPointsToRedeem(0);
              }
              setMessage(null);
            }
          }}
        >
          <option value="cash">Tunai</option>
          <option value="qris">QRIS</option>
          <option value="transfer">Transfer / Debit</option>
          <option value="debt">Belum lunas / Utang</option>
        </select>
      </label>

      {paymentMethod === "cash" ? (
        <>
          <CurrencyInput
            label="Uang diterima"
            disabled={pending}
            onChange={(value) => {
              setCashReceived(value);
              setMessage(null);
            }}
            value={cashReceived}
          />
          <div className="flex justify-between rounded-xl bg-[#5C0012]/5 px-4 py-3 text-sm font-semibold">
            <span>Kembalian</span>
            <span>Rp{formatRupiah(change)}</span>
          </div>
        </>
      ) : null}

      {paymentMethod === "debt" ? (
        <div className="space-y-3">
          <label className="block text-sm font-semibold">
            Nama pelanggan
            <input
              className={`${fieldClassName} mt-2`}
              maxLength={120}
              required
              value={debtCustomerName}
              disabled={pending}
              onChange={(event) => {
                setDebtCustomerName(event.currentTarget.value);
                setMessage(null);
              }}
            />
          </label>
          <label className="block text-sm font-semibold">
            Nomor HP (opsional)
            <input
              className={`${fieldClassName} mt-2`}
              inputMode="tel"
              maxLength={40}
              value={debtCustomerPhone}
              disabled={pending}
              onChange={(event) => {
                setDebtCustomerPhone(event.currentTarget.value);
                setMessage(null);
              }}
            />
          </label>
          <label className="block text-sm font-semibold">
            Catatan (opsional)
            <input
              className={`${fieldClassName} mt-2`}
              maxLength={300}
              value={debtCustomerNote}
              disabled={pending}
              onChange={(event) => {
                setDebtCustomerNote(event.currentTarget.value);
                setMessage(null);
              }}
            />
          </label>
        </div>
      ) : null}

      <div className="space-y-2 border-t border-[#5C0012]/10 pt-4 text-sm">
        <div className="flex justify-between">
          <span>Subtotal ({itemCount} item)</span>
          <span>Rp{formatRupiah(subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>Promo / diskon</span>
          <span>- Rp{formatRupiah(promoDiscount)}</span>
        </div>
        {pointsToRedeem > 0 ? (
          <div className="flex justify-between">
            <span>Tukar {pointsToRedeem} poin</span>
            <span>- Rp{formatRupiah(pointsDiscount)}</span>
          </div>
        ) : null}
        <div className="flex justify-between text-base font-bold">
          <span>Total</span>
          <span>Rp{formatRupiah(total)}</span>
        </div>
      </div>

      {pricingPending ? (
        <p role="status" className="text-center text-sm text-[#5C0012]/65">
          Memperbarui harga dan total...
        </p>
      ) : null}

      <button
        type="submit"
        disabled={
          pending ||
          pricingPending ||
          !checkoutPricing ||
          cart.length === 0 ||
          !isOnline ||
          (paymentMethod === "cash" && cashReceived < total) ||
          (paymentMethod === "debt" && !debtCustomerName.trim())
        }
        className={`${buttonClassName} w-full`}
      >
        {pending ? "Menyimpan transaksi..." : "Bayar sekarang"}
      </button>
      {!isOnline ? (
        <p
          className={`text-center text-sm font-medium ${
            isOnline === false ? "text-red-800" : "text-[#5C0012]/65"
          }`}
        >
          {isOnline === false
            ? "Pembayaran dinonaktifkan saat offline."
            : "Memeriksa koneksi..."}
        </p>
      ) : null}
    </>
  );

  return (
    <section className="pb-24 text-[#5C0012] sm:pb-8">
      <header className="mb-5">
        <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/55">
          Point of Sale
        </p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Kasir</h1>
        <p className="mt-2 text-sm text-[#5C0012]/70">
          Cari produk, masukkan ke keranjang, lalu selesaikan pembayaran.
        </p>
      </header>

      {message ? (
        <p
          role="alert"
          className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {message}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <label className="block text-sm font-semibold">
              Cari nama, SKU, atau barcode
              <input
                className={`${fieldClassName} mt-2`}
                type="search"
                autoComplete="off"
                placeholder="Ketik atau pindai barcode"
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
              />
            </label>
            <label className="block text-sm font-semibold">
              Kategori
              <select
                className={`${fieldClassName} mt-2`}
                value={categoryId}
                onChange={(event) => setCategoryId(event.currentTarget.value)}
              >
                <option value="">Semua kategori</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="mb-3 mt-5 text-sm text-[#5C0012]/65">
            {visibleProducts.length} produk ditemukan
          </p>
          {visibleProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#5C0012]/20 bg-white/70 px-4 py-12 text-center text-sm text-[#5C0012]/65">
              Tidak ada produk aktif yang cocok dengan pencarian.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {visibleProducts.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => addProduct(product)}
                  disabled={pending || product.stock < 1}
                  className="overflow-hidden rounded-2xl border border-[#5C0012]/10 bg-white text-left shadow-sm transition hover:border-[#5C0012]/30 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <div className="relative aspect-[4/3] bg-[#F5F2ED]">
                    {product.imageUrl ? (
                      <Image
                        src={product.imageUrl}
                        alt=""
                        fill
                        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 220px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="grid h-full place-items-center text-3xl text-[#5C0012]/20">
                        ◇
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="line-clamp-2 min-h-10 text-sm font-semibold">
                      {product.name}
                    </p>
                    <p className="mt-2 font-bold">
                      Rp{formatRupiah(getSellPrice(product))}
                    </p>
                    <p className="mt-1 text-xs text-[#5C0012]/60">
                      Stok {product.stock}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <aside className="hidden h-fit rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm lg:sticky lg:top-28 lg:block">
          <h2 className="text-lg font-bold">Keranjang</h2>
          <form onSubmit={submitCheckout} className="mt-4 space-y-4">
            {cartContents}
          </form>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#5C0012]/10 bg-[#F5F2ED]/90 p-3 backdrop-blur-xl lg:hidden">
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          disabled={cart.length === 0}
          className={`${buttonClassName} w-full justify-between`}
        >
          <span>Keranjang · {itemCount} item</span>
          <span>Rp{formatRupiah(total)} · Checkout</span>
        </button>
      </div>

      {cartOpen ? (
        <div className="fixed inset-0 z-40 flex items-end bg-[#220008]/45 backdrop-blur-sm lg:hidden">
          <section className="max-h-[94dvh] w-full overflow-y-auto rounded-t-3xl bg-[#F5F2ED] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold">Keranjang</h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Tutup keranjang"
                className="grid h-11 w-11 place-items-center rounded-xl border border-[#5C0012]/15 bg-white text-xl"
              >
                ×
              </button>
            </div>
            <form onSubmit={submitCheckout} className="space-y-4">
              {cartContents}
            </form>
          </section>
        </div>
      ) : null}

      {receipt ? (
        <ReceiptDialog
          receipt={receipt}
          onClose={() => setReceipt(null)}
        />
      ) : null}
    </section>
  );
}
