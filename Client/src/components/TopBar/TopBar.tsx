import "./TopBar.css";
import { useThemeStore } from "../../store/useThemeStore";
import { Link, useNavigate } from "react-router-dom";
import {
  House,
  BoxArrowInRight,
  BoxArrowRight,
  Person,
  Translate,
  BrightnessHigh,
  Moon,
  Heart,
  Cart,
  XLg,
  PersonLock,
} from "react-bootstrap-icons";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { supabase, useAuthStore } from "../../store/authStore";
import { CartPage } from "../../pages";
import { useCartStore } from "../../store/useCartStore";
import { useFavoriteStore } from "../../store/useFavoriteStore";
import { acquirePageScrollLock } from "../../utils/pageScrollLock";

const TopBar = () => {
  const navigate = useNavigate();
  const role = useAuthStore((state) => state.role);

  const cart = useCartStore((state) => state.cartItems);
  const favorite = useFavoriteStore((state) => state.favorite);
  const [isOpen, setIsOpen] = useState(false);
  const [unreadOrderCount, setUnreadOrderCount] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    return acquirePageScrollLock();
  }, [isOpen]);

  const toggleModal = () => {
    setIsOpen(!isOpen);
  };

  const signOut = useAuthStore((state) => state.signOut);
  const user = useAuthStore((state) => state.user);
  const canViewAdminPanel =
    role === "admin" || role === "superAdmin" || role === "manager";

  useEffect(() => {
    if (!canViewAdminPanel || !user) {
      setUnreadOrderCount(0);
      return;
    }

    let isCurrent = true;
    const loadUnreadOrderCount = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) return;

        const response = await fetch(
          `${
            import.meta.env.VITE_API_URL || "http://localhost:5000"
          }/admin/orders/unread-count`,
          { headers: { Authorization: `Bearer ${session.access_token}` } },
        );
        const result: { count?: number } = await response.json();
        if (response.ok && isCurrent) {
          setUnreadOrderCount(result.count ?? 0);
        }
      } catch (error) {
        console.error("Ошибка получения количества новых заказов:", error);
      }
    };

    void loadUnreadOrderCount();
    const intervalId = window.setInterval(
      () => void loadUnreadOrderCount(),
      60_000,
    );
    window.addEventListener("admin-orders-updated", loadUnreadOrderCount);
    return () => {
      isCurrent = false;
      window.clearInterval(intervalId);
      window.removeEventListener("admin-orders-updated", loadUnreadOrderCount);
    };
  }, [canViewAdminPanel, user?.id]);

  const BootsTrapIconSize = 30;
  const { t, i18n } = useTranslation();
  const toggleLanguage = () => {
    const nextLang = i18n.language.startsWith("en") ? "ua" : "en";
    i18n.changeLanguage(nextLang);
  };

  const toggleTheme = useThemeStore((state) => state.toggleTheme);
  const theme = useThemeStore(
    (state) => state.theme || localStorage.getItem("theme"),
  );

  const logOut = async () => {
    await signOut();
    setIsOpen(false);
    navigate("/");
  };

  return (
    <>
      <div className="top-bar">
        <div className="top-bar-item">
          <div className="tooltip-wrapper">
            <Link className="link" to="/">
              <House size={BootsTrapIconSize} color="currentColor" />
            </Link>
            <div className="my-tooltip">{t("home")}</div>
          </div>
          {role === "admin" || role === "superAdmin" || role === "manager" ? (
            <div className="tooltip-wrapper">
              <Link className="link" to="/admin" aria-label={t("adminPanel")}>
                <PersonLock size={BootsTrapIconSize} color="currentColor" />
                {unreadOrderCount > 0 && (
                  <span
                    className="admin-order-count"
                    aria-label={t("unreadOrders", { count: unreadOrderCount })}
                  >
                    {unreadOrderCount > 99 ? "99+" : unreadOrderCount}
                  </span>
                )}
              </Link>
              <div className="my-tooltip">{t("adminPanel")}</div>
            </div>
          ) : (
            ""
          )}
        </div>
        <div className="top-bar-item">
          {user !== null && (
            <>
              <div className="tooltip-wrapper">
                <Cart
                  aria-label={t("openCart")}
                  onClick={toggleModal}
                  size={BootsTrapIconSize}
                  color="currentColor"
                />
                {cart.length > 0 && (
                  <span key={cart.length} className="cart-quantity">
                    {cart.length}
                  </span>
                )}
                <div className="my-tooltip">{t("cart")}</div>
              </div>
              <div className="tooltip-wrapper">
                <Link
                  className="link"
                  to="/favorite"
                  aria-label={t("openFavorites")}
                >
                  <Heart size={BootsTrapIconSize} color="currentColor" />
                  {favorite.length > 0 && (
                    <span key={favorite.length} className="cart-quantity">
                      {favorite.length}
                    </span>
                  )}
                </Link>
                <div className="my-tooltip">{t("favorite")}</div>
              </div>
            </>
          )}
        </div>
        <div className="top-bar-item">
          <div>
            <Link className="link" to="/products">
              <div className="to-product-page">{t("goToProducts")}</div>
            </Link>
          </div>

          <div></div>
        </div>
        <div className="top-bar-item">
          <div className="tooltip-wrapper">
            <div
              className="theme-button"
              onClick={toggleTheme}
              role="button"
              aria-label={t("theme")}
              tabIndex={0}
            >
              {theme === "dark" ? (
                <Moon size={BootsTrapIconSize} color="currentColor" />
              ) : (
                <BrightnessHigh size={BootsTrapIconSize} color="currentColor" />
              )}
            </div>
            <div className="my-tooltip">{t("theme")}</div>
          </div>
          <div className="tooltip-wrapper">
            <Translate
              aria-label={t("toggleLang")}
              onClick={toggleLanguage}
              size={BootsTrapIconSize}
              color="currentColor"
            />

            <div className="my-tooltip">{t("toggleLang")}</div>
          </div>
        </div>
        <div className="top-bar-item">
          {user !== null ? (
            <div className="profile_logOut">
              <div className="tooltip-wrapper">
                <Link
                  className="link"
                  to="/profile"
                  aria-label={t("openProfile")}
                >
                  <Person size={BootsTrapIconSize} color="currentColor" />
                </Link>
                <div className="my-tooltip">{t("profile")}</div>
              </div>
              <div className="tooltip-wrapper">
                <BoxArrowRight
                  aria-label={t("logOut")}
                  onClick={logOut}
                  size={BootsTrapIconSize}
                  color="currentColor"
                />

                <div className="my-tooltip">{t("logOut")}</div>
              </div>
            </div>
          ) : (
            <div className="tooltip-wrapper">
              <Link className="link" to="/login">
                <BoxArrowInRight
                  aria-label={t("logIn")}
                  size={BootsTrapIconSize}
                  color="currentColor"
                />
              </Link>
              <div className="my-tooltip">{t("logIn")}</div>
            </div>
          )}
        </div>
      </div>
      {isOpen &&
        createPortal(
          <div id="cartModal" className="cart-modal">
            <CartPage />
            <XLg
              className="close-bnt"
              onClick={toggleModal}
              role="button"
              aria-label={t("closeCart")}
              tabIndex={0}
            />
          </div>,
          document.body,
        )}
    </>
  );
};

export default TopBar;
