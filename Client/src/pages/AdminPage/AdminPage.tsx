import { useEffect, useRef, useState, type FormEvent } from "react";
import { supabase } from "../../store/authStore";
import { useAuthStore } from "../../store/authStore";
import type { IProduct } from "../../types";
import { useTranslation } from "react-i18next";
import "./AdminPage.css";

type OrderItemSnapshot = {
  product_id: number;
  title: string;
  quantity: number;
  unit_price: number;
};

type AdminOrder = {
  id: number;
  created_at: string;
  recipient_name: string;
  phone: string;
  delivery_address: string;
  payment_method: string;
  items: OrderItemSnapshot[];
  total: number;
  status: string;
  isChecked: boolean;
  isProcessed: boolean;
  processedAt: string | null;
  processedBy: string | null;
};

const formatOrderDate = (date: string, locale: string) => {
  const dateWithTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(date)
    ? date
    : `${date}Z`;

  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone:
      locale === "uk-UA"
        ? "Europe/Kyiv"
        : Intl.DateTimeFormat().resolvedOptions().timeZone,
  }).format(new Date(dateWithTimezone));
};

type ProductForm = {
  title: string;
  description: string;
  price: number;
  discount: number;
  category: string;
  countInStock: number;
  image: File | null;
};

const initialForm: ProductForm = {
  title: "",
  description: "",
  price: 0,
  discount: 0,
  category: "",
  countInStock: 0,
  image: null,
};

const AdminPage = () => {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const role = useAuthStore((state) => state.role);
  const canManageProducts = role === "admin" || role === "superAdmin";
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeView, setActiveView] = useState<"orders" | "products" | "roles">(
    "orders",
  );
  const [roleEmail, setRoleEmail] = useState("");
  const [roleToAssign, setRoleToAssign] = useState<"manager" | "user">(
    "manager",
  );
  const [isAssigningRole, setIsAssigningRole] = useState(false);
  const [roleFeedback, setRoleFeedback] = useState("");
  const [roleError, setRoleError] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<"add" | "edit" | "remove">("add");
  const [form, setForm] = useState<ProductForm>(initialForm);
  const [loading, setLoading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [existingCategories, setExistingCategories] = useState<string[]>([]);
  const [categoryMode, setCategoryMode] = useState<"new" | "existing">("new");
  const [products, setProducts] = useState<IProduct[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<IProduct | null>(null);
  const [productSearch, setProductSearch] = useState("");
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [deletingProductId, setDeletingProductId] = useState<number | null>(
    null,
  );
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [openedOrderId, setOpenedOrderId] = useState<number | null>(null);
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [ordersError, setOrdersError] = useState("");

  useEffect(() => {
    if (
      !user ||
      (role !== "admin" && role !== "superAdmin" && role !== "manager")
    ) {
      setOrdersError(t("noAdminPermission"));
      setIsLoadingOrders(false);
      return;
    }

    let cancelled = false;
    const loadOrders = async (showLoading = false) => {
      if (showLoading && !cancelled) setIsLoadingOrders(true);
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) throw new Error(t("adminSignInRequired"));

        const response = await fetch(
          `${
            import.meta.env.VITE_API_URL || "http://localhost:5000"
          }/admin/orders`,
          {
            headers: { Authorization: `Bearer ${session.access_token}` },
          },
        );
        const result: { orders?: AdminOrder[]; error?: string } =
          await response.json();
        if (!response.ok) {
          throw new Error(result.error ?? t("ordersLoadFailed"));
        }
        if (cancelled) return;

        setOrders(result.orders ?? []);
        setOrdersError("");
      } catch (error) {
        if (!cancelled) {
          setOrdersError(
            error instanceof Error ? error.message : t("ordersLoadFailed"),
          );
        }
      } finally {
        if (!cancelled) setIsLoadingOrders(false);
      }
    };

    void loadOrders(true);
    const intervalId = window.setInterval(() => void loadOrders(), 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [user, role, t]);

  useEffect(() => {
    const loadCategories = async () => {
      try {
        const response = await fetch(
          `${
            import.meta.env.VITE_API_URL || "http://localhost:5000"
          }/get_categories`,
        );
        if (!response.ok) {
          throw new Error(t("categoriesLoadFailed"));
        }

        const categories: string[] = await response.json();
        setExistingCategories(categories.filter(Boolean));
      } catch (error) {
        console.error("Ошибка загрузки категорий:", error);
      }
    };

    void loadCategories();
  }, [t]);

  useEffect(() => {
    if (!isOpen || (mode !== "remove" && mode !== "edit")) return;

    let cancelled = false;

    const loadProducts = async () => {
      setLoadingProducts(true);
      try {
        const response = await fetch(
          `${
            import.meta.env.VITE_API_URL || "http://localhost:5000"
          }/get_all_products`,
        );
        if (!response.ok) {
          throw new Error(t("productLoadFailed"));
        }

        const data: IProduct[] = await response.json();
        if (!cancelled) setProducts(data);
      } catch (error) {
        if (!cancelled) {
          console.error("Ошибка загрузки товаров:", error);
          alert(t("productLoadFailed"));
        }
      } finally {
        if (!cancelled) setLoadingProducts(false);
      }
    };

    void loadProducts();
    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, t]);

  const handleInputChange = (
    field: keyof ProductForm,
    value: string | number | File | null,
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const openModal = (nextMode: "add" | "edit" | "remove") => {
    setMode(nextMode);
    setProductSearch("");
    setSelectedProduct(null);
    setForm(initialForm);
    setCategoryMode("new");
    setIsOpen(true);
  };

  const selectProductToEdit = (product: IProduct) => {
    const category = product.category ?? "";
    setSelectedProduct(product);
    setForm({
      title: product.title,
      description: product.description ?? "",
      price: product.price,
      discount: product.discount,
      category,
      countInStock: product.countInStock ?? 0,
      image: null,
    });
    setCategoryMode(existingCategories.includes(category) ? "existing" : "new");
  };

  const handleFileSelection = (file: File | null) => {
    if (!file) return;
    handleInputChange("image", file);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);

    const file = event.dataTransfer.files?.[0] ?? null;
    handleFileSelection(file);
  };

  const getFinalCategory = () => {
    if (!form.category.trim()) {
      return "";
    }

    return form.category.trim();
  };

  const addNewProduct = async () => {
    const finalCategory = getFinalCategory();

    if (!form.title.trim()) {
      alert(t("enterProductName"));
      return;
    }

    if (!form.image) {
      alert(t("uploadImage"));
      return;
    }

    if (!finalCategory) {
      alert(t("specifyCategory"));
      return;
    }

    setLoading(true);

    try {
      const productData = new FormData();
      productData.append("title", form.title.trim());
      productData.append("description", form.description.trim());
      productData.append("price", String(form.price));
      productData.append("discount", String(form.discount));
      productData.append("category", finalCategory);
      productData.append("countInStock", String(form.countInStock));
      productData.append("image", form.image);

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        throw new Error(t("adminSignInRequired"));
      }

      const response = await fetch(
        `${
          import.meta.env.VITE_API_URL || "http://localhost:5000"
        }/add_product`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          body: productData,
        },
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || t("productAddFailed"));
      }

      alert(t("productAdded"));
      setForm(initialForm);
      setCategoryMode("new");
      setIsOpen(false);
    } catch (error) {
      console.error("Ошибка при создании товара:", error);
      alert(error instanceof Error ? error.message : t("productAddFailed"));
    } finally {
      setLoading(false);
    }
  };

  const updateProduct = async () => {
    if (!selectedProduct) return;

    const finalCategory = getFinalCategory();
    if (!form.title.trim() || !finalCategory) {
      alert(t("enterNameAndCategory"));
      return;
    }

    setLoading(true);
    try {
      const productData = new FormData();
      productData.append("productId", String(selectedProduct.id));
      productData.append("title", form.title.trim());
      productData.append("description", form.description.trim());
      productData.append("price", String(form.price));
      productData.append("discount", String(form.discount));
      productData.append("category", finalCategory);
      productData.append("countInStock", String(form.countInStock));
      if (form.image) productData.append("image", form.image);

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        throw new Error(t("adminSignInRequired"));
      }

      const response = await fetch(
        `${
          import.meta.env.VITE_API_URL || "http://localhost:5000"
        }/update_product`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          body: productData,
        },
      );
      const updatedProduct: IProduct & { error?: string } =
        await response.json();

      if (!response.ok) {
        throw new Error(updatedProduct.error || t("productUpdateFailed"));
      }

      setProducts((current) =>
        current.map((product) =>
          product.id === updatedProduct.id ? updatedProduct : product,
        ),
      );
      setIsOpen(false);
      setSelectedProduct(null);
      setForm(initialForm);
      setCategoryMode("new");
    } catch (error) {
      console.error("Ошибка изменения товара:", error);
      alert(error instanceof Error ? error.message : t("productUpdateFailed"));
    } finally {
      setLoading(false);
    }
  };

  const deleteProduct = async (product: IProduct) => {
    if (!window.confirm(t("confirmDeleteProduct", { title: product.title })))
      return;

    setDeletingProductId(product.id);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        throw new Error(t("adminSignInRequired"));
      }

      const response = await fetch(
        `${
          import.meta.env.VITE_API_URL || "http://localhost:5000"
        }/delete_product`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ productId: product.id }),
        },
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || t("productDeleteFailed"));
      }

      setProducts((current) =>
        current.filter((item) => item.id !== product.id),
      );
    } catch (error) {
      console.error("Ошибка удаления товара:", error);
      alert(error instanceof Error ? error.message : t("productDeleteFailed"));
    } finally {
      setDeletingProductId(null);
    }
  };

  const filteredProducts = products.filter((product) =>
    product.title
      .toLocaleLowerCase()
      .includes(productSearch.trim().toLocaleLowerCase()),
  );
  const unreadOrderCount = orders.filter((order) => !order.isChecked).length;

  const updateOrder = async (
    orderId: number,
    updates: { isChecked?: boolean; isProcessed?: boolean },
  ) => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) throw new Error(t("adminSignInRequired"));

    const response = await fetch(
      `${
        import.meta.env.VITE_API_URL || "http://localhost:5000"
      }/admin/orders/${orderId}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updates),
      },
    );
    const result: {
      order?: Pick<AdminOrder, "id" | "isChecked" | "isProcessed">;
      error?: string;
    } = await response.json();
    if (!response.ok || !result.order) {
      throw new Error(result.error ?? t("orderUpdateFailed"));
    }

    setOrders((current) =>
      current.map((order) =>
        order.id === orderId ? { ...order, ...result.order } : order,
      ),
    );
    window.dispatchEvent(new Event("admin-orders-updated"));
  };

  const toggleOrderDetails = async (order: AdminOrder) => {
    if (openedOrderId === order.id) {
      setOpenedOrderId(null);
      return;
    }

    setOpenedOrderId(order.id);
    if (!order.isChecked) {
      try {
        await updateOrder(order.id, { isChecked: true });
      } catch (error) {
        setOrdersError(
          error instanceof Error ? error.message : t("orderCheckFailed"),
        );
      }
    }
  };

  const markOrderProcessed = async (order: AdminOrder) => {
    if (order.isProcessed) return;

    try {
      await updateOrder(order.id, { isProcessed: true });
    } catch (error) {
      setOrdersError(
        error instanceof Error ? error.message : t("orderProcessFailed"),
      );
    }
  };

  const assignUserRole = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isAssigningRole) return;

    const normalizedEmail = roleEmail.trim().toLowerCase();
    setIsAssigningRole(true);
    setRoleError("");
    setRoleFeedback("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error(t("adminSignInRequired"));

      const response = await fetch(
        `${
          import.meta.env.VITE_API_URL || "http://localhost:5000"
        }/admin/users/role`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ email: normalizedEmail, role: roleToAssign }),
        },
      );

      if (!response.ok) {
        if (response.status === 404) throw new Error(t("roleUserNotFound"));
        if (response.status === 403) throw new Error(t("noAdminPermission"));
        if (response.status === 400) throw new Error(t("roleChangeInvalid"));
        throw new Error(t("roleAssignmentFailed"));
      }

      setRoleFeedback(
        t("roleAssignmentSuccess", {
          email: normalizedEmail,
          role: t(roleToAssign === "manager" ? "managerRole" : "userRole"),
        }),
      );
      setRoleEmail("");
    } catch (error) {
      setRoleError(
        error instanceof Error ? error.message : t("roleAssignmentFailed"),
      );
    } finally {
      setIsAssigningRole(false);
    }
  };

  const handleCategoryChange = (value: string) => {
    if (value === "add-new-category") {
      setCategoryMode("new");
      setForm((prev) => ({ ...prev, category: "" }));
      return;
    }

    setCategoryMode("existing");
    setForm((prev) => ({ ...prev, category: value }));
  };

  const handleModalClose = () => {
    setIsOpen(false);
    setLoading(false);
    setForm(initialForm);
    setCategoryMode("new");
    setSelectedProduct(null);
  };

  return (
    <div className="admin-page">
      <div className="admin-page-top">
        <button
          className={activeView === "orders" ? "active" : ""}
          onClick={() => setActiveView("orders")}
        >
          {t("orders")} <span>{unreadOrderCount}</span>
        </button>
        {canManageProducts && (
          <button
            className={activeView === "products" ? "active" : ""}
            onClick={() => setActiveView("products")}
          >
            {t("products")}
          </button>
        )}
        {role === "admin" && (
          <button
            className={activeView === "roles" ? "active" : ""}
            type="button"
            onClick={() => {
              setRoleError("");
              setRoleFeedback("");
              setActiveView("roles");
            }}
          >
            {t("manageRoles")}
          </button>
        )}
      </div>

      {activeView === "orders" || !canManageProducts ? (
        <section className="admin-orders" aria-labelledby="admin-orders-title">
          <h2 id="admin-orders-title">{t("orders")}</h2>
          {ordersError && (
            <p className="admin-orders-message error-text" role="alert">
              {ordersError}
            </p>
          )}
          {isLoadingOrders ? (
            <p className="admin-orders-message">{t("loadingOrders")}</p>
          ) : orders.length === 0 ? (
            <p className="admin-orders-message">{t("noOrders")}</p>
          ) : (
            <div className="admin-order-list">
              {orders.map((order) => (
                <article
                  className={`admin-order ${
                    order.isChecked ? "" : "is-unchecked"
                  } ${openedOrderId === order.id ? "is-open" : ""}`}
                  key={order.id}
                >
                  <button
                    className="admin-order-summary"
                    type="button"
                    aria-expanded={openedOrderId === order.id}
                    onClick={() => void toggleOrderDetails(order)}
                  >
                    <span className="admin-order-heading">
                      <strong>{t("orderNumber", { id: order.id })}</strong>
                      <time dateTime={order.created_at}>
                        {formatOrderDate(
                          order.created_at,
                          i18n.language.startsWith("ua") ? "uk-UA" : "en-US",
                        )}
                      </time>
                    </span>
                    <span className="admin-order-state">
                      {!order.isChecked && (
                        <span className="admin-order-new">{t("newOrder")}</span>
                      )}
                      <span
                        className={
                          order.isProcessed ? "admin-order-state-processed" : ""
                        }
                      >
                        {order.isProcessed
                          ? t("processed")
                          : t("awaitingProcessing")}
                      </span>
                    </span>
                    <strong>${order.total}</strong>
                  </button>
                  {openedOrderId === order.id && (
                    <div className="admin-order-details">
                      <dl className="admin-order-recipient">
                        <div>
                          <dt>{t("recipient")}</dt>
                          <dd>{order.recipient_name}</dd>
                        </div>
                        <div>
                          <dt>{t("phone")}</dt>
                          <dd>{order.phone}</dd>
                        </div>
                        <div>
                          <dt>{t("deliveryAddress")}</dt>
                          <dd>{order.delivery_address}</dd>
                        </div>
                        <div>
                          <dt>{t("payment")}</dt>
                          <dd>
                            {order.payment_method === "card"
                              ? t("cardPayment")
                              : t("cashPayment")}
                          </dd>
                        </div>
                      </dl>
                      <ul className="admin-order-items">
                        {order.items.map((item, index) => (
                          <li key={`${item.product_id}-${index}`}>
                            <span>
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
                      {order.isProcessed && order.processedAt && (
                        <div className="admin-order-audit">
                          <span>
                            {t("processedAt")}:{" "}
                            {formatOrderDate(
                              order.processedAt,
                              i18n.language.startsWith("ua")
                                ? "uk-UA"
                                : "en-US",
                            )}
                          </span>
                          <span>
                            {t("processedBy")}:{" "}
                            {order.processedBy || t("unknown")}
                          </span>
                        </div>
                      )}
                      {!order.isProcessed && (
                        <button
                          className="admin-order-processed"
                          type="button"
                          onClick={() => void markOrderProcessed(order)}
                        >
                          {t("orderProcessed")}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : activeView === "roles" && role === "admin" ? (
        <section className="admin-orders admin-role-panel">
          <h2>{t("manageRoles")}</h2>
          <form className="admin-role-form" onSubmit={assignUserRole}>
            <div className="admin-field">
              <label htmlFor="role-user-email">{t("userEmail")}</label>
              <input
                id="role-user-email"
                type="email"
                autoComplete="email"
                value={roleEmail}
                onChange={(event) => setRoleEmail(event.target.value)}
                required
              />
            </div>
            <div className="admin-field">
              <label htmlFor="role-selection">{t("userRole")}</label>
              <select
                id="role-selection"
                value={roleToAssign}
                onChange={(event) =>
                  setRoleToAssign(event.target.value as "manager" | "user")
                }
              >
                <option value="manager">{t("managerRole")}</option>
                <option value="user">{t("userRole")}</option>
              </select>
            </div>
            {roleError && (
              <p className="error-text" role="alert">
                {roleError}
              </p>
            )}
            {roleFeedback && (
              <p className="admin-role-success" role="status">
                {roleFeedback}
              </p>
            )}
            <div className="admin-modal-actions">
              <button type="submit" disabled={isAssigningRole}>
                {isAssigningRole ? t("saving") : t("changeRole")}
              </button>
            </div>
          </form>
        </section>
      ) : (
        <>
          <div className="admin-page-top admin-product-actions">
            <button onClick={() => openModal("add")}>{t("addProduct")}</button>
            <button onClick={() => openModal("edit")}>
              {t("editProduct")}
            </button>
            <button onClick={() => openModal("remove")}>
              {t("removeProduct")}
            </button>
          </div>
          {isOpen && (
            <div className="admin-modal-backdrop">
              <div className="admin-modal">
                <h3>
                  {mode === "add"
                    ? t("addProduct")
                    : mode === "edit"
                    ? t("editProduct")
                    : t("removeProduct")}
                </h3>

                {mode === "remove" || (mode === "edit" && !selectedProduct) ? (
                  <div className="admin-remove-content">
                    <label htmlFor="product-search">
                      {mode === "edit"
                        ? t("chooseProductToEdit")
                        : t("searchProductName")}
                    </label>
                    <input
                      id="product-search"
                      type="search"
                      value={productSearch}
                      onChange={(event) => setProductSearch(event.target.value)}
                      placeholder={t("productName")}
                    />

                    <div className="admin-product-list">
                      {loadingProducts ? (
                        <p>{t("loadingProductsList")}</p>
                      ) : filteredProducts.length > 0 ? (
                        filteredProducts.map((product) => (
                          <div className="admin-product-row" key={product.id}>
                            <img src={product.imageUrl} alt="" />
                            <div className="admin-product-details">
                              <strong>{product.title}</strong>
                              <span>{product.category}</span>
                            </div>
                            {mode === "edit" ? (
                              <button
                                className="admin-edit-button"
                                onClick={() => selectProductToEdit(product)}
                              >
                                {t("edit")}
                              </button>
                            ) : (
                              <button
                                className="admin-delete-button"
                                onClick={() => void deleteProduct(product)}
                                disabled={deletingProductId === product.id}
                              >
                                {deletingProductId === product.id
                                  ? t("deleting")
                                  : t("delete")}
                              </button>
                            )}
                          </div>
                        ))
                      ) : (
                        <p>{t("noProductsFound")}</p>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="admin-field">
                      <label htmlFor="product-title">{t("title")}</label>
                      <input
                        id="product-title"
                        type="text"
                        value={form.title}
                        onChange={(e) =>
                          handleInputChange("title", e.target.value)
                        }
                      />
                    </div>

                    <div className="admin-field">
                      <label htmlFor="product-description">
                        {t("description")}
                      </label>
                      <textarea
                        id="product-description"
                        value={form.description}
                        onChange={(e) =>
                          handleInputChange("description", e.target.value)
                        }
                      />
                    </div>

                    <div className="admin-field">
                      <label htmlFor="product-price">{t("price")}</label>
                      <input
                        id="product-price"
                        type="number"
                        min="0"
                        value={form.price}
                        onChange={(e) =>
                          handleInputChange("price", Number(e.target.value))
                        }
                      />
                    </div>

                    <div className="admin-field">
                      <label htmlFor="product-discount">
                        {t("discountPercent")}
                      </label>
                      <input
                        id="product-discount"
                        type="number"
                        min="0"
                        value={form.discount}
                        onChange={(e) =>
                          handleInputChange("discount", Number(e.target.value))
                        }
                      />
                    </div>

                    <div className="admin-field">
                      <label htmlFor="product-count">{t("countInStock")}</label>
                      <input
                        id="product-count"
                        type="number"
                        min="0"
                        value={form.countInStock}
                        onChange={(e) =>
                          handleInputChange(
                            "countInStock",
                            Number(e.target.value),
                          )
                        }
                      />
                    </div>

                    <div className="admin-field">
                      <label htmlFor="product-category">{t("category")}</label>
                      <select
                        id="product-category"
                        value={
                          categoryMode === "new"
                            ? "add-new-category"
                            : form.category
                        }
                        onChange={(e) => handleCategoryChange(e.target.value)}
                      >
                        <option value="add-new-category">
                          {t("addNewCategory")}
                        </option>
                        {existingCategories.map((category) => (
                          <option key={category} value={category}>
                            {category}
                          </option>
                        ))}
                      </select>

                      {categoryMode === "new" && (
                        <input
                          type="text"
                          placeholder={t("newCategoryName")}
                          value={form.category}
                          onChange={(e) =>
                            handleInputChange("category", e.target.value)
                          }
                          className="new-category-input"
                        />
                      )}
                    </div>

                    <div className="admin-field">
                      <label>{t("image")}</label>
                      <div
                        className={`drop-zone ${isDragOver ? "drag-over" : ""}`}
                        onDragOver={(event) => {
                          event.preventDefault();
                          setIsDragOver(true);
                        }}
                        onDragLeave={() => setIsDragOver(false)}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {form.image ? (
                          <span>{form.image.name}</span>
                        ) : (
                          <span>{t("dropOrSelectImage")}</span>
                        )}
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          hidden
                          onChange={(e) =>
                            handleFileSelection(e.target.files?.[0] ?? null)
                          }
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="admin-modal-actions">
                  {mode === "edit" && selectedProduct && (
                    <button
                      className="admin-back-button"
                      onClick={() => {
                        setSelectedProduct(null);
                        setForm(initialForm);
                        setCategoryMode("new");
                      }}
                      disabled={loading}
                    >
                      {t("backToList")}
                    </button>
                  )}
                  {mode === "add" && (
                    <button onClick={addNewProduct} disabled={loading}>
                      {loading ? t("uploading") : t("saveProduct")}
                    </button>
                  )}
                  {mode === "edit" && selectedProduct && (
                    <button onClick={updateProduct} disabled={loading}>
                      {loading ? t("saving") : t("saveChanges")}
                    </button>
                  )}
                  <button onClick={handleModalClose}>{t("close")}</button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default AdminPage;
