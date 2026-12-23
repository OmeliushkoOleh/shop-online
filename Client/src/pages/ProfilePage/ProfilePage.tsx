import "./ProfilePage.css";
import { useAuthStore } from "../../store/authStore";
import { useEffect, useState } from "react";
import { supabase } from "../../store/authStore";
import { useTranslation } from "react-i18next";

type OrderItemSnapshot = {
  product_id: number;
  title: string;
  quantity: number;
  unit_price: number;
};

type UserOrder = {
  id: number;
  created_at: string;
  recipient_name: string;
  delivery_address: string;
  items: OrderItemSnapshot[];
  total: number;
  status: string;
};

const formatOrderDate = (date: string, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));

const ProfilePage = () => {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const changeName = useAuthStore((state) => state.changeName);
  const changePhone = useAuthStore((state) => state.changePhone);

  const [name, setName] = useState(user?.user_metadata?.name ?? "");
  const [phone, setPhone] = useState(user?.user_metadata?.phone ?? "");
  const [isEditingName, setIsEditingName] = useState(false);
  const [isEditingPhone, setIsEditingPhone] = useState(false);
  const [nameError, setNameError] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [orders, setOrders] = useState<UserOrder[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [ordersError, setOrdersError] = useState("");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(user?.user_metadata?.name ?? "");
    setPhone(user?.user_metadata?.phone ?? "");
  }, [user?.user_metadata?.name, user?.user_metadata?.phone]);

  useEffect(() => {
    if (!user) return;

    let isCurrent = true;
    const loadOrders = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) throw new Error(t("checkoutSignInRequired"));

        const response = await fetch(
          `${
            import.meta.env.VITE_API_URL || "http://localhost:5000"
          }/get_my_orders`,
          {
            headers: { Authorization: `Bearer ${session.access_token}` },
          },
        );
        const result: { orders?: UserOrder[]; error?: string } =
          await response.json();
        if (!response.ok) {
          throw new Error(result.error ?? t("ordersLoadFailed"));
        }

        if (isCurrent) setOrders(result.orders ?? []);
      } catch (error) {
        if (isCurrent) {
          setOrdersError(
            error instanceof Error ? error.message : t("ordersLoadFailed"),
          );
        }
      } finally {
        if (isCurrent) setIsLoadingOrders(false);
      }
    };

    void loadOrders();
    return () => {
      isCurrent = false;
    };
  }, [user, t]);

  const handleSubmitName = async () => {
    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length < 2) {
      setNameError(t("nameMinLength"));
      return;
    }

    setNameError("");
    try {
      await changeName(trimmedName);
      setIsEditingName(false);
    } catch (error) {
      console.error("Ошибка при смене имени:", error);
    }
  };

  const handleSubmitPhone = async () => {
    const trimmedPhone = phone.trim();
    const phoneRegex = /^\+?[0-9\s()-]{7,20}$/;

    if (!trimmedPhone || !phoneRegex.test(trimmedPhone)) {
      setPhoneError(t("invalidPhone"));
      return;
    }

    setPhoneError("");
    try {
      await changePhone(trimmedPhone);
      setIsEditingPhone(false);
    } catch (error) {
      console.error("Ошибка при смене телефона:", error);
    }
  };

  return (
    <div className="profile-page">
      {!user ? (
        <div>{t("notSignedIn")}</div>
      ) : (
        <div className="profile-content">
          <div className="profile-form">
            <div className="profile-page-email">
              {t("email")}: {user.user_metadata.email}
            </div>

            <div className="profile-field">
              <div className="profile-row">
                <label>{t("name")}</label>
                {!isEditingName ? (
                  <>
                    <span>{user.user_metadata.name || t("notSet")}</span>
                    <button
                      type="button"
                      onClick={() => setIsEditingName(true)}
                    >
                      {t("change")}
                    </button>
                  </>
                ) : (
                  <>
                    <input
                      autoFocus
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (nameError) setNameError("");
                      }}
                      placeholder={t("yourNamePlaceholder")}
                    />
                    <button type="button" onClick={handleSubmitName}>
                      {t("save")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingName(false);
                        setNameError("");
                      }}
                    >
                      {t("cancel")}
                    </button>
                  </>
                )}
              </div>
              {nameError && <span className="error-text">{nameError}</span>}
            </div>

            <div className="profile-field">
              <div className="profile-row">
                <label>{t("phone")}</label>
                {!isEditingPhone ? (
                  <>
                    <span>{user.user_metadata.phone || t("notSet")}</span>
                    <button
                      type="button"
                      onClick={() => setIsEditingPhone(true)}
                    >
                      {t("change")}
                    </button>
                  </>
                ) : (
                  <>
                    <input
                      autoFocus
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (phoneError) setPhoneError("");
                      }}
                      placeholder={t("yourPhonePlaceholder")}
                    />
                    <button type="button" onClick={handleSubmitPhone}>
                      {t("save")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingPhone(false);
                        setPhoneError("");
                      }}
                    >
                      {t("cancel")}
                    </button>
                  </>
                )}
              </div>
              {phoneError && <span className="error-text">{phoneError}</span>}
            </div>

            <section className="profile-orders" aria-labelledby="orders-title">
              <h2 className="orders-title" id="orders-title">
                {t("orderHistory")}
              </h2>
              {ordersError ? (
                <p className="orders-message error-text" role="alert">
                  {ordersError}
                </p>
              ) : isLoadingOrders ? (
                <p className="orders-message">{t("loadingOrders")}</p>
              ) : orders.length === 0 ? (
                <p className="orders-message">{t("noOrders")}</p>
              ) : (
                <div className="profile-order-list">
                  {orders.map((order) => (
                    <article className="profile-order" key={order.id}>
                      <header className="profile-order-header">
                        <strong>{t("orderNumber", { id: order.id })}</strong>
                        <time dateTime={order.created_at}>
                          {formatOrderDate(
                            order.created_at,
                            i18n.language.startsWith("ua") ? "uk-UA" : "en-US",
                          )}
                        </time>
                      </header>

                      <dl className="profile-order-recipient">
                        <div>
                          <dt>{t("recipient")}</dt>
                          <dd>{order.recipient_name}</dd>
                        </div>
                        <div>
                          <dt>{t("deliveryAddress")}</dt>
                          <dd>{order.delivery_address}</dd>
                        </div>
                      </dl>

                      <ul className="profile-order-items">
                        {order.items.map((item, index) => (
                          <li key={`${item.product_id}-${index}`}>
                            <span className="profile-order-product">
                              <strong>{item.title}</strong>
                              <small>
                                ${item.unit_price} ×{" "}
                                {t("quantityShort", { count: item.quantity })}
                              </small>
                            </span>
                            <strong>${item.unit_price * item.quantity}</strong>
                          </li>
                        ))}
                      </ul>

                      <footer className="profile-order-total">
                        <span>{t("orderTotal")}</span>
                        <strong>${order.total}</strong>
                      </footer>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfilePage;
