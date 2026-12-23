import { useEffect, useState } from "react";
import "./ProductPage.css";
import { useParams } from "react-router-dom";
import type { IProduct } from "../../types";
import { useCartStore } from "../../store/useCartStore";
import { useFavoriteStore } from "../../store/useFavoriteStore";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "../../store/authStore";

const ProductPage = () => {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const addToFavorite = useFavoriteStore((state) => state.addToFavorite);
  const addNewProductToCart = useCartStore(
    (state) => state.addNewProductToCart,
  );
  const [productInfo, setProductInfo] = useState<IProduct>();
  const { id } = useParams<{ id: string }>();
  useEffect(() => {
    fetch(
      `${
        import.meta.env.VITE_API_URL || "http://localhost:5000"
      }/get_product_info?id=${id}`,
    )
      .then((response) => {
        return response.json();
      })
      .then((response) => {
        setProductInfo(response[0]);
      });
  }, []);

  return (
    <>
      {productInfo ? (
        <div className="full-product-page">
          <h1>{productInfo.title}</h1>
          <div className="img-info">
            <div>
              <img src={productInfo.imageUrl}></img>
            </div>
            <div className="info">
              <div className="description">
                <h2>{productInfo.description}</h2>
              </div>
              <div className="info-price">
                {productInfo.discount == 0 ? (
                  <span className="price-span">${productInfo.price}</span>
                ) : (
                  <span className="price-span">
                    <span className="price-discount-span">
                      ${productInfo.price}
                    </span>
                    &nbsp; $
                    {Math.round(
                      productInfo.price -
                        productInfo.price * productInfo.discount * 0.01,
                    ).toFixed(0)}
                  </span>
                )}
              </div>
              {user && (
                <div className="buttons">
                  {productInfo.countInStock && productInfo.countInStock > 0 ? (
                    <button
                      onClick={() => {
                        addNewProductToCart(productInfo.id);
                      }}
                    >
                      {t("toCart")}
                    </button>
                  ) : (
                    ""
                  )}
                  <button
                    onClick={(e) => {
                      addToFavorite(productInfo.id);
                    }}
                  >
                    {t("toFavorite")}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        ""
      )}
    </>
  );
};

export default ProductPage;
