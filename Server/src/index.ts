import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { randomUUID } from "crypto";
import multer from "multer";
import { supabase } from "./supabaseClient";
import { IProduct } from "./types";

dotenv.config();
const app = express();
const PORT = process.env.PORT;
const uploadProductImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!file.mimetype.startsWith("image/")) {
      callback(new Error("Файл должен быть изображением"));
      return;
    }
    callback(null, true);
  },
});
app.use(cors());
app.use(express.json());

app.use("/uploads", express.static(path.join(__dirname, "../uploads")));

type CheckoutItemRequest = { productId: number; quantity: number };
type OrderItemSnapshot = {
  product_id: number;
  title: string;
  quantity: number;
  unit_price: number;
};

const getAuthenticatedUserId = async (authorization?: string) => {
  const accessToken = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : null;
  if (!accessToken) return null;

  const { data, error } = await supabase.auth.getUser(accessToken);
  return error ? null : (data.user?.id ?? null);
};

const getAuthenticatedAdminId = async (authorization?: string) => {
  const userId = await getAuthenticatedUserId(authorization);
  if (!userId) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .single();
  if (error) throw error;

  return profile.role === "admin" || profile.role === "superAdmin"
    ? userId
    : null;
};

const getAuthenticatedStaffId = async (authorization?: string) => {
  const userId = await getAuthenticatedUserId(authorization);
  if (!userId) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .single();
  if (error) throw error;

  return ["admin", "superAdmin", "manager"].includes(profile.role)
    ? userId
    : null;
};

const validateCheckoutItems = async (items: unknown) => {
  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    !items.every(
      (item): item is CheckoutItemRequest =>
        Number.isInteger(item?.productId) &&
        item.productId > 0 &&
        Number.isInteger(item?.quantity) &&
        item.quantity > 0,
    )
  ) {
    return { error: "Корзина пуста или содержит некорректные товары" };
  }

  const productIds = items.map((item) => item.productId);
  if (new Set(productIds).size !== productIds.length) {
    return { error: "В корзине есть повторяющиеся товары" };
  }

  const { data: products, error } = await supabase
    .from("products")
    .select("id, title, price, discount, countInStock")
    .in("id", productIds);
  if (error) throw error;

  const productsById = new Map(
    (products ?? []).map((product) => [product.id, product]),
  );
  const unavailableItems = items.flatMap((item) => {
    const product = productsById.get(item.productId);
    if (!product || product.countInStock < item.quantity) {
      return [
        {
          productId: item.productId,
          title: product?.title ?? "Товар удалён",
          available: product?.countInStock ?? 0,
          requested: item.quantity,
        },
      ];
    }
    return [];
  });

  if (unavailableItems.length > 0) {
    return { unavailableItems };
  }

  const orderItems: OrderItemSnapshot[] = items.map((item) => {
    const product = productsById.get(item.productId)!;
    return {
      product_id: product.id,
      title: product.title,
      quantity: item.quantity,
      unit_price: Math.round(product.price * (1 - product.discount / 100)),
    };
  });

  return {
    orderItems,
    stockUpdates: items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      available: productsById.get(item.productId)!.countInStock,
    })),
    total: orderItems.reduce(
      (sum, item) => sum + item.unit_price * item.quantity,
      0,
    ),
  };
};

app.post("/validate_order", async (req, res) => {
  try {
    const userId = await getAuthenticatedUserId(req.header("Authorization"));
    if (!userId) {
      return res
        .status(401)
        .json({ error: "Войдите в аккаунт для оформления заказа" });
    }

    const result = await validateCheckoutItems(req.body.items);
    if ("error" in result) return res.status(400).json(result);
    if ("unavailableItems" in result) {
      return res.status(409).json({
        error: "Некоторые товары отсутствуют или их недостаточно на складе",
        unavailableItems: result.unavailableItems,
      });
    }

    return res.json({
      available: true,
      message: "Все товары есть в наличии",
    });
  } catch (error) {
    console.error("Ошибка проверки заказа:", error);
    return res
      .status(500)
      .json({ error: "Не удалось проверить наличие товаров" });
  }
});

app.post("/create_order", async (req, res) => {
  try {
    const userId = await getAuthenticatedUserId(req.header("Authorization"));
    if (!userId) {
      return res
        .status(401)
        .json({ error: "Войдите в аккаунт для оформления заказа" });
    }

    const recipientName =
      typeof req.body.recipientName === "string"
        ? req.body.recipientName.trim()
        : "";
    const phone =
      typeof req.body.phone === "string" ? req.body.phone.trim() : "";
    const deliveryAddress =
      typeof req.body.deliveryAddress === "string"
        ? req.body.deliveryAddress.trim()
        : "";
    const paymentMethod = req.body.paymentMethod;

    if (
      recipientName.length < 2 ||
      recipientName.length > 120 ||
      phone.length < 7 ||
      phone.length > 20 ||
      !/^\+?[0-9\s()-]{7,20}$/.test(phone) ||
      deliveryAddress.length < 5 ||
      deliveryAddress.length > 500 ||
      !["card", "cash"].includes(paymentMethod)
    ) {
      return res
        .status(400)
        .json({ error: "Проверьте данные получателя и доставки" });
    }

    const result = await validateCheckoutItems(req.body.items);
    if ("error" in result) return res.status(400).json(result);
    if ("unavailableItems" in result) {
      return res.status(409).json({
        error: "Некоторые товары отсутствуют или их недостаточно на складе",
        unavailableItems: result.unavailableItems,
      });
    }

    const { data: order, error } = await supabase
      .from("orders")
      .insert({
        user_id: userId,
        recipient_name: recipientName,
        phone,
        delivery_address: deliveryAddress,
        payment_method: paymentMethod,
        items: result.orderItems,
        total: result.total,
        status: "pending",
        isChecked: false,
        isProcessed: false,
      })
      .select("id")
      .single();

    if (error) throw error;
    const stockResults = await Promise.all(
      result.stockUpdates.map((item) =>
        supabase
          .from("products")
          .update({ countInStock: item.available - item.quantity })
          .eq("id", item.productId),
      ),
    );
    const stockUpdateError = stockResults.find((result) => result.error)?.error;
    if (stockUpdateError) throw stockUpdateError;

    const { error: cartDeleteError } = await supabase
      .from("cart_items")
      .delete()
      .in("user_id", [userId, JSON.stringify(userId)]);
    if (cartDeleteError) throw cartDeleteError;

    return res.status(201).json({
      message: "Заказ успешно оформлен",
      orderId: order.id,
    });
  } catch (error) {
    console.error("Ошибка создания заказа:", error);
    return res.status(500).json({ error: "Не удалось сохранить заказ" });
  }
});

app.get("/get_my_orders", async (req, res) => {
  try {
    const userId = await getAuthenticatedUserId(req.header("Authorization"));
    if (!userId) {
      return res
        .status(401)
        .json({ error: "Войдите в аккаунт для просмотра заказов" });
    }

    const { data: orders, error } = await supabase
      .from("orders")
      .select(
        "id, created_at, recipient_name, phone, delivery_address, items, total, status",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return res.json({ orders });
  } catch (error) {
    console.error("Ошибка получения заказов:", error);
    return res
      .status(500)
      .json({ error: "Не удалось загрузить историю заказов" });
  }
});

app.get("/get_my_shopping_data", async (req, res) => {
  try {
    const userId = await getAuthenticatedUserId(req.header("Authorization"));
    if (!userId) {
      return res.status(401).json({ error: "Требуется авторизация" });
    }

    const [cartResult, favoritesResult] = await Promise.all([
      supabase
        .from("cart_items")
        .select(
          "id, quantity, product_id, products (title, price, discount, imageUrl, countInStock)",
        )
        .eq("user_id", userId),
      supabase
        .from("favorites_items")
        .select(
          "id, product_id, products (title, price, discount, imageUrl, countInStock)",
        )
        .eq("user_id", userId),
    ]);

    if (cartResult.error) throw cartResult.error;
    if (favoritesResult.error) throw favoritesResult.error;

    const cart = (cartResult.data ?? []).map(({ products, ...item }) => ({
      ...item,
      ...products,
    }));
    const favorite = (favoritesResult.data ?? []).map(
      ({ products, ...item }) => ({
        ...item,
        ...products,
      }),
    );

    return res.json({ cart, favorite });
  } catch (error) {
    console.error("Ошибка загрузки корзины и избранного:", error);
    return res.status(500).json({
      error: "Не удалось загрузить корзину и избранное",
    });
  }
});

app.get("/admin/orders", async (req, res) => {
  try {
    const staffId = await getAuthenticatedStaffId(req.header("Authorization"));
    if (!staffId) return res.status(403).json({ error: "Недостаточно прав" });

    const { data: orders, error } = await supabase
      .from("orders")
      .select(
        "id, created_at, recipient_name, phone, delivery_address, payment_method, items, total, status, isChecked, isProcessed, processedAt, processedBy",
      )
      .order("created_at", { ascending: false });
    if (error) throw error;

    return res.json({ orders });
  } catch (error) {
    console.error("Ошибка получения заказов для администратора:", error);
    return res.status(500).json({ error: "Не удалось загрузить заказы" });
  }
});

app.patch("/admin/users/role", async (req, res) => {
  try {
    const adminId = await getAuthenticatedAdminId(req.header("Authorization"));
    if (!adminId) return res.status(403).json({ error: "Недостаточно прав" });

    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const role = req.body.role;
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      (role !== "manager" && role !== "user")
    ) {
      return res.status(400).json({ error: "Укажите корректный email и роль" });
    }

    let targetUser = null;
    for (let page = 1; page <= 100; page += 1) {
      const { data, error } = await supabase.auth.admin.listUsers({
        page,
        perPage: 1000,
      });
      if (error) throw error;

      targetUser =
        data.users.find(
          (candidate) => candidate.email?.toLowerCase() === email,
        ) ?? null;
      if (targetUser || data.users.length < 1000) break;
    }

    if (!targetUser) {
      return res
        .status(404)
        .json({ error: "Пользователь с таким email не найден" });
    }
    if (targetUser.id === adminId) {
      return res
        .status(400)
        .json({ error: "Нельзя изменить собственную роль" });
    }

    const { data: updatedProfile, error: updateError } = await supabase
      .from("profiles")
      .update({ role })
      .eq("id", targetUser.id)
      .select("id")
      .maybeSingle();
    if (updateError) throw updateError;

    if (!updatedProfile) {
      const { error: insertError } = await supabase
        .from("profiles")
        .insert({ id: targetUser.id, role });
      if (insertError) throw insertError;
    }

    return res.json({ email, role });
  } catch (error) {
    console.error("Ошибка назначения роли:", error);
    return res
      .status(500)
      .json({ error: "Не удалось изменить роль пользователя" });
  }
});

app.get("/admin/orders/unread-count", async (req, res) => {
  try {
    const staffId = await getAuthenticatedStaffId(req.header("Authorization"));
    if (!staffId) return res.status(403).json({ error: "Недостаточно прав" });

    const { count, error } = await supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("isChecked", false);
    if (error) throw error;

    return res.json({ count: count ?? 0 });
  } catch (error) {
    console.error("Ошибка подсчёта новых заказов:", error);
    return res
      .status(500)
      .json({ error: "Не удалось получить количество новых заказов" });
  }
});

app.patch("/admin/orders/:id", async (req, res) => {
  try {
    const staffId = await getAuthenticatedStaffId(req.header("Authorization"));
    if (!staffId) return res.status(403).json({ error: "Недостаточно прав" });

    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({ error: "Некорректный номер заказа" });
    }

    const updates: {
      isChecked?: boolean;
      isProcessed?: boolean;
      processedAt?: string | null;
      processedBy?: string | null;
    } = {};
    if (Object.hasOwn(req.body, "isChecked")) {
      if (req.body.isChecked !== true) {
        return res
          .status(400)
          .json({ error: "Некорректное состояние просмотра" });
      }
      updates.isChecked = true;
    }
    if (Object.hasOwn(req.body, "isProcessed")) {
      if (typeof req.body.isProcessed !== "boolean") {
        return res.status(400).json({ error: "Некорректное состояние заказа" });
      }
      updates.isProcessed = req.body.isProcessed;
      if (req.body.isProcessed) {
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("name")
          .eq("id", staffId)
          .maybeSingle();
        if (profileError) throw profileError;

        let processorName =
          typeof profile?.name === "string" ? profile.name.trim() : "";
        if (!processorName) {
          const { data: authUser, error: authUserError } =
            await supabase.auth.admin.getUserById(staffId);
          if (authUserError) throw authUserError;
          processorName =
            (authUser.user.user_metadata.name as string | undefined)?.trim() ||
            authUser.user.email ||
            staffId;
        }

        updates.processedAt = new Date().toISOString();
        updates.processedBy = processorName;
      } else {
        updates.processedAt = null;
        updates.processedBy = null;
      }
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "Нет данных для обновления" });
    }

    const { data: order, error } = await supabase
      .from("orders")
      .update(updates)
      .eq("id", orderId)
      .select("id, isChecked, isProcessed, processedAt, processedBy")
      .maybeSingle();
    if (error) throw error;
    if (!order) return res.status(404).json({ error: "Заказ не найден" });

    return res.json({ order });
  } catch (error) {
    console.error("Ошибка обновления заказа:", error);
    return res.status(500).json({ error: "Не удалось обновить заказ" });
  }
});

app.get("/get_categories", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("products")
      .select("category", { head: false, count: "exact" });
    if (error) throw error;
    const uniqueCategories = [...new Set(data.map((item) => item.category))];
    res.json(uniqueCategories);
  } catch (error) {
    console.error("Ошибка при получении категорий:", error);
    res.status(500).json({ error: "Не удалось получить категории" });
  }
});

app.post(
  "/add_product",
  uploadProductImage.single("image"),
  async (req, res) => {
    const authorization = req.header("Authorization");
    const accessToken = authorization?.startsWith("Bearer ")
      ? authorization.slice("Bearer ".length)
      : null;

    if (!accessToken) {
      return res.status(401).json({ error: "Требуется авторизация" });
    }

    const { data: authData, error: authError } =
      await supabase.auth.getUser(accessToken);

    if (authError || !authData.user) {
      return res.status(401).json({ error: "Недействительная сессия" });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", authData.user.id)
      .single();

    if (profileError || profile?.role !== "admin") {
      return res.status(403).json({ error: "Недостаточно прав" });
    }

    const { title, description, price, discount, category, countInStock } =
      req.body;
    const image = req.file;

    if (!title?.trim() || !category?.trim() || !image) {
      return res
        .status(400)
        .json({ error: "Заполните обязательные поля и выберите изображение" });
    }

    const extension = path.extname(image.originalname).toLowerCase();
    const imagePath = `products/${randomUUID()}${extension}`;

    try {
      const { error: uploadError } = await supabase.storage
        .from("products_img")
        .upload(imagePath, image.buffer, {
          contentType: image.mimetype,
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = supabase.storage.from("products_img").getPublicUrl(imagePath);

      const { data, error: insertError } = await supabase
        .from("products")
        .insert({
          title: title.trim(),
          description: description?.trim() ?? "",
          price: Number(price),
          discount: Number(discount),
          category: category.trim(),
          countInStock: Number(countInStock),
          imageUrl: publicUrl,
        })
        .select()
        .single();

      if (insertError) {
        await supabase.storage.from("products_img").remove([imagePath]);
        throw insertError;
      }

      return res.status(201).json(data);
    } catch (error) {
      console.error("Ошибка при создании товара:", error);
      return res.status(500).json({ error: "Не удалось добавить товар" });
    }
  },
);

app.put(
  "/update_product",
  uploadProductImage.single("image"),
  async (req, res) => {
    const authorization = req.header("Authorization");
    const accessToken = authorization?.startsWith("Bearer ")
      ? authorization.slice("Bearer ".length)
      : null;

    if (!accessToken) {
      return res.status(401).json({ error: "Требуется авторизация" });
    }

    const { data: authData, error: authError } =
      await supabase.auth.getUser(accessToken);

    if (authError || !authData.user) {
      return res.status(401).json({ error: "Недействительная сессия" });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", authData.user.id)
      .single();

    if (profileError || profile?.role !== "admin") {
      return res.status(403).json({ error: "Недостаточно прав" });
    }

    const productId = Number(req.body.productId);
    const { title, description, price, discount, category, countInStock } =
      req.body;

    if (
      !Number.isInteger(productId) ||
      productId <= 0 ||
      !title?.trim() ||
      !category?.trim()
    ) {
      return res.status(400).json({ error: "Проверьте данные товара" });
    }

    let newImagePath: string | null = null;

    try {
      const { data: currentProduct, error: currentProductError } =
        await supabase
          .from("products")
          .select("id, imageUrl")
          .eq("id", productId)
          .maybeSingle();

      if (currentProductError) throw currentProductError;
      if (!currentProduct) {
        return res.status(404).json({ error: "Товар не найден" });
      }

      let imageUrl = currentProduct.imageUrl;
      if (req.file) {
        const extension = path.extname(req.file.originalname).toLowerCase();
        newImagePath = `products/${randomUUID()}${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("products_img")
          .upload(newImagePath, req.file.buffer, {
            contentType: req.file.mimetype,
            cacheControl: "3600",
            upsert: false,
          });
        if (uploadError) throw uploadError;

        imageUrl = supabase.storage
          .from("products_img")
          .getPublicUrl(newImagePath).data.publicUrl;
      }

      const { data: updatedProduct, error: updateError } = await supabase
        .from("products")
        .update({
          title: title.trim(),
          description: description?.trim() ?? "",
          price: Number(price),
          discount: Number(discount),
          category: category.trim(),
          countInStock: Number(countInStock),
          imageUrl,
        })
        .eq("id", productId)
        .select()
        .single();

      if (updateError) throw updateError;

      if (newImagePath) {
        const storageMarker = "/storage/v1/object/public/products_img/";
        const markerIndex = currentProduct.imageUrl.indexOf(storageMarker);
        if (markerIndex >= 0) {
          const oldImagePath = decodeURIComponent(
            currentProduct.imageUrl.slice(markerIndex + storageMarker.length),
          );
          const { error: removeError } = await supabase.storage
            .from("products_img")
            .remove([oldImagePath]);
          if (removeError) {
            console.error(
              "Не удалось удалить старое изображение:",
              removeError,
            );
          }
        }
      }

      return res.json(updatedProduct);
    } catch (error) {
      if (newImagePath) {
        await supabase.storage.from("products_img").remove([newImagePath]);
      }
      console.error("Ошибка изменения товара:", error);
      return res.status(500).json({ error: "Не удалось сохранить товар" });
    }
  },
);

app.post("/delete_product", async (req, res) => {
  const authorization = req.header("Authorization");
  const accessToken = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : null;

  if (!accessToken) {
    return res.status(401).json({ error: "Требуется авторизация" });
  }

  const { data: authData, error: authError } =
    await supabase.auth.getUser(accessToken);

  if (authError || !authData.user) {
    return res.status(401).json({ error: "Недействительная сессия" });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .single();

  if (profileError || profile?.role !== "admin") {
    return res.status(403).json({ error: "Недостаточно прав" });
  }

  const productId = Number(req.body.productId);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ error: "Некорректный ID товара" });
  }

  try {
    const { data: product, error: productError } = await supabase
      .from("products")
      .select("id, imageUrl")
      .eq("id", productId)
      .maybeSingle();

    if (productError) throw productError;
    if (!product) {
      return res.status(404).json({ error: "Товар не найден" });
    }

    const { error: cartError } = await supabase
      .from("cart_items")
      .delete()
      .eq("product_id", productId);
    if (cartError) throw cartError;

    const { error: favoritesError } = await supabase
      .from("favorites_items")
      .delete()
      .eq("product_id", productId);
    if (favoritesError) throw favoritesError;

    const { error: deleteError } = await supabase
      .from("products")
      .delete()
      .eq("id", productId);
    if (deleteError) throw deleteError;

    const storageMarker = "/storage/v1/object/public/products_img/";
    const markerIndex = product.imageUrl.indexOf(storageMarker);
    if (markerIndex >= 0) {
      const imagePath = decodeURIComponent(
        product.imageUrl.slice(markerIndex + storageMarker.length),
      );
      const { error: storageError } = await supabase.storage
        .from("products_img")
        .remove([imagePath]);
      if (storageError) {
        console.error("Не удалось удалить изображение товара:", storageError);
      }
    }

    return res.json({ message: "Товар удалён" });
  } catch (error) {
    console.error("Ошибка удаления товара:", error);
    return res.status(500).json({ error: "Не удалось удалить товар" });
  }
});

app.get("/get_initial_products", async (req, res) => {
  try {
    const { data, error } = (await supabase
      .from("products")
      .select("*")
      .gt("discount", 0)) as { data: IProduct[] | null; error: any };
    if (error) throw error;
    res.json(data);
  } catch (error) {
    console.error("Ошибка при получении категорий:", error);
    res.status(500).json({ error: "Не удалось получить категории" });
  }
});

app.get("/get_all_products", async (req, res) => {
  try {
    const { data, error } = (await supabase.from("products").select("*")) as {
      data: IProduct[] | null;
      error: any;
    };
    if (error) throw error;
    res.json(data);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Ошибка сервера" });
  }
});

app.get("/get_product_info", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("id", req.query.id);
    if (error) throw error;
    res.json(data);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Ошибка сервера" });
  }
});

app.post("/delete_all_this_product_from_cart", async (req, res) => {
  try {
    const { cartProductId, userId } = req.body;

    {
      const { error } = await supabase
        .from("cart_items")
        .delete()
        .eq("id", cartProductId);

      const { data: data, error: cartError } = await supabase
        .from("cart_items")
        .select(
          `
    id,
    quantity,
    product_id,
    products (
      title,
      price,
      discount,
      imageUrl,
      countInStock
    )
  `,
        )
        .eq("user_id", userId);
      const reformedData = data?.map(({ products, ...item }) => ({
        ...item,
        ...products,
      }));
      if (error) throw error;
      const fullCart = reformedData?.sort((q, w) => q.id - w.id);

      return res
        .status(201)
        .json({ message: "Товар удалён из корзины", data: fullCart });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Ошибка сервера при добавлении в корзину" });
  }
});

app.post("/add_to_cart", async (req, res) => {
  console.log(req.body);
  let newQuantity;

  try {
    const { productId, userId, quantity, newItem } = req.body;

    const { data: existingItem, error: fetchError } = await supabase
      .from("cart_items")
      .select("id, quantity")
      .eq("user_id", userId)
      .eq("product_id", productId)
      .single();
    if (fetchError && fetchError.code !== "PGRST116") {
      throw fetchError;
    }
    if (existingItem) {
      if (newItem === "new") {
        newQuantity = existingItem.quantity;
      } else {
        newQuantity = existingItem.quantity + quantity;
      }
      const { error } = await supabase
        .from("cart_items")
        .update({ quantity: newQuantity })
        .eq("id", existingItem.id);

      const { data: data, error: cartError } = await supabase
        .from("cart_items")
        .select(
          `
    id,
    quantity,
    product_id,
    products (
      title,
      price,
      discount,
      imageUrl,
      countInStock
    )
  `,
        )
        .eq("user_id", userId);

      const reformedData = data?.map(({ products, ...item }) => ({
        ...item,
        ...products,
      }));
      if (error) throw error;
      const fullCart = reformedData?.sort((q, w) => q.id - w.id);

      return res
        .status(200)
        .json({ message: "Количество товара обновлено", data: fullCart });
    } else {
      // 3. Если товара еще нет в корзине, создаем новую запись (количество по дефолту 1)
      const { error } = await supabase
        .from("cart_items")
        .insert([{ user_id: userId, product_id: productId }]);

      const { data: data, error: cartError } = await supabase
        .from("cart_items")
        .select(
          `
    id,
    quantity,
    product_id,
    products (
      title,
      price,
      discount,
      imageUrl,
      countInStock

    )
  `,
        )
        .eq("user_id", userId);
      const reformedData = data?.map(({ products, ...item }) => ({
        ...item,
        ...products,
      }));

      if (error) throw error;
      const fullCart = reformedData?.sort((q, w) => q.id - w.id);

      return res
        .status(201)
        .json({ message: "Товар добавлен в корзину", data: fullCart });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Ошибка сервера при добавлении в корзину" });
  }
});

app.post("/add_to_favorite", async (req, res) => {
  try {
    const { productId, userId } = req.body;
    console.log(productId);
    console.log("user " + userId);
    const { data: existingItem, error: fetchError } = await supabase
      .from("favorites_items")
      .select("id")
      .eq("user_id", userId)
      .eq("product_id", productId)
      .single();
    if (fetchError && fetchError.code !== "PGRST116") {
      throw fetchError;
    }
    if (existingItem) {
      const { data: data, error: cartError } = await supabase
        .from("favorites_items")
        .select(
          `
    id,
    product_id,
    products (
      title,
      price,
      discount,
      imageUrl,
      countInStock
    )
  `,
        )
        .eq("user_id", userId);
      const reformedData = data?.map(({ products, ...item }) => ({
        ...item,
        ...products,
      }));

      const fullFavorite = reformedData?.sort((q, w) => q.id - w.id);
      return res
        .status(200)
        .json({ message: "Количество товара обновлено", data: fullFavorite });
    } else {
      const { error } = await supabase
        .from("favorites_items")
        .insert([{ user_id: userId, product_id: productId }]);

      const { data: data, error: cartError } = await supabase
        .from("favorites_items")
        .select(
          `
    id,
    product_id,
    products (
      title,
      price,
      discount,
      imageUrl,
      countInStock
    )
  `,
        )
        .eq("user_id", userId);
      const reformedData = data?.map(({ products, ...item }) => ({
        ...item,
        ...products,
      }));

      if (error) throw error;
      const fullFavorite = reformedData?.sort((q, w) => q.id - w.id);

      return res
        .status(201)
        .json({ message: "Товар добавлен в корзину", data: fullFavorite });
    }
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ error: "Ошибка сервера при добавлении в изобраное" });
  }
});

app.post("/delete_from_favorite", async (req, res) => {
  console.log(req.body);

  try {
    const { favoriteProductId, userId } = req.body;

    {
      const { error } = await supabase
        .from("favorites_items")
        .delete()
        .eq("id", favoriteProductId);

      const { data: data, error: cartError } = await supabase
        .from("favorites_items")
        .select(
          `
    id,
    product_id,
    products (
      title,
      price,
      discount,
      imageUrl,
      countInStock
    )
  `,
        )
        .eq("user_id", userId);
      const reformedData = data?.map(({ products, ...item }) => ({
        ...item,
        ...products,
      }));
      if (error) throw error;
      const fullCart = reformedData?.sort((q, w) => q.id - w.id);

      return res
        .status(201)
        .json({ message: "Товар удалён из корзины", data: fullCart });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Ошибка сервера при удалении из корзины" });
  }
});

app.listen(PORT, () => {
  console.log(
    `Сервер успешно запущен на http://localhost:${PORT}.....................................`,
  );
});
