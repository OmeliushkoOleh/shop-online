import "./CartPage.css";
import { useEffect, useState, type FormEvent } from "react";
import CartItem from "../../components/CartItem";
import type { ICartItem } from "../../types";
import { useCartStore } from "../../store/useCartStore";
import { supabase, useAuthStore } from "../../store/authStore";
import { X } from "react-bootstrap-icons";
import { acquirePageScrollLock } from "../../utils/pageScrollLock";
import { useTranslation } from "react-i18next";

type UnavailableCartItem = {
  productId: number;
  title: string;
  available: number;
  requested: number;
};

const CartPage = () => {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const cart = useCartStore((state) => state.cartItems);
  const changeCart = useCartStore((state) => state.changeCart);
  const [arrToDraw, setArrToDraw] = useState<ICartItem[]>(cart);
  const [total, setTotal] = useState(0);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [unavailableItems, setUnavailableItems] = useState<
    UnavailableCartItem[]
  >([]);
  const [orderSuccess, setOrderSuccess] = useState<number | null>(null);

  useEffect(() => {
    if (!isCheckoutOpen) return;

    return acquirePageScrollLock();
  }, [isCheckoutOpen]);

  useEffect(() => {
    if (!isCheckoutOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmittingOrder) {
        setIsCheckoutOpen(false);
        setCheckoutError("");
      }
    };

    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [isCheckoutOpen, isSubmittingOrder]);

  const countTotal = () => {
    let res = 0;
    cart.forEach((e) => {
      const priceForOne = Math.round(e.price * (1 - e.discount / 100));
      res = res + priceForOne * e.quantity;
    });
    setTotal(res);
  };
  const buyFunction = async () => {
    if (cart.length === 0 || isCheckingOut) return;

    setIsCheckingOut(true);
    setCheckoutError("");
    setUnavailableItems([]);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        throw new Error(t("checkoutSignInRequired"));
      }

      const response = await fetch(
        `${
          import.meta.env.VITE_API_URL || "http://localhost:5000"
        }/validate_order`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            items: cart.map(({ product_id, quantity }) => ({
              productId: product_id,
              quantity,
            })),
          }),
        },
      );
      const result: {
        error?: string;
        unavailableItems?: UnavailableCartItem[];
      } = await response.json();
      if (!response.ok) {
        if (result.unavailableItems?.length) {
          setUnavailableItems(result.unavailableItems);
          setCheckoutError(t("unavailableItemsError"));
          return;
        }
        throw new Error(result.error ?? t("checkItemsFailed"));
      }

      setOrderSuccess(null);
      setIsCheckoutOpen(true);
    } catch (error) {
      setUnavailableItems([]);
      setCheckoutError(
        error instanceof Error ? error.message : t("startCheckoutFailed"),
      );
    } finally {
      setIsCheckingOut(false);
    }
  };

  const submitOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmittingOrder) return;

    const formData = new FormData(event.currentTarget);
    setIsSubmittingOrder(true);
    setCheckoutError("");
    setUnavailableItems([]);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        throw new Error(t("sessionExpired"));
      }

      const response = await fetch(
        `${
          import.meta.env.VITE_API_URL || "http://localhost:5000"
        }/create_order`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            items: cart.map(({ product_id, quantity }) => ({
              productId: product_id,
              quantity,
            })),
            recipientName: formData.get("recipientName"),
            phone: formData.get("phone"),
            deliveryAddress: formData.get("deliveryAddress"),
            paymentMethod: formData.get("paymentMethod"),
          }),
        },
      );
      const result: {
        orderId?: number;
        error?: string;
        unavailableItems?: UnavailableCartItem[];
      } = await response.json();
      if (!response.ok) {
        if (result.unavailableItems?.length) {
          setUnavailableItems(result.unavailableItems);
          setCheckoutError(t("unavailableItemsError"));
          return;
        }
        throw new Error(result.error ?? t("createOrderFailed"));
      }

      setOrderSuccess(result.orderId ?? null);
      changeCart([]);
      useCartStore.persist.clearStorage();
    } catch (error) {
      setUnavailableItems([]);
      setCheckoutError(
        error instanceof Error ? error.message : t("placeOrderFailed"),
      );
    } finally {
      setIsSubmittingOrder(false);
    }
  };
  useEffect(() => {
    setArrToDraw(cart);
    countTotal();
  }, [cart]);

  const renderUnavailableItems = () =>
    unavailableItems.length > 0 && (
      <ul className="checkout-unavailable-list">
        {unavailableItems.map((item) => (
          <li key={item.productId}>
            <strong>{item.title}</strong>
            <span>
              {t("unavailableItemStock", {
                available: item.available,
                requested: item.requested,
              })}
            </span>
          </li>
        ))}
      </ul>
    );

  return (
    <div className="cart-page">
      <div className="cart-page-top">
        {cart.length !== 0 ? (
          <div className="cart-top">
            <h2>
              {t("total")}: ${total}
            </h2>
            <div>
              <button onClick={buyFunction} disabled={isCheckingOut}>
                {isCheckingOut ? t("checking") : t("buy")}
              </button>
            </div>
          </div>
        ) : (
          ""
        )}
      </div>
      <div className="cart-item-container">
        {arrToDraw.length > 0 ? (
          arrToDraw.map((item) => <CartItem key={item.id} {...item} />)
        ) : (
          <div>
            <h2>{t("emptyCart")}</h2>
          </div>
        )}
      </div>
      {checkoutError && !isCheckoutOpen && (
        <div className="checkout-page-error" role="alert">
          <p>{checkoutError}</p>
          {renderUnavailableItems()}
        </div>
      )}
      {isCheckoutOpen && (
        <div
          className="checkout-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSubmittingOrder) {
              setIsCheckoutOpen(false);
              setCheckoutError("");
            }
          }}
        >
          <section
            className="checkout-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkout-title"
          >
            <button
              className="checkout-close"
              type="button"
              aria-label={t("closeCheckout")}
              onClick={() => {
                setIsCheckoutOpen(false);
                setCheckoutError("");
                setUnavailableItems([]);
              }}
              disabled={isSubmittingOrder}
            >
              <X size={22} />
            </button>
            {orderSuccess !== null ? (
              <div className="checkout-success" role="status">
                <h2 id="checkout-title">{t("orderPlaced")}</h2>
                <p>{t("orderNumberSuccess", { id: orderSuccess })}</p>
                <button
                  type="button"
                  className="submit-button"
                  onClick={() => setIsCheckoutOpen(false)}
                >
                  {t("close")}
                </button>
              </div>
            ) : (
              <form className="reg-form" onSubmit={submitOrder}>
                <h2 id="checkout-title">{t("checkout")}</h2>
                <p className="checkout-available">{t("allItemsAvailable")}</p>

                <div className="row-div">
                  <label className="input-title" htmlFor="recipientName">
                    {t("recipientName")}
                  </label>
                  <div className="input-div">
                    <input
                      id="recipientName"
                      name="recipientName"
                      type="text"
                      defaultValue={user?.user_metadata?.name ?? ""}
                      placeholder={t("recipientNamePlaceholder")}
                      autoComplete="name"
                      minLength={2}
                      maxLength={120}
                      required
                    />
                  </div>
                </div>

                <div className="row-div">
                  <label className="input-title" htmlFor="checkoutPhone">
                    {t("phone")}
                  </label>
                  <div className="input-div">
                    <input
                      id="checkoutPhone"
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      defaultValue={user?.user_metadata?.phone ?? ""}
                      placeholder={t("phonePlaceholder")}
                      minLength={7}
                      maxLength={20}
                      required
                    />
                  </div>
                </div>

                <div className="row-div">
                  <label className="input-title" htmlFor="deliveryAddress">
                    {t("deliveryAddress")}
                  </label>
                  <div className="input-div">
                    <input
                      id="deliveryAddress"
                      name="deliveryAddress"
                      type="text"
                      placeholder={t("deliveryAddressPlaceholder")}
                      autoComplete="street-address"
                      minLength={5}
                      maxLength={500}
                      required
                    />
                  </div>
                </div>

                <div className="row-div">
                  <label className="input-title" htmlFor="paymentMethod">
                    {t("paymentMethod")}
                  </label>
                  <div className="input-div">
                    <select
                      id="paymentMethod"
                      name="paymentMethod"
                      required
                      defaultValue=""
                    >
                      <option value="" disabled>
                        {t("choosePaymentMethod")}
                      </option>
                      <option value="card">{t("bankCard")}</option>
                      <option value="cash">{t("cashOnDelivery")}</option>
                    </select>
                  </div>
                </div>

                {checkoutError && (
                  <div className="checkout-error" role="alert">
                    <p>{checkoutError}</p>
                    {renderUnavailableItems()}
                  </div>
                )}

                <button
                  type="submit"
                  className="submit-button"
                  disabled={isSubmittingOrder}
                >
                  {isSubmittingOrder
                    ? t("submittingOrder")
                    : t("placeOrder", { total })}
                </button>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default CartPage;
